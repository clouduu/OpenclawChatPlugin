import type { OpenClawConfig } from "openclaw/plugin-sdk";

import type { ChatbotAccountConfig, ResolvedChatbotAccount } from "./types.js";

export const DEFAULT_ACCOUNT_ID = "default";

/** 默认监听端口（与内置 webchat 18764 错开，避免同时开发时冲突） */
const DEFAULT_PORT = 18765;
const DEFAULT_HOST = "127.0.0.1";

interface ChatbotChannelConfig extends ChatbotAccountConfig {
  accounts?: Record<string, ChatbotAccountConfig>;
}

/**
 * 列出已配置账户 id
 * @param cfg - OpenClaw 配置
 */
export function listChatbotAccountIds(cfg: OpenClawConfig): string[] {
  const ids = new Set<string>();
  const chatbot = cfg.channels?.chatbot as ChatbotChannelConfig | undefined;

  if (chatbot?.port != null || chatbot?.enabled === true) {
    ids.add(DEFAULT_ACCOUNT_ID);
  }
  if (chatbot?.accounts) {
    for (const accountId of Object.keys(chatbot.accounts)) {
      const a = chatbot.accounts[accountId];
      if (a?.port != null || a?.enabled === true) {
        ids.add(accountId);
      }
    }
  }

  return Array.from(ids);
}

/**
 * 解析默认账户 id
 * @param cfg - OpenClaw 配置
 */
export function resolveDefaultChatbotAccountId(cfg: OpenClawConfig): string {
  const chatbot = cfg.channels?.chatbot as ChatbotChannelConfig | undefined;
  if (chatbot?.port != null || chatbot?.enabled !== false) {
    return DEFAULT_ACCOUNT_ID;
  }
  if (chatbot?.accounts) {
    const ids = Object.keys(chatbot.accounts);
    if (ids.length > 0) {
      return ids[0]!;
    }
  }
  return DEFAULT_ACCOUNT_ID;
}

/**
 * 解析 chatbot 账户（含 host/port/sharedSecret）
 * @param cfg - OpenClaw 配置
 * @param accountId - 账户 id
 */
export function resolveChatbotAccount(
  cfg: OpenClawConfig,
  accountId?: string | null,
): ResolvedChatbotAccount {
  const resolvedAccountId = accountId?.trim() || DEFAULT_ACCOUNT_ID;
  const chatbot = cfg.channels?.chatbot as ChatbotChannelConfig | undefined;

  let accountConfig: ChatbotAccountConfig = {};
  if (resolvedAccountId === DEFAULT_ACCOUNT_ID) {
    accountConfig = {
      enabled: chatbot?.enabled,
      name: chatbot?.name,
      host: chatbot?.host,
      port: chatbot?.port,
      sharedSecret: chatbot?.sharedSecret,
      allowFrom: chatbot?.allowFrom,
    };
  } else {
    accountConfig = chatbot?.accounts?.[resolvedAccountId] ?? {};
  }

  const host = String(accountConfig.host ?? chatbot?.host ?? DEFAULT_HOST).trim() || DEFAULT_HOST;

  const topPort = chatbot?.port;
  const topEnabled = chatbot?.enabled === true;
  const accPort = accountConfig.port;
  let port = 0;
  if (accPort != null) {
    port = Number(accPort);
  } else if (resolvedAccountId === DEFAULT_ACCOUNT_ID) {
    if (topPort != null) {
      port = Number(topPort);
    } else if (topEnabled) {
      port = DEFAULT_PORT;
    }
  } else if (accPort == null && chatbot?.accounts?.[resolvedAccountId]?.port != null) {
    port = Number(chatbot.accounts[resolvedAccountId]!.port);
  } else if (accountConfig.enabled === true) {
    port = DEFAULT_PORT;
  }

  const sharedSecret = String(accountConfig.sharedSecret ?? chatbot?.sharedSecret ?? "").trim();

  return {
    accountId: resolvedAccountId,
    name: accountConfig.name,
    enabled: accountConfig.enabled !== false,
    host,
    port: Number.isFinite(port) && port > 0 ? port : 0,
    sharedSecret,
    config: accountConfig,
  };
}

/**
 * 写入 CLI / 配置向导产生的账户字段
 * @param cfg - 当前配置
 * @param accountId - 账户
 * @param input - 来自 token 解析的字段
 */
export function applyChatbotAccountConfig(
  cfg: OpenClawConfig,
  accountId: string,
  input: { host?: string; port?: number; sharedSecret?: string; name?: string },
): OpenClawConfig {
  const next = { ...cfg };

  if (accountId === DEFAULT_ACCOUNT_ID) {
    next.channels = {
      ...next.channels,
      chatbot: {
        ...((next.channels?.chatbot as Record<string, unknown>) || {}),
        enabled: true,
        allowFrom: (next.channels?.chatbot as ChatbotChannelConfig)?.allowFrom ?? ["*"],
        ...(input.name ? { name: input.name } : {}),
        ...(input.host ? { host: input.host } : {}),
        ...(input.port != null ? { port: input.port } : {}),
        ...(input.sharedSecret !== undefined ? { sharedSecret: input.sharedSecret } : {}),
      },
    };
  } else {
    const existing = (next.channels?.chatbot as ChatbotChannelConfig)?.accounts || {};
    next.channels = {
      ...next.channels,
      chatbot: {
        ...((next.channels?.chatbot as Record<string, unknown>) || {}),
        enabled: true,
        accounts: {
          ...existing,
          [accountId]: {
            ...(existing[accountId] || {}),
            enabled: true,
            allowFrom: existing[accountId]?.allowFrom ?? ["*"],
            ...(input.name ? { name: input.name } : {}),
            ...(input.host ? { host: input.host } : {}),
            ...(input.port != null ? { port: input.port } : {}),
            ...(input.sharedSecret !== undefined ? { sharedSecret: input.sharedSecret } : {}),
          },
        },
      },
    };
  }

  return next;
}

/**
 * 是否视为已配置（有合法端口即可启动网关）
 * @param account - 解析后账户
 */
export function isChatbotAccountConfigured(account: ResolvedChatbotAccount): boolean {
  return Number.isFinite(account.port) && account.port > 0 && account.port < 65536;
}

/**
 * 解析 CLI `--token`，格式：`port` | `host:port` | `host:port:secret`
 * @param token - 用户输入
 */
export function parseChatbotToken(token: string): {
  host?: string;
  port?: number;
  sharedSecret?: string;
} {
  const raw = token.trim();
  if (!raw) {
    return {};
  }
  const segments = raw
    .split(":")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 1) {
    const port = Number(segments[0]);
    return Number.isFinite(port) ? { port } : {};
  }
  if (segments.length === 2) {
    const a = segments[0]!;
    const b = segments[1]!;
    if (/^\d+$/.test(b)) {
      return { host: a, port: Number(b) };
    }
    const port = Number(a);
    return Number.isFinite(port) ? { port, sharedSecret: b } : {};
  }
  const port = Number(segments[segments.length - 2]!);
  const secret = segments[segments.length - 1]!;
  const host = segments.slice(0, -2).join(":");
  return Number.isFinite(port) ? { host, port, sharedSecret: secret } : {};
}
