(function initCbStaticChatWidget() {
    'use strict';
  
    /** @type {string} */
    const ROOT_ID = 'cb-static-chat-root';
    /** @type {string} */
    const STYLE_ID = 'cb-static-chat-style';
    /** @type {string} */
    const TOGGLE_ID = 'cb-static-chat-toggle';
    /** @type {string} */
    const PANEL_ID = 'cb-static-chat-panel';
    /** @type {string} */
    const MESSAGES_ID = 'cb-static-chat-messages';
    /** @type {string} */
    const INPUT_ID = 'cb-static-chat-input';
    /** @type {string} */
    const SEND_ID = 'cb-static-chat-send';
    /** @type {string} */
    const CLEAR_ID = 'cb-static-chat-clear';
    /** @type {string} */
    const CLOSE_ID = 'cb-static-chat-close';
  
    /**
     * 组件尺寸配置。
     * @type {{
     *   right: number,
     *   bottom: number,
     *   panelWidth: number,
     *   panelHeight: number
     * }}
     */
    const WIDGET_CONFIG = {
      right: 22,
      bottom: 22,
      panelWidth: 380,
      panelHeight: 560
    };
  
    /**
     * 生成本次会话使用的随机访客 ID。
     * @returns {string}
     */
    function createRandomGuestId() {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return 'guest-' + window.crypto.randomUUID();
      }
      return 'guest-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    }
  
    /**
     * WebSocket 默认配置（后续可直接改这里）。
     * @type {{
     *   wsUrl: string,
     *   channel: string,
     *   userId: string,
     *   displayName: string,
     *   sharedSecret: string,
     *   reconnectDelay: number
     * }}
     */
    const WS_CONFIG = {
      wsUrl: 'ws://127.0.0.1:18765',
      channel: 'cb-elm',
      userId: createRandomGuestId(),
      displayName: '访客',
      sharedSecret: '',
      reconnectDelay: 2500
    };
  
    /** @type {WebSocket|null} */
    let ws = null;
    /** @type {boolean} */
    let authed = false;
    /** @type {number|null} */
    let reconnectTimer = null;
  
    /**
     * 启动组件。
     * @returns {void}
     */
    function bootstrap() {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountWidget);
        return;
      }
      mountWidget();
    }
  
    /**
     * 挂载样式、DOM 和事件。
     * @returns {void}
     */
    function mountWidget() {
      if (document.getElementById(ROOT_ID)) {
        return;
      }
  
      injectStyle();
      createDom();
      bindEvents();
      renderWelcome();
      connectWebSocket();
    }
  
    /**
     * 注入组件样式。
     * @returns {void}
     */
    function injectStyle() {
      if (document.getElementById(STYLE_ID)) {
        return;
      }
  
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
        #${ROOT_ID} {
          position: fixed;
          right: ${WIDGET_CONFIG.right}px;
          bottom: ${WIDGET_CONFIG.bottom}px;
          z-index: 99999;
          font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif;
        }
  
        #${TOGGLE_ID} {
          width: 58px;
          height: 58px;
          border-radius: 50%;
          border: 0;
          cursor: pointer;
          color: #fff;
          font-size: 14px;
          font-weight: 700;
          background: linear-gradient(135deg, #1677ff, #49a6ff);
          box-shadow: 0 10px 28px rgba(22, 119, 255, 0.45);
        }
  
        #${PANEL_ID} {
          position: absolute;
          right: 0;
          bottom: 72px;
          width: ${WIDGET_CONFIG.panelWidth}px;
          height: ${WIDGET_CONFIG.panelHeight}px;
          max-width: calc(100vw - 24px);
          max-height: calc(100vh - 100px);
          display: none;
          flex-direction: column;
          border-radius: 16px;
          overflow: hidden;
          background: #fff;
          border: 1px solid #dce4ef;
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.24);
        }
  
        #${PANEL_ID}.open {
          display: flex;
        }
  
        .cb-chat-header {
          height: 52px;
          padding: 0 12px 0 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          color: #fff;
          background: linear-gradient(135deg, #1677ff, #4188ff);
        }
  
        .cb-chat-title {
          font-size: 14px;
          font-weight: 600;
        }
  
        .cb-chat-status {
          margin-left: 8px;
          font-size: 12px;
          opacity: 0.92;
        }
  
        .cb-chat-actions {
          display: flex;
          gap: 8px;
        }
  
        .cb-chat-icon-btn {
          border: 0;
          width: 30px;
          height: 30px;
          border-radius: 8px;
          color: #fff;
          cursor: pointer;
          background: rgba(255, 255, 255, 0.2);
        }
  
        .cb-chat-icon-btn:hover {
          background: rgba(255, 255, 255, 0.32);
        }
  
        #${MESSAGES_ID} {
          flex: 1;
          overflow-y: auto;
          padding: 12px;
          background: #f6f8fc;
        }
  
        .cb-chat-welcome {
          padding: 12px;
          border-radius: 12px;
          color: #2d3748;
          background: #fff;
          border: 1px solid #e6ecf5;
          font-size: 13px;
          line-height: 1.6;
        }
  
        .cb-chat-msg {
          display: flex;
          margin-top: 10px;
        }
  
        .cb-chat-msg.user {
          justify-content: flex-end;
        }
  
        .cb-chat-bubble {
          max-width: 78%;
          padding: 10px 12px;
          border-radius: 12px;
          font-size: 13px;
          line-height: 1.6;
          word-break: break-word;
          white-space: pre-wrap;
        }
  
        .cb-chat-msg.bot .cb-chat-bubble {
          color: #1f2937;
          background: #fff;
          border: 1px solid #e6ecf5;
        }
  
        .cb-chat-msg.user .cb-chat-bubble {
          color: #fff;
          background: #1677ff;
        }

        .cb-chat-download-btn {
          display: inline-flex;
          align-items: center;
          margin: 0 4px;
          padding: 2px 8px;
          border-radius: 8px;
          border: 1px solid #cfe1ff;
          color: #0958d9;
          text-decoration: none;
          background: #eaf2ff;
          font-size: 12px;
          line-height: 1.6;
          font-weight: 600;
        }

        .cb-chat-download-btn:hover {
          background: #d7e8ff;
        }
  
        .cb-chat-input-wrap {
          display: flex;
          gap: 8px;
          padding: 10px;
          border-top: 1px solid #e6ecf5;
          background: #fff;
        }
  
        #${INPUT_ID} {
          flex: 1;
          resize: none;
          min-height: 38px;
          max-height: 110px;
          border: 1px solid #d5dfeb;
          border-radius: 10px;
          padding: 8px 10px;
          font-size: 13px;
          outline: none;
        }
  
        #${INPUT_ID}:focus {
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.14);
        }
  
        #${SEND_ID} {
          width: 68px;
          border: 0;
          border-radius: 10px;
          color: #fff;
          font-weight: 600;
          cursor: pointer;
          background: #1677ff;
        }
  
        #${SEND_ID}:disabled {
          cursor: not-allowed;
          opacity: 0.6;
        }
      `;
      document.head.appendChild(style);
    }
  
    /**
     * 组装聊天 DOM。
     * @returns {void}
     */
    function createDom() {
      const root = document.createElement('div');
      root.id = ROOT_ID;
      root.innerHTML = `
        <div id="${PANEL_ID}" aria-label="聊天面板">
          <div class="cb-chat-header">
            <div class="cb-chat-title">OpenClaw Chat</div>
            <div class="cb-chat-status" id="cb-static-chat-status">连接中...</div>
            <div class="cb-chat-actions">
              <button id="${CLEAR_ID}" class="cb-chat-icon-btn" type="button" title="清空">C</button>
              <button id="${CLOSE_ID}" class="cb-chat-icon-btn" type="button" title="关闭">X</button>
            </div>
          </div>
          <div id="${MESSAGES_ID}"></div>
          <div class="cb-chat-input-wrap">
            <textarea id="${INPUT_ID}" placeholder="输入消息，Enter 发送，Shift+Enter 换行"></textarea>
            <button id="${SEND_ID}" type="button" disabled>发送</button>
          </div>
        </div>
        <button id="${TOGGLE_ID}" type="button" aria-controls="${PANEL_ID}" aria-expanded="false">Chat</button>
      `;
      document.body.appendChild(root);
    }
  
    /**
     * 绑定交互事件。
     * @returns {void}
     */
    function bindEvents() {
      const toggle = document.getElementById(TOGGLE_ID);
      const panel = document.getElementById(PANEL_ID);
      const input = document.getElementById(INPUT_ID);
      const send = document.getElementById(SEND_ID);
      const clear = document.getElementById(CLEAR_ID);
      const close = document.getElementById(CLOSE_ID);
  
      if (!toggle || !panel || !input || !send || !clear || !close) {
        return;
      }
  
      toggle.addEventListener('click', function onToggle() {
        const willOpen = !panel.classList.contains('open');
        panel.classList.toggle('open', willOpen);
        toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) {
          input.focus();
        }
      });
  
      close.addEventListener('click', function onClose() {
        panel.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
  
      clear.addEventListener('click', function onClear() {
        const messages = document.getElementById(MESSAGES_ID);
        if (!messages) return;
        messages.innerHTML = '';
        renderWelcome();
      });
  
      input.addEventListener('input', function onInput() {
        send.disabled = !input.value.trim();
        autoResizeInput();
      });
  
      input.addEventListener('keydown', function onInputKeydown(event) {
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          sendCurrentMessage();
        }
      });
  
      send.addEventListener('click', function onSendClick() {
        sendCurrentMessage();
      });
    }
  
    /**
     * 发送当前输入消息（通过 WebSocket 发送）。
     * @returns {void}
     */
    function sendCurrentMessage() {
      const input = document.getElementById(INPUT_ID);
      const send = document.getElementById(SEND_ID);
      if (!input || !send) return;
  
      const text = input.value.trim();
      if (!text) return;
  
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        appendMessage('连接未建立，暂时无法发送。', 'bot');
        return;
      }
      if (!authed) {
        appendMessage('等待鉴权完成（auth_ok）后再发送。', 'bot');
        return;
      }
  
      const payload = {
        type: 'message',
        content: text,
        author: WS_CONFIG.userId,
        channel: WS_CONFIG.channel,
        timestamp: new Date().toISOString()
      };
  
      try {
        ws.send(JSON.stringify(payload));
        appendMessage(text, 'user');
        input.value = '';
        send.disabled = true;
        autoResizeInput();
      } catch (error) {
        appendMessage('发送失败：' + formatError(error), 'bot');
      }
    }
  
    /**
     * 添加一条消息到消息区。
     * @param {string} text 消息文本
     * @param {'user'|'bot'} role 消息角色
     * @returns {void}
     */
    function appendMessage(text, role) {
      const messages = document.getElementById(MESSAGES_ID);
      if (!messages) return;
  
      const welcome = messages.querySelector('.cb-chat-welcome');
      if (welcome) {
        welcome.remove();
      }
  
      const item = document.createElement('div');
      item.className = 'cb-chat-msg ' + role;
  
      const bubble = document.createElement('div');
      bubble.className = 'cb-chat-bubble';
      if (role === 'bot') {
        renderBotMessageContent(bubble, text);
      } else {
        bubble.textContent = text;
      }
      item.appendChild(bubble);
  
      messages.appendChild(item);
      messages.scrollTop = messages.scrollHeight;
    }

    /**
     * 将文本按行追加到容器（保留换行）。
     * @param {HTMLElement} container 目标容器
     * @param {string} text 普通文本
     * @returns {void}
     */
    function appendPlainTextWithBreaks(container, text) {
      const lines = String(text || '').split('\n');
      for (let i = 0; i < lines.length; i += 1) {
        if (i > 0) {
          container.appendChild(document.createElement('br'));
        }
        if (lines[i]) {
          container.appendChild(document.createTextNode(lines[i]));
        }
      }
    }

    /**
     * 渲染机器人消息内容：
     * - 识别 `:download_link:["http://..."]`
     * - 将其替换成下载按钮
     * - 其他内容保持纯文本渲染，避免注入
     * @param {HTMLElement} bubble 气泡容器
     * @param {string} text 原始文本
     * @returns {void}
     */
    function renderBotMessageContent(bubble, text) {
      const raw = String(text || '');
      const pattern = /:?download_link:\["(https?:\/\/[^"\]]+)"\]/gi;
      let lastIndex = 0;
      let match = pattern.exec(raw);

      while (match) {
        appendPlainTextWithBreaks(bubble, raw.slice(lastIndex, match.index));

        const url = match[1];
        const btn = document.createElement('a');
        btn.className = 'cb-chat-download-btn';
        btn.textContent = '下载';
        btn.href = url;
        btn.target = '_blank';
        btn.rel = 'noopener noreferrer';
        btn.setAttribute('download', '');
        bubble.appendChild(btn);

        lastIndex = pattern.lastIndex;
        match = pattern.exec(raw);
      }

      appendPlainTextWithBreaks(bubble, raw.slice(lastIndex));
    }
  
    /**
     * 渲染欢迎语。
     * @returns {void}
     */
    function renderWelcome() {
      const messages = document.getElementById(MESSAGES_ID);
      if (!messages) return;
  
      const welcome = document.createElement('div');
      welcome.className = 'cb-chat-welcome';
      welcome.innerHTML = `
        <strong>欢迎使用 OpenClaw Chat</strong><br>
        已按脚本内默认配置自动连接 WebSocket。<br>
        如需修改地址或用户，请直接调整 <code>WS_CONFIG</code>。
      `;
      messages.appendChild(welcome);
    }
  
    /**
     * 自适应输入框高度。
     * @returns {void}
     */
    function autoResizeInput() {
      const input = document.getElementById(INPUT_ID);
      if (!input) return;
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 110) + 'px';
    }
  
    /**
     * 发起 WebSocket 连接并发送鉴权消息。
     * @returns {void}
     */
    function connectWebSocket() {
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
  
      setStatus('连接中...');
      authed = false;
  
      try {
        ws = new WebSocket(WS_CONFIG.wsUrl);
      } catch (error) {
        setStatus('连接失败');
        appendMessage('无法建立连接：' + formatError(error), 'bot');
        scheduleReconnect();
        return;
      }
  
      ws.onopen = function onWsOpen() {
        setStatus('鉴权中...');
        sendAuthHandshake();
      };
  
      ws.onmessage = function onWsMessage(event) {
        handleWsMessage(event.data);
      };
  
      ws.onerror = function onWsError() {
        setStatus('连接错误');
      };
  
      ws.onclose = function onWsClose() {
        authed = false;
        setStatus('已断开');
        scheduleReconnect();
      };
    }
  
    /**
     * 发送 auth 握手。
     * @returns {void}
     */
    function sendAuthHandshake() {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        return;
      }
  
      const payload = {
        type: 'auth',
        secret: WS_CONFIG.sharedSecret || '',
        userId: WS_CONFIG.userId || 'guest',
        displayName: WS_CONFIG.displayName || WS_CONFIG.userId || '访客'
      };
      ws.send(JSON.stringify(payload));
    }
  
    /**
     * 处理服务端消息（兼容 chat/chat.js 的协议）。
     * @param {string} rawText 原始消息
     * @returns {void}
     */
    function handleWsMessage(rawText) {
      let data;
      try {
        data = JSON.parse(rawText);
      } catch (_error) {
        appendMessage(String(rawText || ''), 'bot');
        return;
      }
  
      if (data.type === 'auth_ok') {
        authed = true;
        setStatus('已连接');
        appendMessage('鉴权成功，已连接。', 'bot');
        return;
      }
  
      if (data.type === 'assistant') {
        appendMessage(data.text || data.content || '', 'bot');
        return;
      }
  
      if (data.type === 'error') {
        appendMessage('服务端错误：' + (data.message || 'unknown_error'), 'bot');
        return;
      }
  
      if (data.content || data.text || data.message) {
        appendMessage(data.content || data.text || data.message, 'bot');
      }
    }
  
    /**
     * 更新状态文案。
     * @param {string} text 状态文本
     * @returns {void}
     */
    function setStatus(text) {
      const statusEl = document.getElementById('cb-static-chat-status');
      if (statusEl) {
        statusEl.textContent = text;
      }
    }
  
    /**
     * 安排重连任务。
     * @returns {void}
     */
    function scheduleReconnect() {
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      reconnectTimer = window.setTimeout(function onReconnect() {
        connectWebSocket();
      }, WS_CONFIG.reconnectDelay);
    }
  
    /**
     * 格式化错误对象。
     * @param {unknown} error 错误对象
     * @returns {string}
     */
    function formatError(error) {
      if (error && typeof error === 'object' && 'message' in error) {
        return String(error.message || 'unknown_error');
      }
      return String(error || 'unknown_error');
    }
  
    bootstrap();
  })();