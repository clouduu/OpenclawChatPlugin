import { applyAccountNameToChannelSection, deleteAccountFromConfigSection, setAccountEnabledInConfigSection, } from "openclaw/plugin-sdk";
import { DEFAULT_ACCOUNT_ID, applyChatbotAccountConfig, isChatbotAccountConfigured, listChatbotAccountIds, parseChatbotToken, resolveChatbotAccount, resolveDefaultChatbotAccountId, } from "./config.js";
import { startChatbotGateway } from "./gateway.js";
import { chatbotOnboardingAdapter } from "./onboarding.js";
import { sendChatbotMedia, sendChatbotText } from "./outbound.js";
/**
 * 长文本分块，避免单条过大
 * @param text - 原文
 * @param limit - 每块最大长度
 */
function chunkText(text, limit) {
    if (text.length <= limit) {
        return [text];
    }
    const chunks = [];
    let remaining = text;
    while (remaining.length > 0) {
        if (remaining.length <= limit) {
            chunks.push(remaining);
            break;
        }
        let splitAt = remaining.lastIndexOf("\n", limit);
        if (splitAt <= 0 || splitAt < limit * 0.5) {
            splitAt = remaining.lastIndexOf(" ", limit);
        }
        if (splitAt <= 0 || splitAt < limit * 0.5) {
            splitAt = limit;
        }
        chunks.push(remaining.slice(0, splitAt));
        remaining = remaining.slice(splitAt).trimStart();
    }
    return chunks;
}
/**
 * 浏览器 WebSocket Chatbot 通道（协议与 openclaw-webchat 一致：先 auth，再 message）
 */
export const chatbotChannelPlugin = {
    id: "chatbot",
    meta: {
        id: "chatbot",
        label: "Chat Bot (Browser)",
        selectionLabel: "Chat Bot",
        docsPath: "/channels/chatbot",
        blurb: "Browser UI over WebSocket for OpenClaw (chatbot channel)",
        order: 71,
    },
    capabilities: {
        chatTypes: ["direct"],
        media: false,
        reactions: false,
        threads: false,
        blockStreaming: false,
    },
    reload: { configPrefixes: ["channels.chatbot"] },
    onboarding: chatbotOnboardingAdapter,
    config: {
        listAccountIds: (cfg) => listChatbotAccountIds(cfg),
        resolveAccount: (cfg, accountId) => resolveChatbotAccount(cfg, accountId),
        defaultAccountId: (cfg) => resolveDefaultChatbotAccountId(cfg),
        setAccountEnabled: ({ cfg, accountId, enabled }) => setAccountEnabledInConfigSection({
            cfg,
            sectionKey: "chatbot",
            accountId,
            enabled,
            allowTopLevel: true,
        }),
        deleteAccount: ({ cfg, accountId }) => deleteAccountFromConfigSection({
            cfg,
            sectionKey: "chatbot",
            accountId,
            clearBaseFields: ["host", "port", "sharedSecret", "name"],
        }),
        isConfigured: (account) => isChatbotAccountConfigured(account),
        describeAccount: (account) => {
            const a = account;
            return {
                accountId: a?.accountId ?? DEFAULT_ACCOUNT_ID,
                name: a?.name,
                enabled: a?.enabled ?? false,
                configured: isChatbotAccountConfigured(a),
                tokenSource: a?.sharedSecret ? "config" : "none",
            };
        },
        resolveAllowFrom: ({ cfg, accountId }) => {
            const account = resolveChatbotAccount(cfg, accountId);
            const allowFrom = account.config?.allowFrom ?? [];
            return allowFrom.map((entry) => String(entry));
        },
        formatAllowFrom: ({ allowFrom }) => allowFrom
            .map((entry) => String(entry).trim())
            .filter(Boolean)
            .map((entry) => entry.replace(/^chatbot:/i, "")),
    },
    setup: {
        resolveAccountId: ({ accountId }) => accountId?.trim().toLowerCase() || DEFAULT_ACCOUNT_ID,
        applyAccountName: ({ cfg, accountId, name }) => applyAccountNameToChannelSection({
            cfg,
            channelKey: "chatbot",
            accountId,
            name,
        }),
        validateInput: ({ input }) => {
            if (!input.token && !input.useEnv) {
                return "Chatbot requires --token (e.g. 18765 or 127.0.0.1:18765 or host:port:secret)";
            }
            if (input.token) {
                const parsed = parseChatbotToken(input.token);
                if (!parsed.port || parsed.port < 1 || parsed.port > 65535) {
                    return "Invalid token: need a valid port";
                }
            }
            return null;
        },
        applyAccountConfig: ({ cfg, accountId, input }) => {
            if (input.token) {
                const parsed = parseChatbotToken(input.token);
                return applyChatbotAccountConfig(cfg, accountId, {
                    host: parsed.host,
                    port: parsed.port,
                    sharedSecret: parsed.sharedSecret,
                    name: input.name,
                });
            }
            return cfg;
        },
    },
    messaging: {
        normalizeTarget: (target) => {
            const id = target.replace(/^chatbot:/i, "");
            if (id.startsWith("user:")) {
                return `chatbot:${id}`;
            }
            if (/^[a-zA-Z0-9._-]{1,128}$/.test(id)) {
                return `chatbot:user:${id}`;
            }
            return undefined;
        },
        targetResolver: {
            looksLikeId: (id) => {
                if (/^chatbot:user:/i.test(id)) {
                    return true;
                }
                return /^[a-zA-Z0-9._-]{1,128}$/.test(id);
            },
            hint: "Chatbot 目标: chatbot:user:<userId>",
        },
    },
    outbound: {
        deliveryMode: "direct",
        chunker: chunkText,
        chunkerMode: "markdown",
        textChunkLimit: 4000,
        sendText: async ({ to, text, cfg }) => {
            const result = await sendChatbotText({ to, text, cfg });
            return {
                channel: "chatbot",
                messageId: result.messageId ?? `chatbot-${Date.now()}`,
                ...(result.error ? { error: new Error(result.error) } : {}),
            };
        },
        sendMedia: async ({ to, text, mediaUrl, cfg }) => {
            const account = resolveChatbotAccount(cfg, undefined);
            const result = await sendChatbotMedia({ to, text, mediaUrl, cfg, account });
            return {
                channel: "chatbot",
                messageId: result.messageId ?? `chatbot-media-${Date.now()}`,
                ...(result.error ? { error: new Error(result.error) } : {}),
            };
        },
    },
    gateway: {
        startAccount: async (ctx) => {
            const { account, abortSignal, log, cfg } = ctx;
            const acc = resolveChatbotAccount(cfg, account.accountId);
            if (!isChatbotAccountConfigured(acc)) {
                log?.warn?.(`[chatbot:${acc.accountId}] Skip start: port not configured`);
                ctx.setStatus({
                    ...ctx.getStatus(),
                    running: false,
                    connected: false,
                    lastError: "chatbot port not configured",
                });
                return;
            }
            log?.info?.(`[chatbot:${acc.accountId}] Starting gateway — host=${acc.host}, port=${acc.port}`);
            await startChatbotGateway({
                account: acc,
                abortSignal,
                log,
                cfg,
                onReady: () => {
                    ctx.setStatus({
                        ...ctx.getStatus(),
                        running: true,
                        connected: true,
                        lastConnectedAt: Date.now(),
                        lastError: null,
                    });
                },
                onError: (error) => {
                    ctx.setStatus({
                        ...ctx.getStatus(),
                        lastError: error.message,
                        connected: false,
                    });
                },
            });
        },
        logoutAccount: async () => ({ ok: true, cleared: false, envToken: false, loggedOut: true }),
    },
    status: {
        defaultRuntime: {
            accountId: DEFAULT_ACCOUNT_ID,
            running: false,
            connected: false,
            lastConnectedAt: null,
            lastError: null,
            lastInboundAt: null,
            lastOutboundAt: null,
        },
        buildChannelSummary: ({ snapshot }) => ({
            configured: snapshot.configured ?? false,
            tokenSource: snapshot.tokenSource ?? "none",
            running: snapshot.running ?? false,
            connected: snapshot.connected ?? false,
            lastConnectedAt: snapshot.lastConnectedAt ?? null,
            lastError: snapshot.lastError ?? null,
        }),
        buildAccountSnapshot: ({ account, runtime }) => {
            const a = account;
            return {
                accountId: a?.accountId ?? DEFAULT_ACCOUNT_ID,
                name: a?.name,
                enabled: a?.enabled ?? false,
                configured: a ? isChatbotAccountConfigured(a) : false,
                tokenSource: a?.sharedSecret ? "config" : "none",
                running: runtime?.running ?? false,
                connected: runtime?.connected ?? false,
                lastConnectedAt: runtime?.lastConnectedAt ?? null,
                lastError: runtime?.lastError ?? null,
                lastInboundAt: runtime?.lastInboundAt ?? null,
                lastOutboundAt: runtime?.lastOutboundAt ?? null,
            };
        },
    },
};
