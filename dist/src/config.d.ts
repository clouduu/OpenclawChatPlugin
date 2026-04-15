import type { OpenClawConfig } from "openclaw/plugin-sdk";
import type { ResolvedChatbotAccount } from "./types.js";
export declare const DEFAULT_ACCOUNT_ID = "default";
/**
 * 列出已配置账户 id
 * @param cfg - OpenClaw 配置
 */
export declare function listChatbotAccountIds(cfg: OpenClawConfig): string[];
/**
 * 解析默认账户 id
 * @param cfg - OpenClaw 配置
 */
export declare function resolveDefaultChatbotAccountId(cfg: OpenClawConfig): string;
/**
 * 解析 chatbot 账户（含 host/port/sharedSecret）
 * @param cfg - OpenClaw 配置
 * @param accountId - 账户 id
 */
export declare function resolveChatbotAccount(cfg: OpenClawConfig, accountId?: string | null): ResolvedChatbotAccount;
/**
 * 写入 CLI / 配置向导产生的账户字段
 * @param cfg - 当前配置
 * @param accountId - 账户
 * @param input - 来自 token 解析的字段
 */
export declare function applyChatbotAccountConfig(cfg: OpenClawConfig, accountId: string, input: {
    host?: string;
    port?: number;
    sharedSecret?: string;
    name?: string;
}): OpenClawConfig;
/**
 * 是否视为已配置（有合法端口即可启动网关）
 * @param account - 解析后账户
 */
export declare function isChatbotAccountConfigured(account: ResolvedChatbotAccount): boolean;
/**
 * 解析 CLI `--token`，格式：`port` | `host:port` | `host:port:secret`
 * @param token - 用户输入
 */
export declare function parseChatbotToken(token: string): {
    host?: string;
    port?: number;
    sharedSecret?: string;
};
