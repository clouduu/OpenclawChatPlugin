import type { OpenClawConfig } from "openclaw/plugin-sdk";
import type { ResolvedChatbotAccount } from "./types.js";
interface SendTextParams {
    to: string;
    text: string;
    accountId?: string;
    cfg: OpenClawConfig;
}
/**
 * 将 Agent 文本推送到浏览器 WebSocket 客户端
 * @param params - 发送参数
 */
export declare function sendChatbotText(params: SendTextParams): Promise<{
    messageId?: string;
    error?: string;
}>;
/**
 * 富媒体占位：与 webchat 一致，建议在文本中带 URL
 */
export declare function sendChatbotMedia(_params: {
    to: string;
    text?: string;
    mediaUrl?: string;
    cfg: OpenClawConfig;
    account?: ResolvedChatbotAccount;
}): Promise<{
    messageId?: string;
    error?: string;
}>;
export {};
