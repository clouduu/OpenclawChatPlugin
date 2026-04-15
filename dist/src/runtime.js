let runtime = null;
/**
 * 注入 OpenClaw 运行时（插件 `register` 时调用）
 * @param next - 插件运行时
 */
export function setChatbotRuntime(next) {
    runtime = next;
}
/**
 * 获取已注入的运行时，供网关将入站消息交给 Agent
 * @returns 当前 PluginRuntime
 */
export function getChatbotRuntime() {
    if (!runtime) {
        throw new Error("Chatbot runtime not initialized");
    }
    return runtime;
}
