#!/usr/bin/env node
/**
 * 构建 ../web/（Vue 3 + Vite）并将产物同步到 android-app/www/
 *
 * 用法：
 *   API_BASE=https://你的正式域名 node scripts/sync-web.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const APP_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const WEB_DIR = path.resolve(APP_DIR, '..', 'web')
const DIST_DIR = path.join(WEB_DIR, 'dist')
const OUT_DIR = path.join(APP_DIR, 'www')
const API_BASE = (process.env.API_BASE || '').trim().replace(/\/$/, '')
const APP_KEY = (process.env.APP_KEY || '').trim()
const APP_VERSION = (process.env.APP_VERSION || '').trim()
const APP_VERSION_CODE = Number(process.env.APP_VERSION_CODE || 0) || 0

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name)
    const d = path.join(dst, entry.name)
    if (entry.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

// 1. 构建 Vue 生产包
console.log('[sync-web] 正在构建 web/ (Vue 3 + Vite)...')
execSync('npm run build', { cwd: WEB_DIR, stdio: 'inherit' })

// 2. 复制 dist/ -> android-app/www/（移除仅用于 Web 过渡卸载的 sw.js）
fs.rmSync(OUT_DIR, { recursive: true, force: true })
copyDir(DIST_DIR, OUT_DIR)
const swInApp = path.join(OUT_DIR, 'sw.js')
if (fs.existsSync(swInApp)) fs.rmSync(swInApp)

// 3. 注入线上 API_BASE，并让安卓 App 首次启动直达 #/app 自选工作台
const indexFile = path.join(OUT_DIR, 'index.html')
if (fs.existsSync(indexFile)) {
  let html = fs.readFileSync(indexFile, 'utf8')
  const bootstrap = [
    API_BASE ? `window.JZG_API_BASE=${JSON.stringify(API_BASE)};` : '',
    APP_KEY ? `window.JZG_APP_KEY=${JSON.stringify(APP_KEY)};` : '',
    APP_VERSION ? `window.JZG_APP_VERSION=${JSON.stringify(APP_VERSION)};` : '',
    APP_VERSION_CODE > 0 ? `window.JZG_APP_VERSION_CODE=${APP_VERSION_CODE};` : '',
    `if(location.pathname==='/'||location.pathname==='/index.html'){history.replaceState(null,'','/app');}`,
  ].filter(Boolean).join('')
  html = html.replace('</head>', `  <script>${bootstrap}</script>\n</head>`)
  fs.writeFileSync(indexFile, html, 'utf8')
}

console.log(`[sync-web] 已同步 ${DIST_DIR} -> ${OUT_DIR}`)
console.log(`[sync-web] API_BASE = ${API_BASE || '(未指定，正式打包请传入 API_BASE=https://你的域名)'}`)
