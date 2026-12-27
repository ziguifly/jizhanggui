/**
 * 基掌柜扩展共享层（同时供 background.js via importScripts 与 popup.html 使用）
 * - 统一平台常量、免费 10 / 会员 100 上限、持仓本地计算公式
 * - 统一无感会话 Token（X-Session-Token + X-Ts + 可选 X-App-Key + 401 自动续签）
 * - 统一 apiGet / apiPost 与交易时段判断
 */
(function (root) {
  const DEFAULT_API = 'https://jizhanggui.app'
  const DEFAULT_WEB = 'https://jizhanggui.app/app'
  const DEFAULT_APP_KEY = ''
  const DEFAULT_ITEMS = []
  const FREE_LIMIT = 10
  const MEMBER_LIMIT = 100

  const PLATFORMS = [
    { key: 'alipay', name: '支付宝', short: '支', clr: '#1677ff' },
    { key: 'eastmoney', name: '天天基金', short: '天', clr: '#e11d48' },
    { key: 'licaitong', name: '理财通', short: '理', clr: '#059669' },
    { key: 'bank', name: '银行', short: '银', clr: '#7c3aed' },
    { key: 'other', name: '其他', short: '他', clr: '#64748b' },
  ]
  const PLATFORM_MAP = Object.fromEntries(PLATFORMS.map((p) => [p.key, p]))

  let pendingSession = null

  function normalizeItem(it) {
    if (typeof it === 'string') return { code: it.trim(), tag: '', shares: 0, cost: 0, platform: '' }
    return {
      code: String(it?.code || '').trim(),
      tag: String(it?.tag || '').slice(0, 20),
      shares: Number(it?.shares) > 0 ? Number(it.shares) : 0,
      cost: Number(it?.cost) > 0 ? Number(it.cost) : 0,
      platform: PLATFORM_MAP[it?.platform] ? it.platform : '',
    }
  }

  /** 将旧版 codes: string[] 平滑迁移为 items: [{code,tag,shares,cost,platform}] */
  async function loadNormalizedItems() {
    const got = await chrome.storage.local.get(['items', 'codes'])
    if (Array.isArray(got.items)) {
      return got.items.filter((x) => x && /^\d{6}$/.test(String(x.code || ''))).map(normalizeItem)
    }
    if (Array.isArray(got.codes)) {
      const migrated = got.codes.filter((c) => /^\d{6}$/.test(String(c))).map((c) => normalizeItem(c))
      await chrome.storage.local.set({ items: migrated })
      return migrated
    }
    return DEFAULT_ITEMS.map((x) => ({ ...x }))
  }

  async function ensureClientId() {
    const got = await chrome.storage.local.get(['clientId'])
    if (got.clientId) return got.clientId
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    const id = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
    await chrome.storage.local.set({ clientId: id })
    return id
  }

  function isTradingWindow() {
    const bj = new Date(Date.now() + 8 * 60 * 60 * 1000)
    const day = bj.getUTCDay()
    if (day === 0 || day === 6) return false
    const m = bj.getUTCHours() * 60 + bj.getUTCMinutes()
    return (m >= 565 && m <= 695) || (m >= 775 && m <= 905)
  }

  /** 本地持仓市值与盈亏计算（与主站 Pinia store 100% 同口径） */
  function calcHoldingMetrics(it, fund, isMember) {
    if (!it || !(it.shares > 0) || !fund || fund.error) return null
    const nav = Number(fund.nav)
    const est = Number(fund.estimate)
    const rate = Number(fund.estimateRate)
    const price = isMember && Number.isFinite(est) && est > 0 ? est : nav
    if (!(price > 0)) return null
    const marketValue = price * it.shares
    const base = it.cost > 0 ? it.cost : nav
    const totalProfit = (price - base) * it.shares
    const totalRate = base > 0 ? ((price - base) / base) * 100 : 0
    let dayProfit = 0
    if (fund.realtime && Number.isFinite(est) && Number.isFinite(nav) && nav > 0) {
      dayProfit = (est - nav) * it.shares
    } else if (Number.isFinite(nav) && Number.isFinite(rate) && rate > -100) {
      const prevNav = nav / (1 + rate / 100)
      dayProfit = (nav - prevNav) * it.shares
    }
    return { marketValue, totalProfit, totalRate, dayProfit, price }
  }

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

  async function ensureSession(apiBase, appKey = '', forceRefresh = false) {
    const base = String(apiBase || DEFAULT_API).replace(/\/$/, '')
    if (!forceRefresh) {
      const stored = await chrome.storage.local.get(['sessionToken', 'sessionExp', 'sessionApi'])
      if (
        stored.sessionToken &&
        stored.sessionApi === base &&
        Number(stored.sessionExp) > Date.now() + 5 * 60 * 1000
      ) {
        return stored.sessionToken
      }
    } else {
      await chrome.storage.local.remove(['sessionToken', 'sessionExp', 'sessionApi'])
    }

    if (pendingSession) return pendingSession

    pendingSession = (async () => {
      const headers = { 'Content-Type': 'application/json' }
      if (appKey) headers['X-App-Key'] = appKey
      const bodyObj = {}
      if (!appKey) {
        try {
          const cfgRes = await fetch(`${base}/api/session/config`, { cache: 'no-store' })
          if (cfgRes.ok) {
            const cfg = await cfgRes.json()
            if (cfg?.data?.powDifficulty > 0) bodyObj.pow = await solvePow(cfg.data.powDifficulty)
          }
        } catch (e) {}
      }
      const res = await fetch(`${base}/api/session`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const json = await res.json()
      if (json.code !== 0 || !json.data?.token) {
        throw new Error(json.msg || '会话初始化失败')
      }
      await chrome.storage.local.set({
        sessionToken: json.data.token,
        sessionExp: Number(json.data.expiresAt) || Date.now() + 2 * 60 * 60 * 1000,
        sessionApi: base,
      })
      return json.data.token
    })()

    try {
      return await pendingSession
    } finally {
      pendingSession = null
    }
  }

  async function apiGetPublic(apiBase, path) {
    const base = String(apiBase || DEFAULT_API).replace(/\/$/, '')
    const res = await fetch(`${base}${path}`)
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const json = await res.json()
    if (json.code !== 0) throw new Error(json.msg || '请求失败')
    return json
  }

  async function apiGet(apiBase, path, appKey = '', _retried = false) {
    const base = String(apiBase || DEFAULT_API).replace(/\/$/, '')
    const token = await ensureSession(base, appKey, _retried)
    const res = await fetch(`${base}${path}`, {
      cache: 'no-store',
      headers: {
        'X-Session-Token': token,
        'X-Ts': String(Math.floor(Date.now() / 1000)),
      },
    })
    if (res.status === 401 && !_retried) {
      return apiGet(base, path, appKey, true)
    }
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const json = await res.json()
    if (json.code !== 0) throw new Error(json.msg || '请求失败')
    return json
  }

  async function apiPost(apiBase, path, payload, appKey = '', _retried = false) {
    const base = String(apiBase || DEFAULT_API).replace(/\/$/, '')
    const token = await ensureSession(base, appKey, _retried)
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Token': token,
        'X-Ts': String(Math.floor(Date.now() / 1000)),
      },
      body: JSON.stringify(payload || {}),
    })
    if (res.status === 401 && !_retried) {
      return apiPost(base, path, payload, appKey, true)
    }
    if (!res.ok) throw new Error('HTTP ' + res.status)
    return await res.json()
  }

  const SALT_PREFIX_V1 = 'jizhanggui-holdings-e2e-v1:'
  const SALT_PREFIX_V2 = 'jizhanggui-holdings-e2e-v2-custom:'

  function bytesToBase64(bytes) {
    let bin = ''
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i])
    return btoa(bin)
  }

  function base64ToBytes(b64) {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  }

  async function deriveAesKey(passphrase, version = 'v1') {
    const norm = version === 'v2' ? String(passphrase || '').trim() : String(passphrase || '').trim().toUpperCase()
    const saltPrefix = version === 'v2' ? SALT_PREFIX_V2 : SALT_PREFIX_V1
    const enc = new TextEncoder()
    const keyMat = await crypto.subtle.importKey('raw', enc.encode(norm), 'PBKDF2', false, ['deriveKey'])
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: enc.encode(saltPrefix + norm), iterations: 100000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    )
  }

  async function encryptHoldings(holdingsMap, passphrase, opts = {}) {
    const version = opts.isCustomPassphrase ? 'v2' : 'v1'
    const clean = {}
    for (const [code, h] of Object.entries(holdingsMap || {})) {
      if (!/^\d{6}$/.test(code)) continue
      const shares = Number(h?.shares) > 0 ? Number(h.shares) : 0
      const cost = Number(h?.cost) > 0 ? Number(h.cost) : 0
      if (shares > 0 || cost > 0) clean[code] = { shares, cost }
    }
    const key = await deriveAesKey(passphrase, version)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const plain = new TextEncoder().encode(JSON.stringify(clean))
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
    return `${version}:${bytesToBase64(iv)}.${bytesToBase64(cipher)}`
  }

  async function decryptHoldings(cipherText, passphrase, customPassphrase = '') {
    const raw = String(cipherText || '').trim()
    const version = raw.startsWith('v2:') ? 'v2' : (raw.startsWith('v1:') ? 'v1' : '')
    if (!version || !raw.includes('.')) return null
    const secret = version === 'v2' ? (customPassphrase || passphrase) : passphrase
    if (!secret) return null
    try {
      const [ivB64, ctB64] = raw.slice(3).split('.')
      if (!ivB64 || !ctB64) return null
      const key = await deriveAesKey(secret, version)
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(ivB64) },
        key,
        base64ToBytes(ctB64)
      )
      const obj = JSON.parse(new TextDecoder().decode(plainBuf))
      return obj && typeof obj === 'object' ? obj : null
    } catch (e) {
      return null
    }
  }

  root.JZG = {
    DEFAULT_API,
    DEFAULT_WEB,
    DEFAULT_APP_KEY,
    DEFAULT_ITEMS,
    FREE_LIMIT,
    MEMBER_LIMIT,
    PLATFORMS,
    PLATFORM_MAP,
    normalizeItem,
    loadNormalizedItems,
    ensureClientId,
    isTradingWindow,
    calcHoldingMetrics,
    ensureSession,
    apiGetPublic,
    apiGet,
    apiPost,
    encryptHoldings,
    decryptHoldings,
  }
})(typeof self !== 'undefined' ? self : window)
