# ChatGPT 网页翻译（复用 Plus 订阅会话）

一个 Chrome MV3 扩展：打开任意网页自动翻译、双语对照、划词/Alt 悬停翻译。翻译走 **chatgpt.com 网页会话**，**复用你已登录的 Plus 订阅**，不需要 API Key。

## 安装

1. 打开 Chrome → `chrome://extensions/`
2. 右上角开启 **开发者模式**
3. 点 **加载已解压的扩展程序**，选择本目录
4. 在浏览器登录 `https://chatgpt.com`，确认 Plus 可用

## 使用

- 默认打开任意网页会自动翻译成简体中文（双语对照）
- 鼠标选中文字 → 出现"译"按钮，点击看翻译气泡
- 按住 **Alt** 悬停某段落 → 单段翻译
- 右键菜单：翻译整页 / 翻译所选
- 点浏览器右上角扩展图标 → 切换模式、目标语言、"立即翻译本页"

## ⚠️ 风险提示

本插件调用的是 `chatgpt.com` 的**网页私有接口**，并非 OpenAI 官方授权的集成方式。风险：

- OpenAI 可能检测/限流/封禁使用此类自动化调用的账号
- 接口无稳定性保证，随时可能变动导致失效
- **仅限个人学习研究，使用后果自担**

如需稳定方案，建议改用 OpenAI API Key（需另付费）。

## 目录结构

- `manifest.json` — MV3 清单
- `background/service-worker.js` — 队列调度、缓存、消息分发
- `lib/chatgpt-client.js` — chatgpt.com 会话调用、SSE 解析
- `lib/storage.js` — 设置与缓存封装
- `content/content.js` — DOM 遍历、双语注入、划词/悬停
- `popup/` — 工具栏弹窗
- `options/` — 设置页

## 常见问题

- **控制台报 `NOT_LOGGED_IN`**：去 `https://chatgpt.com` 登录再刷新页面。
- **某些站点不翻译**：检查是否在黑名单（设置页可调整）。
- **页面很乱/翻译错位**：切换为"仅划词"模式，或把该域名加入黑名单。
