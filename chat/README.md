# OpenClaw Chat

一个现代化的 Web 聊天界面，用于接入 OpenClaw AI 作为聊天渠道。

## 功能特性

- **实时聊天**: 通过 WebSocket 与 OpenClaw 进行实时双向通信
- **精美 UI**: 现代化的渐变配色设计，支持响应式布局
- **消息管理**: 支持发送/接收消息、清空聊天记录
- **自动重连**: 连接断开时自动重连（最多5次尝试）
- **本地存储**: 设置信息自动保存到浏览器本地
- **用户自定义**: 支持设置用户名、频道、API Token

## 快速开始

### 1. 直接打开

由于这是一个纯前端项目，无需构建，直接用浏览器打开 `index.html` 即可：

```bash
# 方式一：直接双击打开 index.html

# 方式二：使用本地服务器（推荐）
# Python 3
python -m http.server 8080

# 或 Node.js
npx serve .

# 然后访问 http://localhost:8080
```

### 2. 配置连接

1. 点击左下角的「设置」按钮
2. 填写 WebSocket URL（默认为 `ws://localhost:8000/ws`）
3. 设置频道名称、用户名和 API Token（可选）
4. 点击「连接」

## OpenClaw 集成

### WebSocket 连接

本聊天界面通过 WebSocket 连接到 OpenClaw，支持以下消息格式：

```json
// 发送消息
{
  "type": "message",
  "content": "你好，OpenClaw！",
  "author": "用户名",
  "channel": "default",
  "timestamp": "2024-01-01T12:00:00Z"
}

// 接收消息
{
  "type": "message",
  "content": "你好！有什么可以帮助你的？",
  "author": "OpenClaw",
  "timestamp": "2024-01-01T12:00:01Z"
}
```

### 支持的 OpenClaw 功能

- **多频道支持**: 可以连接到不同的聊天频道
- **API Token 认证**: 支持通过 Token 进行身份验证
- **Webhook 接收**: 可以通过 OpenClaw Webhook 接收消息

更多 OpenClaw 配置信息请参考 [OpenClaw 文档](https://docs.openclaw.ai/channels)。

## 项目结构

```
OpenClawChat/
├── index.html      # 主页面结构
├── styles.css      # 样式表（渐变设计主题）
├── chat.js         # 聊天逻辑和 WebSocket 管理
└── README.md       # 项目说明
```

## 浏览器兼容性

- Chrome 80+
- Firefox 75+
- Safari 13.1+
- Edge 80+

## 自定义配置

可以在 `chat.js` 中修改默认配置：

```javascript
this.wsUrl = 'ws://localhost:8000/ws';  // WebSocket 地址
this.channel = 'default';               // 默认频道
this.maxReconnectAttempts = 5;          // 最大重连次数
this.reconnectDelay = 3000;             // 重连间隔（毫秒）
```

## 开发计划

- [ ] 支持文件附件上传
- [ ] 消息搜索功能
- [ ] 暗黑模式主题
- [ ] 多语言支持
- [ ] 移动端 PWA 支持

## 许可证

MIT License

---

**注意**: 使用 OpenClaw API 需要有效的 API Token，请在 [OpenClaw 官网](https://openclaw.ai) 获取。
