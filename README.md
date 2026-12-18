<p align="center">
  <img src="./web/public/assets/banner.webp" alt="基掌柜 Banner" width="100%" />
</p>

# 基掌柜（jizhanggui）

<p align="center">
  <img src="./web/public/assets/logo.png" alt="基掌柜" width="84" />
</p>

<p align="center">
  <strong>轻量、无广告、隐私优先的基金管理与持仓记账工具</strong><br/>
  公募基金实时估值参考 · 净值估算自算 · 多平台持仓管理 · 持仓金额永不上传 · 重仓穿透体检
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Frontend-Vue%203%20%2B%20Vite-42b883?style=flat-square" alt="Vue 3" />
  <img src="https://img.shields.io/badge/Platform-Web%20%7C%20Android%20%7C%20Extension-4f46e5?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/Privacy-Zero%20Upload-059669?style=flat-square" alt="Zero Upload" />
  <img src="https://img.shields.io/badge/Ads-Zero%20Ads-0ea5e9?style=flat-square" alt="Zero Ads" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://jizhanggui.app">🌐 在线使用：https://jizhanggui.app</a> ·
  <a href="https://jizhanggui.app/app">📊 直接进入工作台</a> ·
  <a href="https://github.com/ziguifly/jizhanggui/releases">📦 Releases 下载（APK / 扩展）</a>
</p>

> 🎁 **内测期间全功能免费体验**：当前项目处于内测阶段，基础功能免费且无广告；前往 [基掌柜官网](https://jizhanggui.app/pricing) 点击「联系客服 / 领内测码」或微信扫描下方二维码即可免费领取 Pro 体验码（解锁 100 只自选、60 秒刷新、完整穿透体检与多端加密云同步）。
>
> <p align="center">
>   <img src="./web/public/assets/wechat-support.webp" alt="基掌柜微信客服二维码" width="180" />
> </p>

---

## 本仓库是什么（开源边界说明）

为了兼顾**用户隐私透明**与**线上防刷稳定性**，基掌柜采用「客户端开源 + 托管后端」模式：

- **✅ 本仓库完全开源（MIT）**：Web 前端工作台（`web/`）、浏览器本地 AES-256-GCM 加密模块（`web/src/utils/crypto.js`）、Chrome/Edge 扩展源码（`extension/`）以及 Android Capacitor 封装工程（`android-app/`）。
  - 你可以随时审计源码，确认**持仓份额、成本价与持仓金额绝不上传服务器**，跨端同步时仅在本地加密后上传密文。
- **🔒 独立托管服务（闭源）**：盘中行情测算、防脚本会话鉴权与云同步 API 由 [https://jizhanggui.app](https://jizhanggui.app) 统一托管维护。

---

## 普通用户如何使用（推荐）

- **网页 / 手机 PWA（免安装）**：直接访问 [https://jizhanggui.app/app](https://jizhanggui.app/app)，手机端支持「添加到主屏幕」类原生体验。
- **Android 客户端 / 浏览器扩展**：请前往本仓库 [Releases 页面](https://github.com/ziguifly/jizhanggui/releases) 下载**已打包好的正式版** `jizhanggui-android.apk` 与 `jizhanggui-extension.zip`（已内置正式客户端配置，下载即用）。

> ⚠️ 源码目录 `extension/` 中不包含线上客户端通行密钥，直接加载未打包源码无法通过线上人机验证；日常使用请下载 Releases 中的正式发布包。

---

## 界面预览

| 自选与多平台分组 | 组合穿透体检 |
|---|---|
| ![自选工作台](./web/public/assets/shot-home.webp) | ![组合穿透体检](./web/public/assets/shot-diagnose.webp) |

## 核心特性

- **持仓隐私红线**：免费版零注册、零广告、零弹窗，所有持仓份额/成本/金额只保存在本机浏览器或设备中。
- **多平台持仓管理**：支持支付宝、天天基金、理财通、银行等渠道分组记账，组内自动汇总今日估算盈亏与累计盈亏。
- **盘中净值估算（实时估值参考）**：交易时段按公开季报前十大重仓股与股票行情自行测算，非交易时段自动回落收盘净值，遵循国内**红涨绿跌**习惯。
- **组合穿透体检**：基于本地持仓市值占比（绝不上传金额）汇总跨基金重仓股重复度、板块暴露与集中度指标。
- **可选本地加密云同步**：跨设备同步持仓时，在客户端本地使用 **PBKDF2 + AES-256-GCM** 加密，可随时一键关闭并清除云端密文。

## 估值计算公式（完全透明）

```text
估算涨跌幅 = Σ(重仓股权重% × 该股涨跌幅%) ÷ Σ(重仓股权重%)
估算净值   = 上期单位净值 × (1 + 估算涨跌幅 / 100)
```

> **免责声明**：估算值仅供参考，以官方净值为准，不构成任何投资建议。由于季报仅披露前十大重仓股且存在 15~90 天时滞，盘中调仓、大额申赎或 QDII/债基均可能带来偏差。

## 仓库目录结构

```text
├── web/                        # Vue 3 + Vite + Pinia 前端工作台（PC + H5 响应式）
│   └── src/utils/crypto.js     # 本地 PBKDF2 + AES-256-GCM 加密实现（欢迎审计）
├── extension/                  # Chrome / Edge 浏览器扩展源码（Manifest V3）
└── android-app/                # Capacitor Android 封装工程与同步脚本
```

## 开发者构建参考

### 前端工作台（Vue 3 + Vite）

```bash
cd web
npm ci
npm run dev     # 默认访问 http://localhost:8090
npm run build   # 构建产物输出到 web/dist/
```

> **注意**：本仓库仅含客户端代码，未包含本地后端接口，直接启动 `npm run dev` 时 `/api/*` 请求会提示无法连接本地后端（`localhost:8787`），主要用于代码审计、UI 调试或配合自有兼容后端使用（可通过 `?api=...` 或 `localStorage.setItem('jizhanggui_api_base', '...')` 指定接口地址）。

## 开源协议

本项目公开部分基于 [MIT License](./LICENSE) 开源。
在线服务由 [基掌柜官网](https://jizhanggui.app) 独立运营维护。
