# 基掌柜 · 安卓独立客户端（Capacitor 原生壳）

本目录基于 Capacitor 6 封装 `../web/`（Vue 3 + Vite）前端工作台，通过 [web/src/utils/native.js](../web/src/utils/native.js) 自动激活原生能力：

- 沉浸式状态栏（随浅色 / 暗夜终端模式自动变色）
- 安卓实体返回键（先关弹窗 → 返回上一页 → 2 秒内双击退出）
- 原生系统分享保存 CSV（替代浏览器下载）
- 内置 `CapacitorHttp` 绕开 WebView 跨域 `OPTIONS` 预检，提升接口响应速度
- 启动静默检查更新（读取线上 `/app-version.json`）

---

## 一、普通用户下载

请直接前往项目 Releases 页面或官网下载已编译好的 `jizhanggui-android.apk`。

---

## 二、云端自动打包（推荐，本机零安装）

项目已配置 `.github/workflows/release.yml`，推送版本标签（如 `v1.0.0`）或在 GitHub Actions 手动运行即可自动构建 APK。

---

## 三、本地构建与签名（开发者）

### 环境准备
1. Node.js 20+
2. JDK 17 与 Android Studio（含 Android SDK）

### 构建步骤
```bash
cd android-app

# 1. 安装依赖
npm install

# 2. 构建前端并同步到 android-app/www，生成 android 原生工程
API_BASE=https://jizhanggui.app APP_KEY=你的客户端密钥 npm run init:android

# 3. 用 Android Studio 打开调试或打包
npm run open
```

> 正式对外发布前请生成并离线妥善保管固定 `.jks` 签名证书；丢失签名证书会导致老用户无法覆盖升级。
