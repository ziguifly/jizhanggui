/**
 * 基掌柜 · 持仓份额与成本本地加密工具（Web Crypto API · 零依赖）
 * 算法：PBKDF2-SHA256 (100,000 次) -> AES-256-GCM
 * 格式：v1:<base64(12字节IV)>.<base64(密文+AuthTag)>
 * 说明：与 Chrome 扩展 extension/shared.js 采用完全一致的参数，确保多端 100% 互通。
 */

const SALT_PREFIX = 'jizhanggui-holdings-e2e-v1:'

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

async function deriveAesKey(passphrase) {
  const norm = String(passphrase || '').trim().toUpperCase()
  const enc = new TextEncoder()
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(norm), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(SALT_PREFIX + norm),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

/** 将持仓对象 { [code]: { shares, cost } } 加密为 v1:... 字符串 */
export async function encryptHoldings(holdingsMap, passphrase) {
  const clean = {}
  for (const [code, h] of Object.entries(holdingsMap || {})) {
    if (!/^\d{6}$/.test(code)) continue
    const shares = Number(h?.shares) > 0 ? Number(h.shares) : 0
    const cost = Number(h?.cost) > 0 ? Number(h.cost) : 0
    if (shares > 0 || cost > 0) clean[code] = { shares, cost }
  }
  const key = await deriveAesKey(passphrase)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(clean))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  return `v1:${bytesToBase64(iv)}.${bytesToBase64(cipher)}`
}

/** 将 v1:... 密文解密为 { [code]: { shares, cost } }，失败返回 null */
export async function decryptHoldings(cipherText, passphrase) {
  const raw = String(cipherText || '').trim()
  if (!raw.startsWith('v1:') || !raw.includes('.')) return null
  try {
    const [ivB64, ctB64] = raw.slice(3).split('.')
    if (!ivB64 || !ctB64) return null
    const key = await deriveAesKey(passphrase)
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
