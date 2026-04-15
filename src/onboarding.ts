import type { ChannelOnboardingAdapter, OpenClawConfig } from "openclaw/plugin-sdk";

type ChannelOnboardingConfigureContext = Parameters<
  NonNullable<ChannelOnboardingAdapter["configure"]>
>[0];
type ChannelOnboardingStatusContext = Parameters<ChannelOnboardingAdapter["getStatus"]>[0];

import {
  DEFAULT_ACCOUNT_ID,
  applyChatbotAccountConfig,
  isChatbotAccountConfigured,
  listChatbotAccountIds,
  resolveChatbotAccount,
  resolveDefaultChatbotAccountId,
} from "./config.js";

interface Prompter {
  note: (message: string, title?: string) => Promise<void>;
  confirm: (opts: { message: string; initialValue?: boolean }) => Promise<boolean>;
  text: (opts: {
    message: string;
    placeholder?: string;
    initialValue?: string;
    validate?: (value: string) => string | undefined;
  }) => Promise<string>;
}

/**
 * CLI `openclaw onboard` 用的浏览器 Chatbot 向导
 */
export const chatbotOnboardingAdapter: ChannelOnboardingAdapter = {
  channel: "chatbot" as never,

  getStatus: async (ctx: ChannelOnboardingStatusContext) => {
    const cfg = ctx.cfg as OpenClawConfig;
    const configured = listChatbotAccountIds(cfg).some((id) => {
      const a = resolveChatbotAccount(cfg, id);
      return isChatbotAccountConfigured(a);
    });
    return {
      channel: "chatbot" as never,
      configured,
      statusLines: [`Chatbot: ${configured ? "已配置端口" : "需要设置监听端口"}`],
      selectionHint: configured ? "浏览器 WebSocket (chatbot)" : "本地 WebSocket 接入",
      quickstartScore: configured ? 1 : 25,
    };
  },

  configure: async (ctx: ChannelOnboardingConfigureContext) => {
    const cfg = ctx.cfg as OpenClawConfig;
    const prompter = ctx.prompter as Prompter;
    const accountId = resolveDefaultChatbotAccountId(cfg);

    await prompter.note(
      [
        "Chatbot 在网关进程内监听 WebSocket，供浏览器页面连接。",
        "默认端口 18765（与内置 webchat 18764 错开）。",
        "默认仅绑定 127.0.0.1，请勿把未鉴权端口暴露到公网。",
        "可选设置 sharedSecret，浏览器首条 auth 需携带。",
      ].join("\n"),
      "Chatbot 配置",
    );

    const host = String(
      await prompter.text({
        message: "监听地址（默认 127.0.0.1）",
        placeholder: "127.0.0.1",
        initialValue: resolveChatbotAccount(cfg, accountId).host,
        validate: (v) => (v?.trim() ? undefined : "不能为空"),
      }),
    ).trim();

    const portStr = String(
      await prompter.text({
        message: "监听端口（例如 18765）",
        placeholder: "18765",
        initialValue: String(resolveChatbotAccount(cfg, accountId).port || 18765),
        validate: (v) => {
          const n = Number(v);
          if (!Number.isFinite(n) || n < 1 || n > 65535) {
            return "请输入 1-65535 的端口";
          }
          return undefined;
        },
      }),
    ).trim();
    const port = Number(portStr);

    const useSecret = await prompter.confirm({
      message: "是否设置 sharedSecret？（浏览器连接时首条 auth 需携带）",
      initialValue: false,
    });

    let sharedSecret = "";
    if (useSecret) {
      sharedSecret = String(
        await prompter.text({
          message: "sharedSecret",
          placeholder: "随机字符串",
          validate: (v) => (v?.trim() ? undefined : "不能为空"),
        }),
      ).trim();
    }

    let next = applyChatbotAccountConfig(cfg, accountId === DEFAULT_ACCOUNT_ID ? DEFAULT_ACCOUNT_ID : accountId, {
      host,
      port,
      sharedSecret,
    });

    next = {
      ...next,
      channels: {
        ...next.channels,
        chatbot: {
          ...(next.channels?.chatbot as object),
          enabled: true,
          allowFrom: (next.channels?.chatbot as { allowFrom?: string[] })?.allowFrom ?? ["*"],
        },
      },
    };

    return { cfg: next, accountId };
  },

  disable: (cfg: OpenClawConfig) => ({
    ...cfg,
    channels: {
      ...cfg.channels,
      chatbot: { ...(cfg.channels?.chatbot as object), enabled: false },
    },
  }),
};
