/**
 * `channels.chatbot` 下单账户配置（与 webchat 通道结构一致）
 */
export interface ChatbotAccountConfig {
    enabled?: boolean;
    name?: string;
    /** 监听地址，默认 127.0.0.1 */
    host?: string;
    /** WebSocket 端口 */
    port?: number;
    /** 可选共享密钥；浏览器首条 `auth` 需携带 */
    sharedSecret?: string;
    /** 允许执行命令的用户 id，`*` 表示全部 */
    allowFrom?: string[];
    accounts?: Record<string, ChatbotAccountConfig>;
}
/**
 * 解析后的账户视图（网关 / 出站使用）
 */
export interface ResolvedChatbotAccount {
    accountId: string;
    name?: string;
    enabled: boolean;
    host: string;
    port: number;
    sharedSecret: string;
    config: ChatbotAccountConfig;
}
