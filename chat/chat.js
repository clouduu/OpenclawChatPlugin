/**
 * OpenClaw Chat - 聊天应用主逻辑
 * 
 * @description 提供 WebSocket 连接管理、消息收发、UI 交互等功能
 * @author OpenClaw Chat
 */

/**
 * 聊天应用主类
 */
class ChatApp {
    /**
     * 创建 ChatApp 实例
     */
    constructor() {
        /** @type {WebSocket|null} WebSocket 连接实例 */
        this.ws = null;
        
        /** @type {boolean} 连接状态 */
        this.isConnected = false;
        
        /** @type {string} 当前用户名 */
        this.username = '';
        
        /** @type {string} 当前频道 */
        this.channel = 'default';
        
        /** @type {string} WebSocket URL（与 OpenClaw `channels.chatbot` 监听一致，默认 18765） */
        this.wsUrl = 'ws://127.0.0.1:18765';
        
        /** @type {string} sharedSecret（与配置中 channels.chatbot.sharedSecret 一致，可选） */
        this.apiToken = '';
        
        /** @type {boolean} 是否已通过服务端 auth_ok（OpenClaw chatbot / webchat 协议） */
        this.authed = false;
        
        /** @type {number} 重连尝试次数 */
        this.reconnectAttempts = 0;
        
        /** @type {number} 最大重连次数 */
        this.maxReconnectAttempts = 5;
        
        /** @type {number} 重连延迟 (毫秒) */
        this.reconnectDelay = 3000;
        
        /** @type {number|null} 重连定时器 */
        this.reconnectTimer = null;
        
        this.init();
    }
    
    /**
     * 初始化应用
     * @private
     */
    init() {
        this.cacheElements();
        this.bindEvents();
        this.loadSettings();
        this.autoResizeTextarea();
        
        // 尝试自动连接
        if (this.wsUrl) {
            this.connect();
        }
    }
    
    /**
     * 缓存 DOM 元素引用
     * @private
     */
    cacheElements() {
        // 消息相关
        this.messagesContainer = document.getElementById('messagesContainer');
        this.messageInput = document.getElementById('messageInput');
        this.sendBtn = document.getElementById('sendBtn');
        
        // 设置弹窗相关
        this.settingsModal = document.getElementById('settingsModal');
        this.settingsBtn = document.getElementById('settingsBtn');
        this.closeSettings = document.getElementById('closeSettings');
        this.cancelBtn = document.getElementById('cancelBtn');
        this.connectBtn = document.getElementById('connectBtn');
        
        // 设置表单
        this.wsUrlInput = document.getElementById('wsUrl');
        this.channelNameInput = document.getElementById('channelName');
        this.userNameInput = document.getElementById('userName');
        this.apiTokenInput = document.getElementById('apiToken');
        
        // 状态显示
        this.statusIndicator = document.getElementById('statusIndicator');
        this.statusText = document.getElementById('statusText');
        this.onlineCount = document.getElementById('onlineCount');
        
        // 其他按钮
        this.clearBtn = document.getElementById('clearBtn');
        this.attachBtn = document.getElementById('attachBtn');
    }
    
    /**
     * 绑定事件监听器
     * @private
     */
    bindEvents() {
        // 发送消息
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.messageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        
        // 输入框内容变化
        this.messageInput.addEventListener('input', () => {
            this.sendBtn.disabled = !this.messageInput.value.trim();
        });
        
        // 设置弹窗
        this.settingsBtn.addEventListener('click', () => this.openSettings());
        this.closeSettings.addEventListener('click', () => this.closeSettingsModal());
        this.cancelBtn.addEventListener('click', () => this.closeSettingsModal());
        this.connectBtn.addEventListener('click', () => this.saveAndConnect());
        
        // 点击遮罩关闭弹窗
        this.settingsModal.addEventListener('click', (e) => {
            if (e.target === this.settingsModal) {
                this.closeSettingsModal();
            }
        });
        
        // 清空聊天记录
        this.clearBtn.addEventListener('click', () => this.clearMessages());
        
        // 附件按钮（预留功能）
        this.attachBtn.addEventListener('click', () => {
            this.showError('附件功能即将推出');
        });
        
        // 窗口大小变化
        window.addEventListener('resize', () => this.autoResizeTextarea());
    }
    
    /**
     * 加载本地存储的设置
     * @private
     */
    loadSettings() {
        const savedSettings = localStorage.getItem('openclaw_chat_settings');
        if (savedSettings) {
            try {
                const settings = JSON.parse(savedSettings);
                this.wsUrl = settings.wsUrl || this.wsUrl;
                this.channel = settings.channel || this.channel;
                this.username = settings.username || '';
                this.apiToken = settings.apiToken || '';
                
                // 更新表单
                this.wsUrlInput.value = this.wsUrl;
                this.channelNameInput.value = this.channel;
                this.userNameInput.value = this.username;
                this.apiTokenInput.value = this.apiToken;
            } catch (e) {
                console.error('加载设置失败:', e);
            }
        }
    }
    
    /**
     * 保存设置到本地存储
     * @private
     */
    saveSettings() {
        const settings = {
            wsUrl: this.wsUrl,
            channel: this.channel,
            username: this.username,
            apiToken: this.apiToken
        };
        localStorage.setItem('openclaw_chat_settings', JSON.stringify(settings));
    }
    
    /**
     * 建立 WebSocket 连接
     * @returns {boolean} 是否成功发起连接
     */
    connect() {
        if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || 
                        this.ws.readyState === WebSocket.OPEN)) {
            console.log('WebSocket 已连接或正在连接');
            return false;
        }
        
        this.updateStatus('connecting', '连接中...');
        
        try {
            // chatbot 插件鉴权在连接后首条 JSON `auth` 消息中，不在 URL 上带 token
            const connectUrl = this.wsUrl.trim() || 'ws://127.0.0.1:18765';
            this.ws = new WebSocket(connectUrl);
            
            this.ws.onopen = () => this.handleOpen();
            this.ws.onmessage = (event) => this.handleMessage(event);
            this.ws.onclose = () => this.handleClose();
            this.ws.onerror = (error) => this.handleError(error);
            
            return true;
        } catch (error) {
            this.updateStatus('error', '连接失败');
            this.showError('无法建立连接: ' + error.message);
            return false;
        }
    }
    
    /**
     * 断开 WebSocket 连接
     */
    disconnect() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        
        this.isConnected = false;
        this.authed = false;
        this.updateStatus('disconnected', '未连接');
    }
    
    /**
     * 处理 WebSocket 连接打开事件
     * @private
     */
    handleOpen() {
        console.log('WebSocket 连接已建立');
        this.isConnected = true;
        this.authed = false;
        this.reconnectAttempts = 0;
        this.updateStatus('connecting', '鉴权中...');
        this.sendAuthHandshake();
    }
    
    /**
     * 发送 OpenClaw chatbot / webchat 协议要求的 auth 消息
     * @private
     */
    sendAuthHandshake() {
        const userId = (this.username && this.username.trim()) ? this.username.trim() : 'guest';
        const displayName = (this.username && this.username.trim()) ? this.username.trim() : '访客';
        const payload = {
            type: 'auth',
            secret: this.apiToken || '',
            userId,
            displayName
        };
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(payload));
        }
    }
    
    /**
     * 处理收到的 WebSocket 消息
     * @param {MessageEvent} event - WebSocket 消息事件
     * @private
     */
    handleMessage(event) {
        try {
            const data = JSON.parse(event.data);
            
            // 根据消息类型处理（与 openclaw-webchat / chatbot 插件一致）
            switch (data.type) {
                case 'auth_ok':
                    this.authed = true;
                    this.updateStatus('connected', '已连接');
                    this.showNotification('已通过鉴权，可与 OpenClaw 对话', 'success');
                    break;
                case 'assistant':
                    this.displayMessage({
                        content: data.text || data.content || '',
                        author: 'OpenClaw',
                        timestamp: new Date().toISOString(),
                        type: 'received'
                    });
                    break;
                case 'assistant_done':
                    break;
                case 'error':
                    this.showError(data.message || '服务器错误');
                    if (data.message === 'auth_failed' || data.message === 'auth_first') {
                        this.authed = false;
                    }
                    break;
                case 'message':
                    this.displayMessage(data);
                    break;
                case 'system':
                    this.displaySystemMessage(data);
                    break;
                case 'typing':
                    this.handleTypingIndicator(data);
                    break;
                case 'user_count':
                    this.updateOnlineCount(data.count);
                    break;
                default:
                    // 处理普通文本消息或其他格式
                    if (data.content || data.message || data.text) {
                        this.displayMessage({
                            content: data.content || data.message || data.text,
                            author: data.author || data.from || 'OpenClaw',
                            timestamp: data.timestamp || new Date().toISOString(),
                            type: 'received'
                        });
                    }
            }
        } catch (error) {
            // 如果不是 JSON，当作普通文本处理
            this.displayMessage({
                content: event.data,
                author: 'OpenClaw',
                timestamp: new Date().toISOString(),
                type: 'received'
            });
        }
    }
    
    /**
     * 处理 WebSocket 连接关闭事件
     * @private
     */
    handleClose() {
        console.log('WebSocket 连接已关闭');
        this.isConnected = false;
        this.authed = false;
        this.updateStatus('disconnected', '未连接');
        
        // 尝试重连
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            this.updateStatus('connecting', `重连中 (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
            
            this.reconnectTimer = setTimeout(() => {
                console.log(`尝试重连 (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
                this.connect();
            }, this.reconnectDelay);
        } else {
            this.updateStatus('error', '连接断开');
            this.showError('连接已断开，请检查设置后重新连接');
        }
    }
    
    /**
     * 处理 WebSocket 错误事件
     * @param {Event} error - 错误事件
     * @private
     */
    handleError(error) {
        console.error('WebSocket 错误:', error);
        this.updateStatus('error', '连接错误');
    }
    
    /**
     * 发送消息
     * @returns {boolean} 是否发送成功
     */
    sendMessage() {
        const content = this.messageInput.value.trim();
        if (!content) return false;
        
        if (!this.isConnected) {
            this.showError('未连接到服务器，请先连接');
            return false;
        }
        if (!this.authed) {
            this.showError('等待鉴权完成（auth_ok）后再发送');
            return false;
        }
        
        const message = {
            type: 'message',
            content: content,
            author: (this.username && this.username.trim()) ? this.username.trim() : 'guest',
            channel: this.channel,
            timestamp: new Date().toISOString()
        };
        
        // 发送到服务器
        try {
            this.ws.send(JSON.stringify(message));
            
            // 显示在本地
            this.displayMessage({
                ...message,
                type: 'sent'
            });
            
            // 清空输入框
            this.messageInput.value = '';
            this.sendBtn.disabled = true;
            this.autoResizeTextarea();
            
            return true;
        } catch (error) {
            this.showError('发送失败: ' + error.message);
            return false;
        }
    }
    
    /**
     * 发送系统消息（不显示在界面）
     * @param {Object} data - 消息数据
     * @private
     */
    sendSystemMessage(data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(data));
        }
    }
    
    /**
     * 在界面上显示消息
     * @param {Object} message - 消息对象
     * @param {string} message.content - 消息内容
     * @param {string} message.author - 发送者
     * @param {string} message.timestamp - 时间戳
     * @param {string} message.type - 消息类型 (sent/received)
     * @private
     */
    displayMessage(message) {
        // 移除欢迎消息
        const welcomeMsg = this.messagesContainer.querySelector('.welcome-message');
        if (welcomeMsg) {
            welcomeMsg.remove();
        }
        
        const messageEl = document.createElement('div');
        messageEl.className = `message ${message.type}`;
        
        const author = message.author || '匿名用户';
        const initial = author.charAt(0).toUpperCase();
        const time = this.formatTime(message.timestamp);
        
        messageEl.innerHTML = `
            <div class="message-avatar">${initial}</div>
            <div class="message-content">
                <div class="message-header">
                    <span class="message-author">${this.escapeHtml(author)}</span>
                    <span class="message-time">${time}</span>
                </div>
                <div class="message-bubble">${this.escapeHtml(message.content)}</div>
            </div>
        `;
        
        this.messagesContainer.appendChild(messageEl);
        this.scrollToBottom();
    }
    
    /**
     * 显示系统消息
     * @param {Object} data - 系统消息数据
     * @private
     */
    displaySystemMessage(data) {
        const messageEl = document.createElement('div');
        messageEl.className = 'system-message';
        messageEl.style.cssText = `
            text-align: center;
            padding: 8px 16px;
            color: #6b7280;
            font-size: 13px;
            margin: 8px 0;
        `;
        messageEl.textContent = data.content || data.message || '系统消息';
        
        this.messagesContainer.appendChild(messageEl);
        this.scrollToBottom();
    }
    
    /**
     * 处理输入状态指示器
     * @param {Object} data - 输入状态数据
     * @private
     */
    handleTypingIndicator(data) {
        // 移除现有的输入指示器
        const existingIndicator = this.messagesContainer.querySelector('.typing-indicator');
        if (existingIndicator) {
            existingIndicator.remove();
        }
        
        if (data.typing) {
            const indicator = document.createElement('div');
            indicator.className = 'message received typing-indicator-wrapper';
            indicator.innerHTML = `
                <div class="message-avatar">${(data.author || 'AI').charAt(0).toUpperCase()}</div>
                <div class="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                </div>
            `;
            this.messagesContainer.appendChild(indicator);
            this.scrollToBottom();
        }
    }
    
    /**
     * 更新在线人数显示
     * @param {number} count - 在线人数
     * @private
     */
    updateOnlineCount(count) {
        this.onlineCount.textContent = `在线: ${count || '--'}`;
    }
    
    /**
     * 更新连接状态显示
     * @param {string} status - 状态类型 (connected/disconnected/connecting/error)
     * @param {string} text - 状态文本
     * @private
     */
    updateStatus(status, text) {
        this.statusText.textContent = text;
        
        // 移除所有状态类
        this.statusIndicator.classList.remove(
            'connected', 'connecting', 'error'
        );
        
        // 添加对应状态类
        if (status === 'connected') {
            this.statusIndicator.classList.add('connected');
        } else if (status === 'connecting') {
            this.statusIndicator.classList.add('connecting');
        } else if (status === 'error') {
            this.statusIndicator.classList.add('error');
        }
    }
    
    /**
     * 打开设置弹窗
     */
    openSettings() {
        this.settingsModal.classList.add('active');
    }
    
    /**
     * 关闭设置弹窗
     */
    closeSettingsModal() {
        this.settingsModal.classList.remove('active');
    }
    
    /**
     * 保存设置并连接
     */
    saveAndConnect() {
        // 更新设置
        this.wsUrl = this.wsUrlInput.value.trim() || this.wsUrl;
        this.channel = this.channelNameInput.value.trim() || 'default';
        this.username = this.userNameInput.value.trim() || '';
        this.apiToken = this.apiTokenInput.value.trim() || '';
        
        // 保存到本地
        this.saveSettings();
        
        // 关闭弹窗
        this.closeSettingsModal();
        
        // 断开现有连接并重新连接
        if (this.ws) {
            this.disconnect();
        }
        
        // 重置重连计数
        this.reconnectAttempts = 0;
        
        // 连接
        setTimeout(() => this.connect(), 100);
    }
    
    /**
     * 清空聊天记录
     */
    clearMessages() {
        if (confirm('确定要清空所有聊天记录吗？')) {
            this.messagesContainer.innerHTML = `
                <div class="welcome-message">
                    <div class="welcome-icon">👋</div>
                    <h3>欢迎使用 OpenClaw Chat</h3>
                    <p>连接到 OpenClaw AI 开始对话</p>
                </div>
            `;
        }
    }
    
    /**
     * 自动调整文本域高度
     * @private
     */
    autoResizeTextarea() {
        const textarea = this.messageInput;
        textarea.style.height = 'auto';
        const newHeight = Math.min(textarea.scrollHeight, 120);
        textarea.style.height = newHeight + 'px';
    }
    
    /**
     * 滚动消息容器到底部
     * @private
     */
    scrollToBottom() {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }
    
    /**
     * 格式化时间显示
     * @param {string} timestamp - ISO 时间戳
     * @returns {string} 格式化后的时间字符串
     * @private
     */
    formatTime(timestamp) {
        if (!timestamp) return '';
        
        try {
            const date = new Date(timestamp);
            const now = new Date();
            const isToday = date.toDateString() === now.toDateString();
            
            const hours = date.getHours().toString().padStart(2, '0');
            const minutes = date.getMinutes().toString().padStart(2, '0');
            
            if (isToday) {
                return `${hours}:${minutes}`;
            } else {
                const month = (date.getMonth() + 1).toString().padStart(2, '0');
                const day = date.getDate().toString().padStart(2, '0');
                return `${month}-${day} ${hours}:${minutes}`;
            }
        } catch (e) {
            return '';
        }
    }
    
    /**
     * HTML 转义，防止 XSS
     * @param {string} text - 原始文本
     * @returns {string} 转义后的文本
     * @private
     */
    escapeHtml(text) {
        if (!text) return '';
        
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    /**
     * 显示错误提示
     * @param {string} message - 错误消息
     */
    showError(message) {
        this.showNotification(message, 'error');
    }
    
    /**
     * 显示通知提示
     * @param {string} message - 通知消息
     * @param {string} type - 通知类型 (error/success/info)
     */
    showNotification(message, type = 'info') {
        // 移除现有的通知
        const existingToast = document.querySelector('.error-toast');
        if (existingToast) {
            existingToast.remove();
        }
        
        const toast = document.createElement('div');
        toast.className = 'error-toast';
        toast.textContent = message;
        
        // 根据类型设置颜色
        if (type === 'success') {
            toast.style.background = 'var(--success-color)';
        } else if (type === 'error') {
            toast.style.background = 'var(--error-color)';
        } else {
            toast.style.background = 'var(--primary-color)';
        }
        
        document.body.appendChild(toast);
        
        // 3秒后自动移除
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// 初始化应用
document.addEventListener('DOMContentLoaded', () => {
    window.chatApp = new ChatApp();
});
