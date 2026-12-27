/**
 * 基掌柜 · 共享端到端加密核心（Web Crypto API · 零依赖）
 * 算法：PBKDF2-SHA256 (100,000 次) -> AES-256-GCM
 * 格式：
 *   - v1:<base64(12B IV)>.<base64(密文)> —— 使用激活码派生（兼容旧版客户端）
 *   - v2:<base64(12B IV)>.<base64(密文)> —— 使用用户自定义口令派生（零知识 E2EE）
 * 载荷：顶层 { [code]: { shares, cost }, _txns?: { [code]: [...] } }（100% 向后兼容旧版解析器）
 */

const SALT_PREFIX_V1 = 'jizhanggui-holdings-e2e-v1:'
const SALT_PREFIX_V2 = 'jizhanggui-holdings-e2e-v2-custom:'
const MAX_CIPHER_LEN = 15800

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
  const norm = version === 'v2'
    ? String(passphrase || '').trim()
    : String(passphrase || '').trim().toUpperCase()
  const saltPrefix = version === 'v2' ? SALT_PREFIX_V2 : SALT_PREFIX_V1
  const enc = new TextEncoder()
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(norm), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltPrefix + norm),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

function buildCleanPayload(holdingsMap, txnsMap = null, maxTxnsPerFund = 30) {
  const clean = {}
  for (const [code, h] of Object.entries(holdingsMap || {})) {
    if (!/^\d{6}$/.test(code)) continue
    const shares = Number(h?.shares) > 0 ? Number(h.shares) : 0
    const cost = Number(h?.cost) > 0 ? Number(h.cost) : 0
    if (shares > 0 || cost > 0) clean[code] = { shares, cost }
  }
  if (txnsMap && typeof txnsMap === 'object' && maxTxnsPerFund > 0) {
    const cleanTxns = {}
    let hasAny = false
    for (const [code, arr] of Object.entries(txnsMap)) {
      if (!/^\d{6}$/.test(code) || !Array.isArray(arr) || arr.length === 0) continue
      cleanTxns[code] = arr.slice(0, maxTxnsPerFund).map((t) => ({
        id: String(t.id || '').slice(0, 24),
        date: String(t.date || '').slice(0, 10),
        type: String(t.type || 'buy').slice(0, 16),
        amount: Number(t.amount) || 0,
        nav: Number(t.nav) || 0,
        fee: Number(t.fee) || 0,
      }))
      hasAny = true
    }
    if (hasAny) clean._txns = cleanTxns
  }
  return clean
}

/**
 * 将持仓（与可选交易流水）加密为 v1:... 或 v2:... 字符串
 * @param {object} holdingsMap { [code]: { shares, cost } }
 * @param {string} passphrase 激活码（v1）或用户自定义口令（v2）
 * @param {{ txnsMap?: object, isCustomPassphrase?: boolean }} [opts]
 */
export async function encryptHoldings(holdingsMap, passphrase, opts = {}) {
  const version = opts.isCustomPassphrase ? 'v2' : 'v1'
  const key = await deriveAesKey(passphrase, version)

  // 自动裁剪交易流水以严格满足后端 16KB 密文上限
  for (const limit of [30, 10, 0]) {
    const payload = buildCleanPayload(holdingsMap, opts.txnsMap, limit)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const plain = new TextEncoder().encode(JSON.stringify(payload))
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
    const out = `${version}:${bytesToBase64(iv)}.${bytesToBase64(cipher)}`
    if (out.length <= MAX_CIPHER_LEN || limit === 0) return out
  }
  return ''
}

/**
 * 将 v1:... 或 v2:... 密文解密为原始对象（含 { [code]: { shares, cost } } 与可选 _txns）
 * 解密失败返回 null
 */
export async function decryptHoldings(cipherText, passphrase, customPassphrase = '') {
  const raw = String(cipherText || '').trim()
  let version = ''
  if (raw.startsWith('v1:')) version = 'v1'
  else if (raw.startsWith('v2:')) version = 'v2'
  else return null
  if (!raw.includes('.')) return null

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
