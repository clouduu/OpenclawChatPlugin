import type { OpenClawConfig } from "openclaw/plugin-sdk";
import type { ResolvedChatbotAccount } from "./types.js";
/**
 * 向指定用户的所有连接推送 JSON（Agent 回复）
 * @param userId - 用户 id（与 `chatbot:user:<id>` 中 id 一致）
 * @param payload - 发送对象
 */
export declare function broadcastToUser(userId: string, payload: unknown): boolean;
/**
 * 从 openclaw 目标地址解析 chatbot 用户 id
 * @param to - 例如 chatbot:user:alice
 */
export declare function parseChatbotUserId(to: string): string | undefined;
interface StartGatewayParams {
    account: ResolvedChatbotAccount;
    abortSignal: AbortSignal;
    log?: {
        info?: (m: string) => void;
        error?: (m: string) => void;
        debug?: (m: string) => void;
    };
    cfg: OpenClawConfig;
    onReady: () => void;
    onError: (err: Error) => void;
}
/**
 * 启动 WebSocket 网关并把入站消息交给 OpenClaw Agent
 * @param params - 启动参数
 */
export declare function startChatbotGateway(params: StartGatewayParams): Promise<void>;
export {};
