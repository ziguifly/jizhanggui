/**
 * 基掌柜 · API 客户端（内置无感会话 Token + Turnstile 自动验证 + 401 透明续签）
 */

export function resolveApiBase() {
  const fromUrl = new URLSearchParams(location.search).get('api')
  if (fromUrl) return fromUrl.replace(/\/$/, '')
  if (typeof window !== 'undefined' && window.JZG_API_BASE) {
    return String(window.JZG_API_BASE).replace(/\/$/, '')
  }
  try {
    const custom = localStorage.getItem('jizhanggui_api_base')
    if (custom) return custom.replace(/\/$/, '')
  } catch (e) {}
  // Vite dev 环境走 /api 代理（同源无跨域）；生产同域直接走 location.origin
  if (import.meta.env.DEV) return ''
  return location.origin
}

export const API_BASE = resolveApiBase()

const SESSION_KEY = 'jzg_session_v1'
let sessionPromise = null
let cachedConfig = null
let turnstileScriptPromise = null

function loadStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const obj = JSON.parse(raw)
    // 提前 5 分钟过期，触发静默续签
    if (obj && obj.token && Number(obj.expiresAt) > Date.now() + 5 * 60 * 1000) {
      return obj
    }
  } catch (e) {}
  return null
}

function saveStoredSession(obj) {
  try {
    if (!obj) {
      localStorage.removeItem(SESSION_KEY)
      sessionStorage.removeItem(SESSION_KEY)
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(obj))
    }
  } catch (e) {}
}

function loadTurnstileScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('非浏览器环境'))
  if (window.turnstile && typeof window.turnstile.render === 'function') return Promise.resolve()
  if (turnstileScriptPromise) return turnstileScriptPromise
  turnstileScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-jzg-turnstile]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('验证组件加载失败')), { once: true })
      return
    }
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.defer = true
    s.setAttribute('data-jzg-turnstile', '1')
    s.onload = () => resolve()
    s.onerror = () => {
      turnstileScriptPromise = null
      reject(new Error('人机验证组件加载失败，请检查网络'))
    }
    document.head.appendChild(s)
  })
  return turnstileScriptPromise
}

async function getTurnstileToken(siteKey) {
  await loadTurnstileScript()
  return new Promise((resolve, reject) => {
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;'
    document.body.appendChild(host)
    let widgetId = null
    let settled = false
    const cleanup = () => {
      try { if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId) } catch (e) {}
      try { host.remove() } catch (e) {}
    }
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('安全验证超时，请检查网络或刷新重试'))
    }, 25000)

    try {
      widgetId = window.turnstile.render(host, {
        sitekey: siteKey,
        size: 'invisible',
        execution: 'render',
        callback: (token) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          cleanup()
          resolve(token)
        },
        'error-callback': (errCode) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          cleanup()
          const suffix = errCode ? `（${errCode}）` : ''
          reject(new Error(`安全验证未通过${suffix}，请刷新重试`))
        },
        'timeout-callback': () => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          cleanup()
          reject(new Error('安全验证超时，请刷新重试'))
        },
      })
    } catch (e) {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        cleanup()
        reject(e)
      }
    }
  })
}

const PROD_TURNSTILE_SITE_KEY = ''

async function solvePow(difficulty) {
  const bits = Math.min(20, Math.max(0, parseInt(difficulty, 10) || 0))
  if (bits === 0) return null
  const ts = Math.floor(Date.now() / 1000)
  const enc = new TextEncoder()
  for (let nonce = 0; nonce < 2000000; nonce++) {
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', enc.encode(`jzg-pow:${ts}:${nonce}`))
    )
    let zeroBits = 0
    for (const byte of digest) {
      if (byte === 0) { zeroBits += 8; continue }
      zeroBits += Math.clz32(byte) - 24
      break
    }
    if (zeroBits >= bits) return { ts, nonce: String(nonce) }
  }
  return null
}

async function fetchSessionConfig() {
  if (cachedConfig) return cachedConfig
  try {
    const res = await fetch(API_BASE + '/api/session/config', { cache: 'no-store' })
    if (res.ok) {
      const json = await res.json()
      if (json && json.code === 0 && json.data) {
        cachedConfig = json.data
        return cachedConfig
      }
    }
  } catch (e) {}
  return { sessionRequired: true, turnstileRequired: false, turnstileSiteKey: PROD_TURNSTILE_SITE_KEY, powDifficulty: 0 }
}

/** 获取有效会话 Token（并发请求共享同一个 Promise，用户全程无感） */
export async function ensureSession(forceRefresh = false) {
  if (!forceRefresh) {
    const existing = loadStoredSession()
    if (existing) return existing.token
  } else {
    saveStoredSession(null)
  }
  if (sessionPromise) return sessionPromise

  sessionPromise = (async () => {
    const cfg = await fetchSessionConfig()
    if (cfg && cfg.sessionRequired === false) return ''

    const headers = { 'Content-Type': 'application/json' }
    const appKey = (typeof window !== 'undefined' && window.JZG_APP_KEY) ? String(window.JZG_APP_KEY) : ''
    if (appKey) headers['X-App-Key'] = appKey

    const bodyObj = {}
    if (cfg.turnstileRequired && cfg.turnstileSiteKey && !appKey) {
      bodyObj.turnstileToken = await getTurnstileToken(cfg.turnstileSiteKey)
    }
    if (cfg.powDifficulty > 0 && !appKey) {
      bodyObj.pow = await solvePow(cfg.powDifficulty)
    }

    const res = await fetch(API_BASE + '/api/session', {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
    })
    if (!res.ok) {
      let msg = 'HTTP ' + res.status
      try {
        const errJson = await res.json()
        if (errJson && errJson.msg) msg = errJson.msg
      } catch (e) {}
      throw new Error(msg)
    }
    const json = await res.json()
    if (json.code !== 0 || !json.data?.token) {
      throw new Error(json.msg || '会话初始化失败')
    }
    saveStoredSession({ token: json.data.token, expiresAt: json.data.expiresAt })
    return json.data.token
  })()

  try {
    return await sessionPromise
  } finally {
    sessionPromise = null
  }
}

async function authHeaders(extra = {}, forceRefresh = false) {
  const token = await ensureSession(forceRefresh)
  const h = { ...extra, 'X-Ts': String(Math.floor(Date.now() / 1000)) }
  if (token) h['X-Session-Token'] = token
  return h
}

export function friendlyError(err) {
  const m = String(err && err.message ? err.message : err || '')
  if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(m)) {
    if (import.meta.env.DEV || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      return '无法连接本地接口（localhost:8787），请确认 Worker 已启动'
    }
    return '网络连接失败，请检查网络后重试'
  }
  if (/AbortError|timeout|超时/i.test(m)) return '请求超时，请稍后重试'
  if (/HTTP 429/i.test(m)) return '请求过于频繁，请稍后再试'
  if (/HTTP 401|HTTP 403/i.test(m)) return '安全校验未通过，请刷新页面重试'
  if (/HTTP 5\d\d/i.test(m)) return '服务暂时繁忙，请稍后重试'
  if (/HTTP 404/i.test(m)) return '接口未找到，请刷新页面'
  if (/HTTP \d+/i.test(m)) return '服务响应异常，请稍后重试'
  if (/[\u4e00-\u9fa5]/.test(m)) return m
  return '数据获取失败，请稍后重试'
}

/** 公共只读接口（如 /api/indices）：免等待 Turnstile、不带自定义头以避开跨域预检，并允许命中浏览器与 EdgeOne 边缘缓存 */
export async function apiGetPublic(path, raw = false) {
  const res = await fetch(API_BASE + path)
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const json = await res.json()
  if (json.code !== 0) throw new Error(json.msg || '请求失败')
  return raw ? json : json.data
}

export async function apiGet(path, raw = false, _retried = false, signal = undefined) {
  const headers = await authHeaders({}, _retried)
  if (signal && signal.aborted) {
    const err = new Error('Aborted')
    err.name = 'AbortError'
    throw err
  }
  const res = await fetch(API_BASE + path, { cache: 'no-store', headers, signal })
  if (res.status === 401 && !_retried) {
    return apiGet(path, raw, true, signal)
  }
  if (!res.ok) {
    let msg = 'HTTP ' + res.status
    try {
      const errJson = await res.json()
      if (errJson && errJson.msg) msg = errJson.msg
    } catch (e) {}
    throw new Error(msg)
  }
  const json = await res.json()
  if (json.code !== 0) throw new Error(json.msg || '请求失败')
  return raw ? json : json.data
}

export async function apiPost(path, payload, _retried = false) {
  const headers = await authHeaders({ 'Content-Type': 'application/json' }, _retried)
  const res = await fetch(API_BASE + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })
  if (res.status === 401 && !_retried) {
    return apiPost(path, payload, true)
  }
  if (!res.ok) {
    let msg = 'HTTP ' + res.status
    try {
      const errJson = await res.json()
      if (errJson && errJson.msg) msg = errJson.msg
    } catch (e) {}
    throw new Error(msg)
  }
  return await res.json()
}

export const fmt = (n, d = 4) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? Number(n).toFixed(d) : '--')
export const fmtMoney = (n) => (Number.isFinite(n) ? Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '--')
export const pct = (n) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? (Number(n) >= 0 ? '+' : '') + Number(n).toFixed(2) + '%' : '--')
export const cls = (n) => (Number(n) > 0 ? 'up' : Number(n) < 0 ? 'down' : '')
