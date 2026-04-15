import type { PluginRuntime } from "openclaw/plugin-sdk";
/**
 * 注入 OpenClaw 运行时（插件 `register` 时调用）
 * @param next - 插件运行时
 */
export declare function setChatbotRuntime(next: PluginRuntime): void;
/**
 * 获取已注入的运行时，供网关将入站消息交给 Agent
 * @returns 当前 PluginRuntime
 */
export declare function getChatbotRuntime(): PluginRuntime;
