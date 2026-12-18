/**
 * 基掌柜浏览器扩展 · 后台角标刷新
 * - 兼容新版 items 结构与旧版 codes 迁移
 * - 统一走 JZG.apiGet（带无感会话 Token + 防重放时间戳）
 * - 非交易时段有缓存时自动跳过定时轮询
 */
importScripts('shared.js')

async function refreshBadge(force = false) {
  const {
    apiBase = self.JZG.DEFAULT_API,
    appKey = self.JZG.DEFAULT_APP_KEY || '',
    fundsCache = null,
  } = await chrome.storage.local.get(['apiBase', 'appKey', 'fundsCache'])

  const items = await self.JZG.loadNormalizedItems()
  const codes = items.map((it) => it.code).slice(0, 20)
  if (codes.length === 0) {
    chrome.action.setBadgeText({ text: '' })
    return
  }

  if (!force && !self.JZG.isTradingWindow() && fundsCache && Array.isArray(fundsCache.data) && fundsCache.data.length > 0) {
    applyBadgeFromData(fundsCache.data)
    return
  }

  try {
    const clientId = await self.JZG.ensureClientId()
    const json = await self.JZG.apiGet(
      apiBase,
      `/api/funds?codes=${codes.join(',')}&clientId=${encodeURIComponent(clientId)}`,
      appKey
    )
    if (!Array.isArray(json.data)) return
    await chrome.storage.local.set({
      fundsCache: { at: Date.now(), data: json.data, trading: Boolean(json.trading) },
    })
    applyBadgeFromData(json.data)
  } catch (e) {
    if (!fundsCache) chrome.action.setBadgeText({ text: '' })
  }
}

function applyBadgeFromData(data) {
  const rates = data
    .filter((f) => f && !f.error && Number.isFinite(Number(f.estimateRate)))
    .map((f) => Number(f.estimateRate))
  if (rates.length === 0) {
    chrome.action.setBadgeText({ text: '' })
    return
  }
  const avg = rates.reduce((a, b) => a + b, 0) / rates.length
  const text = (avg >= 0 ? '+' : '') + avg.toFixed(1)
  chrome.action.setBadgeText({ text: text.slice(0, 4) })
  chrome.action.setBadgeBackgroundColor({ color: avg >= 0 ? '#e11d48' : '#059669' })
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('jzg-refresh', { periodInMinutes: 5 })
  refreshBadge(true)
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'jzg-refresh') refreshBadge(false)
})

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'refresh') refreshBadge(true)
  if (msg && msg.type === 'updateBadge' && Array.isArray(msg.data)) {
    applyBadgeFromData(msg.data)
  }
})
