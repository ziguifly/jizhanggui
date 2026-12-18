#!/usr/bin/env node
/**
 * 打包正式版 Chrome / Edge 扩展为 zip 文件（输出到 extension/dist/）
 *
 * 用法：
 *   APP_KEY=你的APP_CLIENT_KEY node extension/scripts/build-zip.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const EXT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DIST_DIR = path.join(EXT_DIR, 'dist')
const STAGE_DIR = path.join(DIST_DIR, 'stage')
const APP_KEY = (process.env.APP_KEY || '').trim()

const FILES = [
  'manifest.json',
  'icon.png',
  'background.js',
  'shared.js',
  'popup.html',
  'popup.css',
  'popup.js',
]

const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'))
const zipName = `jizhanggui-extension-v${manifest.version}.zip`
const zipPath = path.join(DIST_DIR, zipName)

fs.rmSync(STAGE_DIR, { recursive: true, force: true })
fs.mkdirSync(STAGE_DIR, { recursive: true })
if (fs.existsSync(zipPath)) fs.rmSync(zipPath)

for (const file of FILES) {
  const src = path.join(EXT_DIR, file)
  const dst = path.join(STAGE_DIR, file)
  if (file === 'shared.js' && APP_KEY) {
    const content = fs.readFileSync(src, 'utf8').replace(
      "const DEFAULT_APP_KEY = ''",
      `const DEFAULT_APP_KEY = ${JSON.stringify(APP_KEY)}`
    )
    fs.writeFileSync(dst, content, 'utf8')
  } else {
    fs.copyFileSync(src, dst)
  }
}

execFileSync('zip', ['-rq', zipPath, '.'], { cwd: STAGE_DIR, stdio: 'inherit' })
fs.rmSync(STAGE_DIR, { recursive: true, force: true })

console.log(`[build-zip] 已生成扩展发布包: ${zipPath}`)
console.log(`[build-zip] APP_KEY ${APP_KEY ? '已注入' : '未指定（若线上开启 Turnstile，请传入 APP_KEY 后重打）'}`)
