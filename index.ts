import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { emptyPluginConfigSchema } from "openclaw/plugin-sdk";

import { chatbotChannelPlugin } from "./src/channel.js";
import { setChatbotRuntime } from "./src/runtime.js";

/**
 * 向 OpenClaw 注册本插件：注入运行时并注册 chatbot 通道
 * @param api - 插件 API
 */
function registerPlugin(api: OpenClawPluginApi): void {
  setChatbotRuntime(api.runtime);
  api.registerChannel({ plugin: chatbotChannelPlugin });
}

const plugin = {
  id: "chatbot-browser",
  name: "Browser Chatbot",
  description: "Browser WebSocket channel (chatbot) for OpenClaw — 与仓库内 chat/ 页协议一致",
  configSchema: emptyPluginConfigSchema(),
  register: registerPlugin,
};

export default plugin;

/** 兼容仅导出 `register` 的加载方式 */
export { registerPlugin as register };

export { chatbotChannelPlugin } from "./src/channel.js";
export { setChatbotRuntime, getChatbotRuntime } from "./src/runtime.js";
export * from "./src/types.js";
export * from "./src/config.js";
