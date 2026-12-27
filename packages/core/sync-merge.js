/**
 * 基掌柜 · 多端云同步三方合并核心（按单只基金 updatedAt 合并，彻底消灭多端互相覆盖）
 */

import { normalizeItem } from './platforms.js'

/**
 * 合并本地与远端自选列表（并集 + 同代码取 updatedAt 较新者）
 * @param {Array} localItems 本地列表
 * @param {Array} remoteItems 远端列表
 * @param {number} [limit=100]
 */
export function mergeCloudItems(localItems = [], remoteItems = [], limit = 100) {
  const map = new Map()
  const order = []

  for (const raw of remoteItems || []) {
    const it = normalizeItem(raw)
    if (!/^\d{6}$/.test(it.code)) continue
    map.set(it.code, it)
    order.push(it.code)
  }

  for (const raw of localItems || []) {
    const loc = normalizeItem(raw)
    if (!/^\d{6}$/.test(loc.code)) continue
    const rem = map.get(loc.code)
    if (!rem) {
      map.set(loc.code, loc)
      order.push(loc.code)
    } else {
      const locTs = Number(loc.updatedAt) || 0
      const remTs = Number(rem.updatedAt) || 0
      const pickLocal = locTs >= remTs
      map.set(loc.code, {
        code: loc.code,
        tag: pickLocal ? (loc.tag || rem.tag) : (rem.tag || loc.tag),
        platform: pickLocal ? (loc.platform || rem.platform) : (rem.platform || loc.platform),
        shares: pickLocal ? (loc.shares || rem.shares) : (rem.shares || loc.shares),
        cost: pickLocal ? (loc.cost || rem.cost) : (rem.cost || loc.cost),
        updatedAt: Math.max(locTs, remTs),
      })
    }
  }

  return order.slice(0, limit).map((code) => map.get(code)).filter(Boolean)
}

/** 合并本地与远端交易流水（按 id 去重，按日期降序） */
export function mergeTxnsMap(localTxns = {}, remoteTxns = {}, maxPerFund = 200) {
  const out = {}
  const codes = new Set([...Object.keys(localTxns || {}), ...Object.keys(remoteTxns || {})])
  for (const code of codes) {
    if (!/^\d{6}$/.test(code)) continue
    const seen = new Map()
    for (const list of [remoteTxns?.[code], localTxns?.[code]]) {
      if (!Array.isArray(list)) continue
      for (const tx of list) {
        if (!tx || !tx.id) continue
        seen.set(tx.id, tx)
      }
    }
    const merged = [...seen.values()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    if (merged.length > 0) out[code] = merged.slice(0, maxPerFund)
  }
  return out
}
