# 基掌柜 · 浏览器扩展（Chrome / Edge Manifest V3）

轻量查看基金自选、大盘指数与盘中参考估值，红涨绿跌，支持暗夜模式、穿透体检、本地 AES-256-GCM 加密同步与 `Alt+J` 快捷键秒开。

## 普通用户安装（推荐）

请直接从项目 **Releases** 页面或官网下载已打包好的 `jizhanggui-extension.zip`：
1. 解压下载好的 zip 文件；
2. 打开 Chrome / Edge 的 `chrome://extensions`（或 `edge://extensions`）；
3. 开启右上角「开发者模式」，点击「加载已解压的扩展程序」，选择解压后的目录即可。

## 开发者打包与审计

- 扩展核心配置与本地 AES 加密逻辑位于 `shared.js`，所有请求仅访问 `DEFAULT_API`（默认 `https://jizhanggui.app`）。
- 为保护线上服务，源码中的 `DEFAULT_APP_KEY` 默认留空；打包自建版本时可通过脚本注入：

```bash
APP_KEY=你的客户端密钥 node extension/scripts/build-zip.mjs
```
