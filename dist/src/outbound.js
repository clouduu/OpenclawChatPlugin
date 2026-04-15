import { broadcastToUser, parseChatbotUserId } from "./gateway.js";
/**
 * 将 Agent 文本推送到浏览器 WebSocket 客户端
 * @param params - 发送参数
 */
export async function sendChatbotText(params) {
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
export async function sendChatbotMedia(_params) {
    return { error: "chatbot channel uses inline URLs in text; sendMedia not implemented" };
}
