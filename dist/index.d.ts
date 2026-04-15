import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
/**
 * 向 OpenClaw 注册本插件：注入运行时并注册 chatbot 通道
 * @param api - 插件 API
 */
declare function registerPlugin(api: OpenClawPluginApi): void;
declare const plugin: {
    id: string;
    name: string;
    description: string;
    configSchema: import("openclaw/plugin-sdk").OpenClawPluginConfigSchema;
    register: typeof registerPlugin;
};
export default plugin;
/** 兼容仅导出 `register` 的加载方式 */
export { registerPlugin as register };
export { chatbotChannelPlugin } from "./src/channel.js";
export { setChatbotRuntime, getChatbotRuntime } from "./src/runtime.js";
export * from "./src/types.js";
export * from "./src/config.js";
