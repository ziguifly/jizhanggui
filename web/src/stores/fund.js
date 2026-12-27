import { defineStore } from 'pinia'
import { apiGet, apiGetPublic, apiPost, friendlyError } from '../utils/api'
import { encryptHoldings, decryptHoldings } from '../utils/crypto'
import { syncNativeStatusBar, exportNativeTextFile, isNativeApp } from '../utils/native'
import { PLATFORMS, PLATFORM_MAP, PLATFORM_NAME_TO_KEY, normalizeItem } from '../../../packages/core/platforms.js'
import { calcHoldingMetrics as coreCalcHoldingMetrics, recalcHoldingFromTxns } from '../../../packages/core/metrics.js'
import { mergeCloudItems, mergeTxnsMap } from '../../../packages/core/sync-merge.js'

export { PLATFORMS, PLATFORM_MAP, PLATFORM_NAME_TO_KEY }

const STORAGE_KEY = 'jizhanggui_items_v1'
const FUNDS_CACHE_KEY = 'jizhanggui_funds_cache_v1'
const INDICES_CACHE_KEY = 'jizhanggui_indices_cache_v1'
const CLIENT_KEY = 'jizhanggui_client_v1'
const SYNC_CODE_KEY = 'jizhanggui_sync_code'
const MEMBER_CACHE_KEY = 'jizhanggui_member_cache_v1'
const SYNC_HOLDINGS_KEY = 'jizhanggui_sync_holdings_v1'
const CLOUD_VER_KEY = 'jizhanggui_cloud_ver_v1'
const CUSTOM_PASS_KEY = 'jizhanggui_custom_pass_v1'
const THEME_KEY = 'jizhanggui_theme'
const TIP_DISMISS_KEY = 'jizhanggui_grouptip_off'
const PRIVACY_MASK_KEY = 'jizhanggui_privacy_mask'
const TXNS_KEY = 'jizhanggui_txns_v1'
const DAILY_PNL_KEY = 'jizhanggui_daily_pnl_v1'

const DEFAULT_ITEMS = []

function loadTxns() {
  try {
    const raw = localStorage.getItem(TXNS_KEY)
    if (!raw) return {}
    const obj = JSON.parse(raw)
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
  } catch (e) { return {} }
}

function loadDailyPnl() {
  try {
    const raw = localStorage.getItem(DAILY_PNL_KEY)
    if (!raw) return {}
    const obj = JSON.parse(raw)
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
  } catch (e) { return {} }
}

function todayStrBJ() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function loadClientId() {
  try {
    let id = localStorage.getItem(CLIENT_KEY)
    if (!id) {
      const bytes = new Uint8Array(16)
      crypto.getRandomValues(bytes)
      id = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
      localStorage.setItem(CLIENT_KEY, id)
    }
    return id
  } catch (e) {
    return 'fallback' + Date.now().toString(36)
  }
}

function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_ITEMS.map((x) => ({ ...x }))
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return DEFAULT_ITEMS.map((x) => ({ ...x }))
    return arr.filter((it) => it && /^\d{6}$/.test(it.code)).map(normalizeItem)
  } catch (e) {
    return DEFAULT_ITEMS.map((x) => ({ ...x }))
  }
}

function loadFundsCache() {
  try {
    const raw = localStorage.getItem(FUNDS_CACHE_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.filter((f) => f && /^\d{6}$/.test(f.code) && !f.error) : []
  } catch (e) {
    return []
  }
}

function loadIndicesCache() {
  try {
    const raw = localStorage.getItem(INDICES_CACHE_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  } catch (e) {
    return []
  }
}

function loadMemberCache() {
  try {
    const raw = localStorage.getItem(MEMBER_CACHE_KEY)
    if (!raw) return { isMember: false }
    const m = JSON.parse(raw)
    if (m && m.isMember && (!m.expiresAt || Number(m.expiresAt) > Date.now())) {
      return { isMember: true, expiresAt: Number(m.expiresAt) || 0 }
    }
    if (m && m.expired) return { isMember: false, expired: true, expiresAt: Number(m.expiresAt) || 0 }
  } catch (e) {}
  return { isMember: false }
}

let pushTimer = null
let lastPushedHash = ''
let refreshTimer = null
let lastRedeemedAt = 0
let toastSeed = 0

export const useFundStore = defineStore('fund', {
  state: () => ({
    theme: (() => { try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' } })(),
    items: loadItems(),
    funds: loadFundsCache(),
    indices: loadIndicesCache(),
    indexError: '',
    clientId: loadClientId(),
    member: loadMemberCache(),
    memberQueryFailed: false,
    syncCode: (() => { try { return localStorage.getItem(SYNC_CODE_KEY) || '' } catch { return '' } })(),
    // 会员可选开关：同步持仓份额与成本（本地 AES-256-GCM 加密后上传，默认开启）
    syncHoldings: (() => { try { return localStorage.getItem(SYNC_HOLDINGS_KEY) !== '0' } catch { return true } })(),
    cloudVersion: (() => { try { return Number(localStorage.getItem(CLOUD_VER_KEY) || 0) || 0 } catch { return 0 } })(),
    customSyncPassphrase: (() => { try { return localStorage.getItem(CUSTOM_PASS_KEY) || '' } catch { return '' } })(),
    syncing: false,
    lastSyncAt: 0,
    banners: {},
    statusText: '数据加载中…',
    statusIsError: false,
    loading: false,
    groupTipDismissed: (() => { try { return localStorage.getItem(TIP_DISMISS_KEY) === '1' } catch { return false } })(),
    // 筛选、排序与批量状态
    platformFilter: 'all',
    keyword: '',
    sortBy: 'manual',
    batchMode: false,
    selectedCodes: [],
    expandedCodes: [],
    collapsedPlatforms: [],
    // 隐私防窥模式（隐藏所有金额/份额/盈亏）
    privacyMasked: (() => { try { return localStorage.getItem(PRIVACY_MASK_KEY) === '1' } catch { return false } })(),
    // 本地轻交易流水 & 每日收益快照（收益日历）
    txnsByCode: loadTxns(),
    dailyPnl: loadDailyPnl(),
    // 全局弹层 & 体检预选
    memberModalOpen: false,
    ioModalOpen: false,
    supportModalOpen: false,
    profitCalendarOpen: false,
    updateInfo: null,
    diagnosePresetCodes: null,
    // Toast 队列
    toasts: [],
  }),

  getters: {
    limit: (s) => (s.member.isMember ? 100 : 10),
    fundsByCode: (s) => new Map(s.funds.map((f) => [f.code, f])),
    holdCount: (s) => s.items.filter((it) => it.shares > 0).length,
    hasAnyGrouped: (s) => s.items.some((it) => Boolean(it.platform)),
    latestTime: (s) => {
      const times = s.funds.map((f) => f.estimateTime || f.navDate).filter(Boolean)
      return times.length ? times.sort().slice(-1)[0] : '--'
    },
    avgChangeRate: (s) => {
      const rates = s.funds.filter((f) => !f.error && Number.isFinite(f.estimateRate)).map((f) => f.estimateRate)
      if (!rates.length) return null
      return rates.reduce((a, b) => a + b, 0) / rates.length
    },
    navUpdateProgress: (s) => {
      const valid = s.funds.filter((f) => f && !f.error)
      const total = valid.length
      if (total === 0) return { show: false, updated: 0, total: 0, pct: 0 }
      const updated = valid.filter((f) => f.navUpdatedToday).length
      const anyRealtime = valid.some((f) => f.realtime)
      const show = !anyRealtime && updated > 0
      return { show, updated, total, pct: Math.round((updated / total) * 100) }
    },
    portfolioTotals() {
      let totalMv = 0
      let totalCost = 0
      let totalPnl = 0
      let totalDayPnl = 0
      let hasHold = false
      for (const it of this.items) {
        const m = this.calcHoldingMetrics(it)
        if (m) {
          totalMv += m.marketValue
          totalCost += m.totalCost
          totalPnl += m.totalProfit
          totalDayPnl += m.dayProfit
          hasHold = true
        }
      }
      const totalRate = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0
      return { totalMv, totalCost, totalPnl, totalDayPnl, totalRate, hasHold }
    },
    platformCounts: (s) => {
      const counts = { all: s.items.length, ungrouped: 0 }
      for (const p of PLATFORMS) counts[p.key] = 0
      for (const it of s.items) {
        if (it.platform && counts[it.platform] !== undefined) counts[it.platform]++
        else counts.ungrouped++
      }
      return counts
    },
    visibleItems() {
      const byCode = this.fundsByCode
      const kw = this.keyword.trim().toLowerCase()
      let list = this.items.filter((it) => {
        if (this.platformFilter === 'ungrouped' && (it.platform || '') !== '') return false
        if (this.platformFilter !== 'all' && this.platformFilter !== 'ungrouped' && it.platform !== this.platformFilter) return false
        if (kw) {
          const f = byCode.get(it.code)
          const hay = `${it.code} ${it.tag || ''} ${f?.name || ''}`.toLowerCase()
          if (!hay.includes(kw)) return false
        }
        return true
      })
      if (this.sortBy !== 'manual') {
        list = list.slice().sort((a, b) => {
          const fa = byCode.get(a.code)
          const fb = byCode.get(b.code)
          if (this.sortBy === 'rate_desc') return (fb?.estimateRate ?? -999) - (fa?.estimateRate ?? -999)
          if (this.sortBy === 'rate_asc') return (fa?.estimateRate ?? 999) - (fb?.estimateRate ?? 999)
          const ma = this.calcHoldingMetrics(a)
          const mb = this.calcHoldingMetrics(b)
          if (this.sortBy === 'pnl_desc') return (mb?.totalProfit ?? -1e12) - (ma?.totalProfit ?? -1e12)
          if (this.sortBy === 'val_desc') return (mb?.marketValue ?? -1) - (ma?.marketValue ?? -1)
          return 0
        })
      }
      return list
    },
    groupedVisible() {
      const visible = this.visibleItems
      const useGrouping = this.sortBy === 'manual' && this.platformFilter === 'all' && !this.keyword.trim()
      if (!useGrouping) return [{ key: '__flat__', items: visible, hideHeader: true }]
      const order = [...PLATFORMS.map((p) => p.key), '']
      const groups = order
        .map((key) => ({ key, items: visible.filter((it) => (it.platform || '') === key), hideHeader: false }))
        .filter((g) => g.items.length > 0)
      if (groups.length === 1 && groups[0].key === '') groups[0].hideHeader = true
      return groups
    },
  },

  actions: {
    applyTheme(mode) {
      this.theme = mode === 'dark' ? 'dark' : 'light'
      document.documentElement.setAttribute('data-theme', this.theme)
      try { localStorage.setItem(THEME_KEY, this.theme) } catch (e) {}
      syncNativeStatusBar(this.theme)
    },
    toggleTheme() {
      this.applyTheme(this.theme === 'dark' ? 'light' : 'dark')
    },
    togglePrivacyMask() {
      this.privacyMasked = !this.privacyMasked
      try { localStorage.setItem(PRIVACY_MASK_KEY, this.privacyMasked ? '1' : '0') } catch (e) {}
    },
    saveTxns() {
      try { localStorage.setItem(TXNS_KEY, JSON.stringify(this.txnsByCode)) } catch (e) {}
    },
    saveDailyPnl() {
      try {
        const keys = Object.keys(this.dailyPnl).sort()
        if (keys.length > 365) {
          for (const k of keys.slice(0, keys.length - 365)) delete this.dailyPnl[k]
        }
        localStorage.setItem(DAILY_PNL_KEY, JSON.stringify(this.dailyPnl))
      } catch (e) {}
    },
    recordDailyPnlSnapshot() {
      const totals = this.portfolioTotals
      if (!totals.hasHold) return
      const bj = new Date(Date.now() + 8 * 60 * 60 * 1000)
      const day = bj.getUTCDay()
      if (day === 0 || day === 6) return
      const today = todayStrBJ()
      const heldCodes = this.items.filter((it) => it.shares > 0).map((it) => it.code)
      const heldFunds = heldCodes.map((c) => this.fundsByCode.get(c)).filter((f) => f && !f.error)
      if (heldFunds.length === 0) return
      const allConfirmed = heldFunds.every((f) => f.navUpdatedToday)
      this.dailyPnl[today] = {
        dayPnl: Number(totals.totalDayPnl.toFixed(2)),
        totalMv: Number(totals.totalMv.toFixed(2)),
        totalPnl: Number(totals.totalPnl.toFixed(2)),
        confirmed: allConfirmed,
        updatedAt: Date.now(),
      }
      this.saveDailyPnl()
    },
    addTransaction(code, draft) {
      const it = this.items.find((x) => x.code === code)
      if (!it) return
      const list = Array.isArray(this.txnsByCode[code]) ? [...this.txnsByCode[code]] : []
      const tx = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        date: String(draft.date || todayStrBJ()).slice(0, 10),
        type: String(draft.type || 'buy'),
        amount: Math.max(0, Number(draft.amount) || 0),
        nav: Math.max(0, Number(draft.nav) || 0),
        fee: Math.max(0, Number(draft.fee) || 0),
      }
      list.unshift(tx)
      this.txnsByCode = { ...this.txnsByCode, [code]: list.slice(0, 200) }
      this.saveTxns()
      const summary = recalcHoldingFromTxns(this.txnsByCode[code])
      it.shares = summary.shares
      it.cost = summary.cost
      it.updatedAt = Date.now()
      this.afterDataChange()
      this.showToast(`已记账并更新持仓：${summary.shares} 份 / 成本 ${summary.cost}`)
    },
    removeTransaction(code, id) {
      const list = Array.isArray(this.txnsByCode[code]) ? this.txnsByCode[code].filter((t) => t.id !== id) : []
      this.txnsByCode = { ...this.txnsByCode, [code]: list }
      this.saveTxns()
      const it = this.items.find((x) => x.code === code)
      if (it) {
        const summary = recalcHoldingFromTxns(list)
        it.shares = summary.shares
        it.cost = summary.cost
        it.updatedAt = Date.now()
        this.afterDataChange()
      }
      this.showToast('已删除该笔流水并重算持仓')
    },

    showToast(msg, opts = {}) {
      const id = ++toastSeed
      this.toasts.push({
        id,
        msg,
        type: opts.type || 'info',
        actionText: opts.actionText || '',
        onAction: opts.onAction || null,
      })
      setTimeout(() => { this.removeToast(id) }, opts.duration || 3200)
    },
    removeToast(id) {
      this.toasts = this.toasts.filter((t) => t.id !== id)
    },

    setBanner(key, info) {
      if (!info) delete this.banners[key]
      else this.banners[key] = info
    },

    saveItems() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items)) } catch (e) {}
    },
    saveFundsCache() {
      try {
        const good = this.funds.filter((f) => f && !f.error && Number(f.nav) > 0)
        localStorage.setItem(FUNDS_CACHE_KEY, JSON.stringify(good))
      } catch (e) {}
    },
    saveSyncCode(code) {
      this.syncCode = code || ''
      try { code ? localStorage.setItem(SYNC_CODE_KEY, code) : localStorage.removeItem(SYNC_CODE_KEY) } catch (e) {}
    },
    saveMemberCache(member) {
      try {
        if (member && (member.isMember || member.expired)) {
          localStorage.setItem(MEMBER_CACHE_KEY, JSON.stringify(member))
        } else {
          localStorage.removeItem(MEMBER_CACHE_KEY)
        }
      } catch (e) {}
    },
    dismissGroupTip() {
      this.groupTipDismissed = true
      try { localStorage.setItem(TIP_DISMISS_KEY, '1') } catch (e) {}
    },

    calcHoldingMetrics(it) {
      const f = this.fundsByCode.get(it.code)
      return coreCalcHoldingMetrics(it, f, this.member.isMember)
    },

    buildCloudPayload() {
      return this.items.map(({ code, tag, platform, updatedAt }) => ({
        code,
        tag,
        platform,
        updatedAt: Number(updatedAt) || 0,
      }))
    },

    buildHoldingsMap() {
      const map = {}
      for (const it of this.items) {
        if (it.shares > 0 || it.cost > 0) {
          map[it.code] = { shares: it.shares, cost: it.cost }
        }
      }
      return map
    },

    saveCloudVersion(v) {
      const num = Number(v) || 0
      this.cloudVersion = num
      try { localStorage.setItem(CLOUD_VER_KEY, String(num)) } catch (e) {}
    },

    async setCustomSyncPassphrase(pass) {
      const clean = String(pass || '').trim()
      this.customSyncPassphrase = clean
      try {
        if (clean) localStorage.setItem(CUSTOM_PASS_KEY, clean)
        else localStorage.removeItem(CUSTOM_PASS_KEY)
      } catch (e) {}
      if (this.member.isMember && this.syncCode && this.syncHoldings) {
        await this.pushCloud(true)
      }
      this.showToast(clean ? '已启用自定义口令零知识加密同步' : '已切换回默认激活码加密同步')
    },

    async toggleSyncHoldings(val) {
      const next = val !== undefined ? Boolean(val) : !this.syncHoldings
      this.syncHoldings = next
      try { localStorage.setItem(SYNC_HOLDINGS_KEY, next ? '1' : '0') } catch (e) {}
      if (this.member.isMember && this.syncCode) {
        await this.pushCloud(true)
        this.showToast(next ? '已开启持仓加密同步（本地 AES-256 加密）' : '已关闭持仓同步，并已清除云端加密持仓')
      }
    },

    afterDataChange() {
      this.saveItems()
      this.schedulePushCloud()
    },

    schedulePushCloud() {
      if (!this.member.isMember || !this.syncCode) return
      clearTimeout(pushTimer)
      pushTimer = setTimeout(() => { this.pushCloud(false) }, 1500)
    },

    async pushCloud(force = false, _conflictRetried = false) {
      if (!this.member.isMember || !this.syncCode || this.syncing) return false
      const cleanItems = this.buildCloudPayload()
      const holdMap = this.syncHoldings ? this.buildHoldingsMap() : null
      const txnsMap = this.syncHoldings ? this.txnsByCode : null
      const hash = JSON.stringify({ cleanItems, syncHoldings: this.syncHoldings, holdMap, txnsMap, custom: Boolean(this.customSyncPassphrase) })
      if (!force && hash === lastPushedHash) return true
      try {
        let encryptedHoldings = ''
        const hasHoldOrTxns = (holdMap && Object.keys(holdMap).length > 0) || (txnsMap && Object.keys(txnsMap).length > 0)
        if (this.syncHoldings && hasHoldOrTxns) {
          const useCustom = Boolean(this.customSyncPassphrase)
          encryptedHoldings = await encryptHoldings(
            holdMap || {},
            useCustom ? this.customSyncPassphrase : this.syncCode,
            { txnsMap, isCustomPassphrase: useCustom }
          )
        }
        const payload = {
          code: this.syncCode,
          clientId: this.clientId,
          items: cleanItems,
          encryptedHoldings,
        }
        if (this.cloudVersion > 0) payload.baseVersion = this.cloudVersion

        const res = await apiPost('/api/data', payload)
        // 乐观锁冲突（409）：远端有更新版本，自动按单基 updatedAt 三方合并后重试提交
        if (res.code === 409 && !_conflictRetried) {
          const remoteItems = Array.isArray(res.items) ? res.items : []
          let remoteHold = null
          if (this.syncHoldings && res.encryptedHoldings) {
            remoteHold = await decryptHoldings(res.encryptedHoldings, this.syncCode, this.customSyncPassphrase)
          }
          const remoteExpanded = remoteItems.map((it) => {
            const h = remoteHold && remoteHold[it.code]
            return {
              ...it,
              shares: Number(h?.shares) > 0 ? Number(h.shares) : 0,
              cost: Number(h?.cost) > 0 ? Number(h.cost) : 0,
            }
          })
          this.items = mergeCloudItems(this.items, remoteExpanded, 100)
          if (remoteHold && remoteHold._txns) {
            this.txnsByCode = mergeTxnsMap(this.txnsByCode, remoteHold._txns)
            this.saveTxns()
          }
          this.saveItems()
          this.saveCloudVersion(res.version || this.cloudVersion)
          return this.pushCloud(true, true)
        }

        if (res.code !== 0) {
          this.setBanner('cloud', { type: 'err', msg: '云同步失败：' + (res.msg || '请稍后重试') })
          return false
        } else {
          lastPushedHash = hash
          this.lastSyncAt = Date.now()
          if (res.version) this.saveCloudVersion(res.version)
          this.setBanner('cloud', null)
          return true
        }
      } catch (e) {
        this.setBanner('cloud', { type: 'err', msg: '云同步失败，改动已保存在本机：' + friendlyError(e) })
        return false
      }
    },

    async pullCloud(mergeLocal = false) {
      if (!this.member.isMember || !this.syncCode) return false
      this.syncing = true
      this.setBanner('cloud', null)
      let needInitPush = false
      let needMergePush = false
      let ok = false
      try {
        const res = await apiGet('/api/data?code=' + encodeURIComponent(this.syncCode) + '&clientId=' + encodeURIComponent(this.clientId), true)
        if (res && typeof res.version === 'number') this.saveCloudVersion(res.version)
        if (res && Array.isArray(res.items)) {
          const localHold = new Map(this.items.map((it) => [it.code, { shares: it.shares, cost: it.cost }]))
          let cloudHold = null
          if (this.syncHoldings && res.encryptedHoldings) {
            cloudHold = await decryptHoldings(res.encryptedHoldings, this.syncCode, this.customSyncPassphrase)
            if (cloudHold === null && res.encryptedHoldings.startsWith('v2:')) {
              this.setBanner('cloud', { type: 'warn', msg: '云端持仓使用了自定义口令加密，请在会员中心输入一致的自定义口令以解密' })
            }
          }
          if (cloudHold && cloudHold._txns) {
            this.txnsByCode = mergeTxnsMap(this.txnsByCode, cloudHold._txns)
            this.saveTxns()
          }
          const cloudItems = res.items.filter((it) => it && /^\d{6}$/.test(it.code)).map((it) => {
            const loc = localHold.get(it.code)
            const cld = cloudHold && cloudHold[it.code]
            let shares = loc?.shares || 0
            let cost = loc?.cost || 0
            if (this.syncHoldings && cld) {
              if (Number(cld.shares) > 0 || Number(cld.cost) > 0) {
                shares = Number(cld.shares) > 0 ? Number(cld.shares) : 0
                cost = Number(cld.cost) > 0 ? Number(cld.cost) : 0
              }
            }
            if (mergeLocal && this.syncHoldings && (!cld || !(Number(cld.shares) > 0)) && loc && loc.shares > 0) {
              shares = loc.shares
              cost = loc.cost
              needMergePush = true
            }
            return {
              code: it.code,
              tag: String(it.tag || ''),
              shares,
              cost,
              platform: PLATFORM_MAP[it.platform] ? it.platform : '',
              updatedAt: Number(it.updatedAt) || 0,
            }
          })
          if (mergeLocal && this.items.length > 0) {
            const beforeLen = cloudItems.length
            const merged = mergeCloudItems(this.items, cloudItems, 100)
            if (merged.length !== beforeLen) needMergePush = true
            this.items = merged
          } else {
            this.items = cloudItems
          }
          const curHoldMap = this.syncHoldings ? this.buildHoldingsMap() : null
          const curTxnsMap = this.syncHoldings ? this.txnsByCode : null
          lastPushedHash = JSON.stringify({
            cleanItems: this.buildCloudPayload(),
            syncHoldings: this.syncHoldings,
            holdMap: curHoldMap,
            txnsMap: curTxnsMap,
            custom: Boolean(this.customSyncPassphrase),
          })
          this.lastSyncAt = Date.now()
          this.saveItems()
          await this.loadFunds()
          ok = true
        } else if (res && res.items === null) {
          needInitPush = true
          ok = true
        }
      } catch (e) {
        this.setBanner('cloud', { type: 'err', msg: '云同步拉取失败，当前显示本机数据：' + friendlyError(e) })
      } finally {
        this.syncing = false
      }
      if (needInitPush || needMergePush) {
        const pushed = await this.pushCloud(true)
        if (!pushed) return false
      }
      return ok
    },

    async loadMember() {
      try {
        const res = await apiGet('/api/member?clientId=' + encodeURIComponent(this.clientId))
        // 兑换后 90 秒内忽略非会员瞬态结果（兼容 KV 跨节点传播延迟，防止误清空刚绑定的 syncCode）
        if (!res.isMember && !res.expired && lastRedeemedAt > 0 && Date.now() - lastRedeemedAt < 90 * 1000) {
          this.memberQueryFailed = false
          return true
        }
        this.member = res
        this.memberQueryFailed = false
        this.saveMemberCache(this.member)
        if (!this.member.isMember) this.saveSyncCode('')
        return true
      } catch (e) {
        this.memberQueryFailed = true
        return false
      }
    },

    async redeemCode(rawCode) {
      const code = String(rawCode || '').trim().toUpperCase()
      if (!code) return { ok: false, msg: '请输入激活码' }
      try {
        const res = await apiPost('/api/redeem', { code, clientId: this.clientId })
        if (res.code === 0) {
          lastRedeemedAt = Date.now()
          this.saveSyncCode(code)
          // 直接使用兑换接口返回的 expiresAt 立即激活会员态，避免二次 GET /api/member 抖动造成状态错位
          this.member = {
            isMember: true,
            expiresAt: res.expiresAt || this.member.expiresAt || 0,
          }
          this.saveMemberCache(this.member)
          this.memberQueryFailed = false
          this.restartAutoRefresh()
          const synced = await this.pullCloud(true)
          this.showToast(synced ? '会员已激活，已切换为 60 秒自动刷新' : '会员已激活（云同步稍后自动重试）')
          return {
            ok: true,
            msg: synced ? '✓ 兑换成功，会员权益与云同步已开启' : '✓ 兑换成功，会员权益已开启（云同步拉取失败，稍后可点立即同步）',
          }
        }
        return { ok: false, msg: res.msg || '兑换失败' }
      } catch (e) {
        return { ok: false, msg: friendlyError(e) }
      }
    },

    async loadFunds() {
      const codes = this.items.map((it) => it.code)
      if (codes.length === 0) {
        this.funds = []
        this.statusText = '暂无自选基金'
        this.statusIsError = false
        this.setBanner('network', null)
        return
      }
      this.statusText = '数据更新中…'
      this.statusIsError = false
      const prevByCode = new Map(this.funds.filter((f) => f && !f.error).map((f) => [f.code, f]))

      const batches = []
      for (let i = 0; i < codes.length; i += 20) batches.push(codes.slice(i, i + 20))

      let networkFailed = false
      let networkMsg = ''
      const responses = await Promise.all(batches.map((batch) =>
        apiGet('/api/funds?codes=' + batch.join(',') + '&clientId=' + encodeURIComponent(this.clientId), true)
          .catch((err) => {
            networkFailed = true
            networkMsg = friendlyError(err)
            return { data: batch.map((code) => prevByCode.get(code) || { code, error: networkMsg }) }
          })
      ))

      this.funds = responses.flatMap((r) => (Array.isArray(r.data) ? r.data : []))
      if (!networkFailed) {
        this.saveFundsCache()
        this.recordDailyPnlSnapshot()
      }

      if (networkFailed) {
        const hasCache = prevByCode.size > 0
        this.setBanner('network', {
          type: 'err',
          msg: hasCache ? `${networkMsg}（当前保留上次缓存数据）` : networkMsg,
          retry: true,
        })
        this.statusText = hasCache ? '离线模式 · 当前展示本机上次缓存数据' : '数据加载失败，请检查网络或后端服务'
        this.statusIsError = true
        return
      }

      this.setBanner('network', null)
      if (responses.some((r) => r && r.degraded)) {
        this.setBanner('health', { type: 'warn', msg: '部分公开数据源响应异常，当前优先显示缓存或备用源数据' })
      } else {
        this.setBanner('health', null)
      }
      const failedCount = this.funds.filter((f) => f.error).length
      const live = this.funds.some((f) => f.realtime)
      const rtUnavailable = this.funds.some((f) => f.realtimeNote)
      if (failedCount > 0) {
        this.statusText = `${failedCount} 只基金数据异常，请检查代码或移除（下方已标出）`
        this.statusIsError = true
      } else if (rtUnavailable) {
        this.statusText = '盘中估值暂不可用，当前显示收盘净值 · 仅供参考'
      } else if (live) {
        const stamp = this.funds.find((f) => f.estimateTime)?.estimateTime || ''
        this.statusText = `盘中自算估值${stamp ? ' · ' + stamp : ''} · 仅供参考，以官方净值为准`
      } else {
        this.statusText = '收盘净值 · 仅供参考，以官方净值为准'
      }
    },

    async loadIndices() {
      try {
        const res = await apiGetPublic('/api/indices', true)
        if (Array.isArray(res?.data)) {
          this.indices = res.data
          try { localStorage.setItem(INDICES_CACHE_KEY, JSON.stringify(res.data)) } catch (e) {}
        }
        if (res && typeof res.degraded === 'boolean') {
          if (res.degraded) {
            this.setBanner('health', { type: 'warn', msg: '部分公开数据源响应异常，当前优先显示缓存或备用源数据' })
          } else {
            this.setBanner('health', null)
          }
        }
        this.indexError = ''
      } catch (e) {
        this.indexError = friendlyError(e)
      }
    },

    async checkHealth() {
      try {
        const res = await fetch((import.meta.env.DEV ? '' : location.origin) + '/api/health', { cache: 'no-store' })
        if (!res.ok) return
        const h = await res.json()
        if (h && h.degraded) {
          this.setBanner('health', { type: 'warn', msg: '部分公开数据源响应异常，当前优先显示缓存或备用源数据' })
        } else {
          this.setBanner('health', null)
        }
      } catch (e) {}
    },

    async refreshAll() {
      this.loading = true
      try {
        await Promise.all([this.loadFunds(), this.loadIndices()])
      } finally {
        this.loading = false
      }
    },

    restartAutoRefresh() {
      clearInterval(refreshTimer)
      const ms = this.member.isMember ? 60 * 1000 : 5 * 60 * 1000
      refreshTimer = setInterval(() => {
        if (!document.hidden) this.refreshAll()
      }, ms)
    },

    async addFund(rawCode, platform = '') {
      const code = String(rawCode || '').trim()
      if (!/^\d{6}$/.test(code)) {
        this.showToast('请输入 6 位基金代码，或从搜索结果中点选', { type: 'err' })
        return false
      }
      if (this.items.some((it) => it.code === code)) {
        this.showToast('该基金已在自选清单中')
        return true
      }
      if (this.items.length >= this.limit) {
        this.showToast(this.member.isMember ? '自选已达上限（100 只）' : '免费版最多 10 只自选，开通会员可扩容至 100 只', { type: 'err' })
        return false
      }
      try {
        const data = await apiGet('/api/funds?codes=' + code + '&clientId=' + encodeURIComponent(this.clientId))
        const f = Array.isArray(data) ? data[0] : null
        if (!f || f.error || !(Number(f.nav) > 0)) {
          this.showToast('无法添加：' + ((f && f.error) ? f.error : '该基金代码不存在或暂不支持'), { type: 'err' })
          return false
        }
        const validPlat = PLATFORM_MAP[platform] ? platform : ''
        this.items.push({ code, tag: '', shares: 0, cost: 0, platform: validPlat })
        this.funds = [...this.funds.filter((x) => x.code !== code), f]
        this.saveFundsCache()
        const filterHides =
          (this.platformFilter === 'ungrouped' && validPlat !== '') ||
          (this.platformFilter !== 'all' && this.platformFilter !== 'ungrouped' && this.platformFilter !== validPlat)
        if (filterHides || this.keyword.trim()) {
          this.platformFilter = 'all'
          this.keyword = ''
        }
        this.afterDataChange()
        this.showToast(`已添加 ${f.name || code}`)
        return true
      } catch (e) {
        this.showToast('添加失败：' + friendlyError(e), { type: 'err' })
        return false
      }
    },

    removeFund(code) {
      const idx = this.items.findIndex((it) => it.code === code)
      if (idx < 0) return
      const removed = { ...this.items[idx] }
      this.items.splice(idx, 1)
      this.selectedCodes = this.selectedCodes.filter((c) => c !== code)
      this.afterDataChange()
      this.showToast(`已移除 ${code}`, {
        duration: 5000,
        actionText: '撤销',
        onAction: () => {
          if (!this.items.some((x) => x.code === removed.code)) {
            this.items.splice(Math.min(idx, this.items.length), 0, removed)
            this.afterDataChange()
            this.showToast('已恢复 ' + removed.code)
          }
        },
      })
    },

    setTag(code, tag) {
      const it = this.items.find((x) => x.code === code)
      if (it) {
        it.tag = String(tag || '').slice(0, 20)
        it.updatedAt = Date.now()
        this.afterDataChange()
      }
    },

    saveHolding(code, shares, cost, platform) {
      const it = this.items.find((x) => x.code === code)
      if (!it) return
      it.shares = Number.isFinite(shares) && shares > 0 ? shares : 0
      it.cost = Number.isFinite(cost) && cost > 0 ? cost : 0
      it.platform = PLATFORM_MAP[platform] ? platform : ''
      it.updatedAt = Date.now()
      this.afterDataChange()
      this.showToast(
        this.member.isMember && this.syncCode && this.syncHoldings
          ? '持仓与平台已保存（将加密同步至多端）'
          : '持仓与平台已保存（仅存本机）'
      )
    },

    clearHolding(code) {
      const it = this.items.find((x) => x.code === code)
      if (!it) return
      it.shares = 0
      it.cost = 0
      this.afterDataChange()
      this.showToast('已清空该基金持仓金额')
    },

    moveItem(code, dir) {
      const it = this.items.find((x) => x.code === code)
      if (!it) return
      const group = this.items.filter((x) => (x.platform || '') === (it.platform || ''))
      const gi = group.findIndex((x) => x.code === code)
      const gj = gi + dir
      if (gi < 0 || gj < 0 || gj >= group.length) return
      const a = this.items.indexOf(group[gi])
      const b = this.items.indexOf(group[gj])
      ;[this.items[a], this.items[b]] = [this.items[b], this.items[a]]
      this.afterDataChange()
    },

    reorderByDrag(fromCode, toCode) {
      if (!fromCode || !toCode || fromCode === toCode) return
      const fromIdx = this.items.findIndex((x) => x.code === fromCode)
      const toIdx = this.items.findIndex((x) => x.code === toCode)
      if (fromIdx < 0 || toIdx < 0) return
      const [moved] = this.items.splice(fromIdx, 1)
      const target = this.items[toIdx < fromIdx ? toIdx : toIdx - 1]
      if (target) moved.platform = target.platform || ''
      const insertAt = this.items.findIndex((x) => x.code === toCode)
      this.items.splice(insertAt < 0 ? this.items.length : insertAt, 0, moved)
      this.afterDataChange()
    },

    batchMovePlatform(targetPlatform) {
      if (this.selectedCodes.length === 0) {
        this.showToast('请先勾选基金', { type: 'err' })
        return
      }
      const valid = PLATFORM_MAP[targetPlatform] ? targetPlatform : ''
      const set = new Set(this.selectedCodes)
      let count = 0
      for (const it of this.items) {
        if (set.has(it.code)) { it.platform = valid; count++ }
      }
      this.afterDataChange()
      this.showToast(`已将 ${count} 只基金移至「${PLATFORM_MAP[valid]?.name || '未分组'}」`)
    },

    batchDelete() {
      if (this.selectedCodes.length === 0) {
        this.showToast('请先勾选基金', { type: 'err' })
        return
      }
      const set = new Set(this.selectedCodes)
      const removed = this.items.filter((it) => set.has(it.code)).map((x) => ({ ...x }))
      this.items = this.items.filter((it) => !set.has(it.code))
      this.selectedCodes = []
      this.afterDataChange()
      this.showToast(`已移除 ${removed.length} 只基金`, {
        duration: 5000,
        actionText: '撤销',
        onAction: () => {
          for (const it of removed) {
            if (!this.items.some((x) => x.code === it.code)) this.items.push(it)
          }
          this.afterDataChange()
          this.showToast('已恢复移除的基金')
        },
      })
    },

    async exportCSV() {
      if (!this.member.isMember) {
        this.showToast('CSV 导出为会员权益', {
          type: 'err',
          duration: 4500,
          actionText: '去兑换 / 开通',
          onAction: () => { this.memberModalOpen = true },
        })
        return
      }
      const byCode = this.fundsByCode
      const lines = ['基金代码,基金名称,所属平台,标签,持有份额,成本价,持仓市值,估值/净值,估算涨跌(%),今日估算盈亏,累计持仓盈亏']
      for (const it of this.items) {
        const f = byCode.get(it.code) || {}
        const name = String(f.name || '').replace(/,/g, '，')
        const plat = PLATFORM_MAP[it.platform]?.name || '未分组'
        const tag = String(it.tag || '').replace(/,/g, '，')
        const m = this.calcHoldingMetrics(it)
        lines.push([
          it.code, name, plat, tag,
          it.shares || '', it.cost || '',
          m ? m.marketValue.toFixed(2) : '',
          f.estimate ?? f.nav ?? '',
          f.estimateRate ?? '',
          m ? m.dayProfit.toFixed(2) : '',
          m ? m.totalProfit.toFixed(2) : '',
        ].join(','))
      }
      const filename = `基掌柜持仓_${new Date().toISOString().slice(0, 10)}.csv`
      const csvContent = lines.join('\n')
      if (isNativeApp()) {
        const ok = await exportNativeTextFile(filename, csvContent)
        this.showToast(ok ? '已调起系统分享保存 CSV' : '导出失败，请重试', ok ? {} : { type: 'err' })
        return
      }
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      this.showToast('CSV 已导出')
    },

    importFromText(rawText) {
      const raw = String(rawText || '').trim()
      if (!raw) return { ok: false, msg: '请粘贴数据或先选择 CSV 文件' }
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      let added = 0
      let updated = 0
      let skippedFormat = 0
      let skippedLimit = 0

      for (const line of lines) {
        if (/基金代码|code/i.test(line)) continue
        const cols = line.split(/[,\t，]+/).map((s) => s.trim())
        const code = (cols[0] || '').replace(/\D/g, '')
        if (!/^\d{6}$/.test(code)) { skippedFormat++; continue }

        let shares = 0
        let cost = 0
        let platform = ''
        let tag = ''
        if (cols.length >= 6 && isNaN(parseFloat(cols[1]))) {
          platform = PLATFORM_NAME_TO_KEY[cols[2]] || ''
          tag = (cols[3] || '').slice(0, 20)
          shares = parseFloat(cols[4]) || 0
          cost = parseFloat(cols[5]) || 0
        } else {
          shares = parseFloat(cols[1]) || 0
          cost = parseFloat(cols[2]) || 0
          platform = PLATFORM_NAME_TO_KEY[cols[3]] || ''
          tag = (cols[4] || '').slice(0, 20)
        }

        const existing = this.items.find((x) => x.code === code)
        if (existing) {
          if (shares > 0) existing.shares = shares
          if (cost > 0) existing.cost = cost
          if (platform) existing.platform = platform
          if (tag) existing.tag = tag
          updated++
        } else {
          if (this.items.length >= this.limit) { skippedLimit++; continue }
          this.items.push(normalizeItem({ code, shares, cost, platform, tag }))
          added++
        }
      }

      if (added === 0 && updated === 0) {
        return {
          ok: false,
          msg: skippedLimit > 0
            ? `已达当前版本自选上限（${this.limit} 只），${this.member.isMember ? '请先清理部分自选' : '开通会员可扩容至 100 只'}`
            : '未识别到有效的 6 位基金代码，请检查格式',
        }
      }

      this.afterDataChange()
      this.loadFunds()
      const extra = []
      if (skippedLimit > 0) extra.push(`${skippedLimit} 只因达 ${this.limit} 只上限未导入`)
      if (skippedFormat > 0) extra.push(`跳过 ${skippedFormat} 行无效格式`)
      const msg = `✓ 导入完成：新增 ${added} 只，更新 ${updated} 只${extra.length ? '（' + extra.join('，') + '）' : ''}`
      this.showToast(`已导入 ${added + updated} 只基金`)
      return { ok: true, msg }
    },
  },
})
