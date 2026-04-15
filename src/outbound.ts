import type { OpenClawConfig } from "openclaw/plugin-sdk";

import type { ResolvedChatbotAccount } from "./types.js";
import { broadcastToUser, parseChatbotUserId } from "./gateway.js";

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
export async function sendChatbotText(params: SendTextParams): Promise<{
  messageId?: string;
  error?: string;
}> {
  const userId = parseChatbotUserId(params.to);
  if (!userId) {
    return { error: `invalid chatbot target: ${params.to}` };
  }
  const ok = broadcastToUser(userId, {
    type: "assistant",
    kind: "block",
    text: params.text,
  });
  if (!ok) {
    return { error: `no active chatbot connection for user ${userId}` };
  }
  return { messageId: `chatbot-${Date.now()}` };
}

/**
 * 富媒体占位：与 webchat 一致，建议在文本中带 URL
 */
export async function sendChatbotMedia(_params: {
  to: string;
  text?: string;
  mediaUrl?: string;
  cfg: OpenClawConfig;
  account?: ResolvedChatbotAccount;
}): Promise<{ messageId?: string; error?: string }> {
  return { error: "chatbot channel uses inline URLs in text; sendMedia not implemented" };
}
