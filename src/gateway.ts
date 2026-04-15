import { randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket, type RawData } from "ws";

import type { OpenClawConfig } from "openclaw/plugin-sdk";

import type { ResolvedChatbotAccount } from "./types.js";
import { getChatbotRuntime } from "./runtime.js";

/** 每个连接上的客户端元数据 */
interface SocketMeta {
  userId: string;
  displayName?: string;
}

const socketMeta = new WeakMap<WebSocket, SocketMeta>();

/** userId -> 该用户所有活跃连接 */
const userSockets = new Map<string, Set<WebSocket>>();

/**
 * 注册连接并索引 userId
 * @param ws - WebSocket
 * @param meta - 用户标识
 */
function attachClient(ws: WebSocket, meta: SocketMeta): void {
  socketMeta.set(ws, meta);
  let set = userSockets.get(meta.userId);
  if (!set) {
    set = new Set();
    userSockets.set(meta.userId, set);
  }
  set.add(ws);
  ws.on("close", () => {
    set!.delete(ws);
    if (set!.size === 0) {
      userSockets.delete(meta.userId);
    }
  });
}

/**
 * 向指定用户的所有连接推送 JSON（Agent 回复）
 * @param userId - 用户 id（与 `chatbot:user:<id>` 中 id 一致）
 * @param payload - 发送对象
 */
export function broadcastToUser(userId: string, payload: unknown): boolean {
  const set = userSockets.get(userId);
  if (!set || set.size === 0) {
    return false;
  }
  const raw = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
  return true;
}

/**
 * 从 openclaw 目标地址解析 chatbot 用户 id
 * @param to - 例如 chatbot:user:alice
 */
export function parseChatbotUserId(to: string): string | undefined {
  const t = to.replace(/^chatbot:/i, "");
  if (t.startsWith("user:")) {
    return t.slice("user:".length).trim();
  }
  return undefined;
}

interface StartGatewayParams {
  account: ResolvedChatbotAccount;
  abortSignal: AbortSignal;
  log?: { info?: (m: string) => void; error?: (m: string) => void; debug?: (m: string) => void };
  cfg: OpenClawConfig;
  onReady: () => void;
  onError: (err: Error) => void;
}

/**
 * 启动 WebSocket 网关并把入站消息交给 OpenClaw Agent
 * @param params - 启动参数
 */
export function startChatbotGateway(params: StartGatewayParams): Promise<void> {
  const { account, abortSignal, log, cfg, onReady, onError } = params;

  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({ host: account.host, port: account.port });

    const safeClose = () => {
      try {
        wss.close();
      } catch {
        /* ignore */
      }
    };

    abortSignal.addEventListener("abort", safeClose);

    wss.on("listening", () => {
      log?.info?.(
        `[chatbot:${account.accountId}] WebSocket listening on ws://${account.host}:${account.port}`,
      );
      onReady();
      resolve();
    });

    wss.on("error", (err: Error) => {
      log?.error?.(`[chatbot:${account.accountId}] Server error: ${err.message}`);
      onError(err);
      reject(err);
    });

    wss.on("connection", (ws: WebSocket) => {
      let authed = false;

      ws.on("message", async (data: RawData) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(String(data));
        } catch {
          ws.send(JSON.stringify({ type: "error", message: "invalid_json" }));
          return;
        }

        const msg = parsed as Record<string, unknown>;
        const type = String(msg.type || "");

        if (type === "auth") {
          const secret = account.sharedSecret;
          if (secret && String(msg.secret ?? "") !== secret) {
            ws.send(JSON.stringify({ type: "error", message: "auth_failed" }));
            ws.close();
            return;
          }
          const userId = String(msg.userId || "").trim();
          if (!userId) {
            ws.send(JSON.stringify({ type: "error", message: "userId_required" }));
            return;
          }
          const displayName = msg.displayName != null ? String(msg.displayName) : undefined;
          attachClient(ws, { userId, displayName });
          authed = true;
          ws.send(JSON.stringify({ type: "auth_ok" }));
          return;
        }

        if (!authed) {
          ws.send(JSON.stringify({ type: "error", message: "auth_first" }));
          return;
        }

        if (type === "message") {
          const content = String(msg.content ?? "").trim();
          if (!content) {
            return;
          }
          const meta = socketMeta.get(ws);
          if (!meta) {
            return;
          }
          await handleUserMessage({
            cfg,
            account,
            userId: meta.userId,
            displayName: meta.displayName,
            content,
            log,
          });
        }
      });
    });
  });
}

interface HandleUserMessageParams {
  cfg: OpenClawConfig;
  account: ResolvedChatbotAccount;
  userId: string;
  displayName?: string;
  content: string;
  log?: { info?: (m: string) => void; error?: (m: string) => void };
}

/**
 * 将浏览器消息投递给 Agent（与 webchat 通道相同的 reply API）
 */
async function handleUserMessage(p: HandleUserMessageParams): Promise<void> {
  const { cfg, account, userId, displayName, content, log } = p;
  const messageId = randomUUID();
  const pluginRuntime = getChatbotRuntime();

  pluginRuntime.channel.activity.record({
    channel: "chatbot",
    accountId: account.accountId,
    direction: "inbound",
  });

  const route = pluginRuntime.channel.routing.resolveAgentRoute({
    cfg,
    channel: "chatbot",
    accountId: account.accountId,
    peer: { kind: "direct", id: userId },
  });

  const envelopeOptions = pluginRuntime.channel.reply.resolveEnvelopeFormatOptions(cfg);

  const fromAddress = `chatbot:user:${userId}`;
  const toAddress = fromAddress;

  const allowFromList = account.config?.allowFrom ?? ["*"];
  const allowAll =
    allowFromList.length === 0 || allowFromList.some((entry: string) => entry === "*");
  const commandAuthorized =
    allowAll || allowFromList.some((entry: string) => entry === userId);

  const body = pluginRuntime.channel.reply.formatInboundEnvelope({
    channel: "chatbot",
    from: displayName ?? userId,
    timestamp: Date.now(),
    body: content,
    chatType: "direct",
    sender: { id: userId, name: displayName },
    envelope: envelopeOptions,
  });

  const agentBody = content.startsWith("/")
    ? content
    : `【Chatbot 用户】${displayName ?? userId} (${userId})\n\n${content}`;

  const ctxPayload = pluginRuntime.channel.reply.finalizeInboundContext({
    Body: body,
    BodyForAgent: agentBody,
    RawBody: content,
    CommandBody: content,
    From: fromAddress,
    To: toAddress,
    SessionKey: route.sessionKey,
    AccountId: route.accountId,
    ChatType: "direct",
    SenderId: userId,
    SenderName: displayName,
    Provider: "chatbot",
    Surface: "chatbot",
    MessageSid: messageId,
    Timestamp: Date.now(),
    OriginatingChannel: "chatbot",
    OriginatingTo: toAddress,
    CommandAuthorized: commandAuthorized,
  });

  const messagesConfig = pluginRuntime.channel.reply.resolveEffectiveMessagesConfig(
    cfg,
    route.agentId,
  );

  try {
    await pluginRuntime.channel.reply.dispatchReplyWithBufferedBlockDispatcher({
      ctx: ctxPayload,
      cfg,
      dispatcherOptions: {
        responsePrefix: messagesConfig.responsePrefix,
        deliver: async (
          payload: { text?: string; mediaUrls?: string[]; mediaUrl?: string },
          info: { kind: string },
        ) => {
          broadcastToUser(userId, {
            type: "assistant",
            kind: info.kind,
            text: payload.text,
            mediaUrl: payload.mediaUrl,
            mediaUrls: payload.mediaUrls,
            messageId,
          });
        },
      },
    });
    broadcastToUser(userId, { type: "assistant_done", messageId });
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    log?.error?.(`[chatbot:${account.accountId}] dispatch error: ${err.message}`);
    broadcastToUser(userId, {
      type: "error",
      message: err.message,
      messageId,
    });
  }
}
