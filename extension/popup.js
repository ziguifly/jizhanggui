const {
  DEFAULT_API, DEFAULT_WEB, DEFAULT_APP_KEY = '', FREE_LIMIT, MEMBER_LIMIT,
  PLATFORMS, PLATFORM_MAP, normalizeItem, loadNormalizedItems,
  ensureClientId, calcHoldingMetrics, apiGetPublic, apiGet, apiPost,
  encryptHoldings, decryptHoldings,
} = window.JZG

const $ = (id) => document.getElementById(id)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]))
const fmt = (n, d = 4) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? Number(n).toFixed(d) : '--')
const fmtMoney = (n) => (Number.isFinite(n) ? Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '--')
const pct = (n) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? (Number(n) >= 0 ? '+' : '') + Number(n).toFixed(2) + '%' : '--')
const cls = (n) => (Number(n) > 0 ? 'up' : Number(n) < 0 ? 'down' : '')

const SORT_MODES = [
  { key: 'manual', label: '默认' },
  { key: 'rate_desc', label: '涨幅↓' },
  { key: 'rate_asc', label: '涨幅↑' },
  { key: 'pnl_desc', label: '盈亏↓' },
  { key: 'val_desc', label: '市值↓' },
]
const PLATFORM_NAME_TO_KEY = {
  alipay: 'alipay', '支付宝': 'alipay', '蚂蚁': 'alipay',
  eastmoney: 'eastmoney', '天天基金': 'eastmoney', '天天': 'eastmoney',
  licaitong: 'licaitong', '理财通': 'licaitong', '微信': 'licaitong',
  bank: 'bank', '银行': 'bank',
  other: 'other', '其他': 'other',
}

const state = {
  apiBase: DEFAULT_API,
  webUrl: DEFAULT_WEB,
  appKey: DEFAULT_APP_KEY,
  theme: 'light',
  clientId: '',
  syncCode: '',
  syncHoldings: true,
  member: { isMember: false },
  items: [],
  funds: [],
  indices: [],
  platformFilter: 'all',
  sortIdx: 0,
  activeTab: 'watch',
  // 详情抽屉
  detailCode: '',
  detailPlatform: '',
  // 体检
  diagSelected: [],
  diagReport: null,
  diagTab: 'stocks',
}

let searchTimer = null
let lastSearchList = []
let toastTimer = null
let undoFn = null
let cloudPushTimer = null

const getLimit = () => (state.member.isMember ? MEMBER_LIMIT : FREE_LIMIT)
const fundsMap = () => new Map(state.funds.map((f) => [f.code, f]))

function applyTheme(t) {
  state.theme = t === 'dark' ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', state.theme)
  $('themeBtn').textContent = state.theme === 'dark' ? '☀' : '☾'
}

function showToast(msg, onUndo = null) {
  clearTimeout(toastTimer)
  undoFn = onUndo
  $('toastMsg').textContent = msg
  $('toastUndo').style.display = onUndo ? 'inline-block' : 'none'
  $('toast').classList.add('show')
  toastTimer = setTimeout(() => {
    $('toast').classList.remove('show')
    undoFn = null
  }, 5000)
}

function setStatus(text, mode = '') {
  $('statusText').textContent = text
  $('statusPill').className = 'status-pill' + (mode ? ' ' + mode : '')
}

function switchTab(tab) {
  state.activeTab = tab
  document.querySelectorAll('.nav-pill').forEach((el) => el.classList.toggle('active', el.dataset.tab === tab))
  $('paneWatch').classList.toggle('active', tab === 'watch')
  $('paneDiagnose').classList.toggle('active', tab === 'diagnose')
  $('paneMine').classList.toggle('active', tab === 'mine')
  if (tab === 'diagnose') renderDiagPicker()
  if (tab === 'mine') renderMemberCard()
}

// ===== 数据持久化 + 会员云同步（防抖，仅同步 code/tag/platform，绝不上传金额） =====
async function persistItems(triggerCloud = true) {
  await chrome.storage.local.set({ items: state.items })
  chrome.runtime.sendMessage({ type: 'refresh' })
  if (triggerCloud && state.member.isMember && state.syncCode) {
    clearTimeout(cloudPushTimer)
    cloudPushTimer = setTimeout(() => pushCloud(), 1500)
  }
}

async function pushCloud() {
  if (!state.member.isMember || !state.syncCode) return
  try {
    const clean = state.items.map((it) => ({ code: it.code, tag: it.tag, platform: it.platform }))
    let encryptedHoldings = ''
    if (state.syncHoldings) {
      const holdMap = {}
      for (const it of state.items) {
        if (it.shares > 0 || it.cost > 0) holdMap[it.code] = { shares: it.shares, cost: it.cost }
      }
      if (Object.keys(holdMap).length > 0) {
        encryptedHoldings = await encryptHoldings(holdMap, state.syncCode)
      }
    }
    await apiPost(state.apiBase, '/api/data', {
      code: state.syncCode,
      clientId: state.clientId,
      items: clean,
      encryptedHoldings,
    }, state.appKey)
    $('syncStatusText').textContent = `已同步 · ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`
  } catch (e) {}
}

async function pullCloud(showMsg = false) {
  if (!state.member.isMember || !state.syncCode) return
  try {
    const json = await apiGet(
      state.apiBase,
      `/api/data?code=${encodeURIComponent(state.syncCode)}&clientId=${encodeURIComponent(state.clientId)}`,
      state.appKey
    )
    const cloudItems = Array.isArray(json.items) ? json.items : []
    let cloudHold = null
    if (state.syncHoldings && json.encryptedHoldings) {
      cloudHold = await decryptHoldings(json.encryptedHoldings, state.syncCode)
    }
    if (cloudItems.length > 0) {
      const localMap = new Map(state.items.map((x) => [x.code, x]))
      const merged = []
      const seen = new Set()
      for (const ci of cloudItems) {
        const c = String(ci.code || '').trim()
        if (!/^\d{6}$/.test(c) || seen.has(c)) continue
        seen.add(c)
        const loc = localMap.get(c)
        const cld = cloudHold && cloudHold[c]
        let shares = loc?.shares || 0
        let cost = loc?.cost || 0
        if (state.syncHoldings && cld && (Number(cld.shares) > 0 || Number(cld.cost) > 0)) {
          shares = Number(cld.shares) > 0 ? Number(cld.shares) : 0
          cost = Number(cld.cost) > 0 ? Number(cld.cost) : 0
        }
        merged.push(normalizeItem({
          code: c,
          tag: ci.tag || loc?.tag || '',
          platform: ci.platform || loc?.platform || '',
          shares,
          cost,
        }))
      }
      for (const loc of state.items) {
        if (!seen.has(loc.code)) merged.push(loc)
      }
      state.items = merged.slice(0, getLimit())
      await chrome.storage.local.set({ items: state.items })
      renderAll()
      if (showMsg) showToast(`云同步完成，共 ${state.items.length} 只自选`)
    } else if (state.items.length > 0) {
      await pushCloud()
      if (showMsg) showToast('已将本地自选同步至云端')
    }
    $('syncStatusText').textContent = `云同步正常 · ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`
  } catch (e) {
    if (showMsg) showToast('云同步失败，请检查网络')
  }
}

// ===== 渲染：概览卡 + 指数 + 筛选 + 列表 =====
function renderOverview() {
  const map = fundsMap()
  let totalMv = 0
  let totalPnl = 0
  let totalDay = 0
  let holdCount = 0
  const rates = []

  for (const it of state.items) {
    const f = map.get(it.code)
    if (f && !f.error && Number.isFinite(Number(f.estimateRate))) {
      rates.push(Number(f.estimateRate))
    }
    const m = calcHoldingMetrics(it, f, state.member.isMember)
    if (m) {
      totalMv += m.marketValue
      totalPnl += m.totalProfit
      totalDay += m.dayProfit
      holdCount += 1
    }
  }

  $('ovCount').textContent = `${state.items.length} / ${getLimit()}`
  $('ovHoldCnt').textContent = `${holdCount} 只已记持仓`

  if (holdCount > 0) {
    $('ovMv').textContent = '¥' + fmtMoney(totalMv)
    $('ovDay').innerHTML = `今日估算 <span class="${cls(totalDay)}">${totalDay >= 0 ? '+' : ''}${totalDay.toFixed(2)}</span>`
    $('ovPnl').textContent = (totalPnl >= 0 ? '+' : '') + totalPnl.toFixed(2)
    $('ovPnl').className = 'ov-v ' + cls(totalPnl)
    const costSum = totalMv - totalPnl
    const totalRate = costSum > 0 ? (totalPnl / costSum) * 100 : 0
    $('ovRate').innerHTML = `收益率 <span class="${cls(totalRate)}">${pct(totalRate)}</span>`
  } else {
    $('ovMv').textContent = '--'
    $('ovDay').textContent = '点击基金记持仓'
    $('ovPnl').textContent = '--'
    $('ovPnl').className = 'ov-v'
    $('ovRate').textContent = '金额仅存本机'
  }

  if (rates.length > 0) {
    const avg = rates.reduce((a, b) => a + b, 0) / rates.length
    $('ovAvg').textContent = pct(avg)
    $('ovAvg').className = 'ov-v ' + cls(avg)
  } else {
    $('ovAvg').textContent = '--'
    $('ovAvg').className = 'ov-v'
  }

  const latest = state.funds.find((f) => f && !f.error && (f.estimateTime || f.navDate))
  $('ovTime').textContent = latest ? `更新 ${(latest.estimateTime || latest.navDate).slice(-5)}` : '--'
}

function renderIndices() {
  const box = $('indexStrip')
  if (!state.indices.length) { box.innerHTML = ''; return }
  box.innerHTML = state.indices.slice(0, 3).map((i) => `
    <div class="idx-card">
      <span class="idx-name">${esc(i.name.replace('指数', ''))}</span>
      <span class="idx-val">${fmt(i.current, 2)}</span>
      <span class="idx-rate ${cls(i.changeRate)}">${pct(i.changeRate)}</span>
    </div>
  `).join('')
}

function renderPlatformTabs() {
  const counts = { all: state.items.length, ungrouped: 0 }
  PLATFORMS.forEach((p) => { counts[p.key] = 0 })
  for (const it of state.items) {
    if (it.platform && counts[it.platform] !== undefined) counts[it.platform] += 1
    else counts.ungrouped += 1
  }
  const tabs = [{ key: 'all', name: '全部', clr: '', cnt: counts.all }]
  for (const p of PLATFORMS) {
    if (counts[p.key] > 0 || state.platformFilter === p.key) {
      tabs.push({ key: p.key, name: p.name, clr: p.clr, cnt: counts[p.key] })
    }
  }
  if (counts.ungrouped > 0 && counts.ungrouped < counts.all) {
    tabs.push({ key: 'ungrouped', name: '未分组', clr: '#94a3b8', cnt: counts.ungrouped })
  }
  $('platTabs').innerHTML = tabs.map((t) => `
    <button type="button" class="ptab ${state.platformFilter === t.key ? 'active' : ''}" data-pf="${t.key}">
      ${t.clr ? `<i class="ptab-dot" style="background:${t.clr}"></i>` : ''}
      <span>${t.name} ${t.cnt}</span>
    </button>
  `).join('')

  const s = SORT_MODES[state.sortIdx]
  $('sortBtn').textContent = s.label
  $('sortBtn').className = 'sort-btn' + (s.key !== 'manual' ? ' active' : '')
}

function getVisibleItems() {
  const map = fundsMap()
  let arr = state.items.filter((it) => {
    if (state.platformFilter === 'all') return true
    if (state.platformFilter === 'ungrouped') return !it.platform
    return it.platform === state.platformFilter
  })
  const sortKey = SORT_MODES[state.sortIdx].key
  if (sortKey !== 'manual') {
    arr = arr.slice().sort((a, b) => {
      const fa = map.get(a.code)
      const fb = map.get(b.code)
      if (sortKey === 'rate_desc') return (Number(fb?.estimateRate) || -999) - (Number(fa?.estimateRate) || -999)
      if (sortKey === 'rate_asc') return (Number(fa?.estimateRate) || 999) - (Number(fb?.estimateRate) || 999)
      const ma = calcHoldingMetrics(a, fa, state.member.isMember)
      const mb = calcHoldingMetrics(b, fb, state.member.isMember)
      if (sortKey === 'pnl_desc') return (mb?.totalProfit ?? -1e12) - (ma?.totalProfit ?? -1e12)
      if (sortKey === 'val_desc') return (mb?.marketValue ?? -1) - (ma?.marketValue ?? -1)
      return 0
    })
  }
  return arr
}

function renderList() {
  const box = $('list')
  if (state.items.length === 0) {
    box.innerHTML = '<div class="empty">还没有自选，在上方输入代码或名称添加</div>'
    state.detailCode = ''
    renderDetailPanel()
    return
  }
  const visible = getVisibleItems()
  if (visible.length === 0) {
    box.innerHTML = '<div class="empty">当前筛选下暂无基金</div>'
    return
  }
  // 默认自动选中第一只基金，让右侧常驻面板开箱就有内容
  if (!state.detailCode || !state.items.some((x) => x.code === state.detailCode)) {
    state.detailCode = visible[0].code
  }
  const map = fundsMap()
  box.innerHTML = visible.map((it) => {
    const f = map.get(it.code)
    const p = PLATFORM_MAP[it.platform]
    const m = calcHoldingMetrics(it, f, state.member.isMember)
    const name = f && !f.error ? f.name : it.code
    const rateTxt = f && !f.error ? pct(f.estimateRate) : '--'
    const rateCls = f && !f.error ? cls(f.estimateRate) : ''
    const navMain = f && !f.error ? fmt(f.estimate) : '--'
    const navDate = f && !f.error ? ((f.navDate || '').slice(5) || (f.realtime ? '实时' : '收盘')) : (f?.error ? '异常' : '加载中')
    const pnlTxt = m ? `${m.totalProfit >= 0 ? '+' : ''}${m.totalProfit.toFixed(1)}` : '--'
    const pnlCls = m ? cls(m.totalProfit) : ''
    const sel = state.detailCode === it.code ? ' selected' : ''
    return `
      <div class="row${sel}" data-code="${esc(it.code)}">
        <div class="row-l">
          <div class="row-title">
            ${p ? `<i class="ptab-dot" style="background:${p.clr};flex-shrink:0;" title="${p.name}"></i>` : ''}
            <span class="name">${esc(name)}</span>
            ${it.tag ? `<span class="tag-pill">${esc(it.tag)}</span>` : ''}
          </div>
          <div class="row-code">${esc(it.code)}</div>
        </div>
        <div class="col-nav">
          <b>${navMain}</b>
          <small>${navDate}</small>
        </div>
        <div class="rate ${rateCls}">${rateTxt}</div>
        <div class="col-pnl ${pnlCls}">${pnlTxt}</div>
      </div>
    `
  }).join('')
  renderDetailPanel()
}

function renderAll() {
  renderOverview()
  renderIndices()
  renderPlatformTabs()
  renderList()
  if (state.activeTab === 'diagnose') renderDiagPicker()
  if (state.activeTab === 'mine') renderMemberCard()
}

// ===== 拉取行情与会员态 =====
async function refreshAll() {
  setStatus('同步中…')
  // 并行刷新指数（公开接口免会话直走 EdgeOne 边缘缓存）与会员态
  let idxOk = false
  let memOk = false
  const idxP = apiGetPublic(state.apiBase, '/api/indices')
    .then((j) => {
      if (Array.isArray(j.data)) {
        idxOk = true
        state.indices = j.data
        chrome.storage.local.set({ indicesCache: { at: Date.now(), data: j.data } })
        renderIndices()
      }
    }).catch(() => {})

  const memP = apiGet(state.apiBase, `/api/member?clientId=${encodeURIComponent(state.clientId)}`, state.appKey)
    .then((j) => {
      if (j.data) {
        memOk = true
        state.member = j.data
        chrome.storage.local.set({ memberCache: j.data })
      }
    }).catch(() => {})

  if (state.items.length === 0) {
    await Promise.all([idxP, memP])
    if (idxOk || memOk) setStatus('就绪')
    else setStatus('连接失败', 'err')
    renderAll()
    return
  }

  try {
    // 按 20 只/批分批查询，完全兼容会员 100 只
    const allCodes = state.items.map((x) => x.code)
    const chunks = []
    for (let i = 0; i < allCodes.length; i += 20) chunks.push(allCodes.slice(i, i + 20))
    const results = []
    let trading = false
    for (const ch of chunks) {
      const json = await apiGet(
        state.apiBase,
        `/api/funds?codes=${ch.join(',')}&clientId=${encodeURIComponent(state.clientId)}`,
        state.appKey
      )
      if (Array.isArray(json.data)) results.push(...json.data)
      if (json.trading) trading = true
    }
    state.funds = results
    chrome.storage.local.set({ fundsCache: { at: Date.now(), data: results, trading } })
    chrome.runtime.sendMessage({ type: 'updateBadge', data: results })
    await Promise.all([idxP, memP])
    const live = results.some((f) => f && f.realtime)
    setStatus(live ? '盘中估算' : '收盘净值', live ? 'live' : '')
    renderAll()
  } catch (e) {
    await Promise.all([idxP, memP])
    setStatus(state.funds.length ? '离线缓存' : '连接失败', 'err')
    renderAll()
  }
}

// ===== 右侧常驻详情与持仓编辑面板 =====
function openDetail(code) {
  state.detailCode = code
  renderList()
}

function renderDetailPanel() {
  const it = state.items.find((x) => x.code === state.detailCode)
  if (!it) {
    $('detailEmpty').style.display = 'flex'
    $('detailPane').style.display = 'none'
    return
  }
  $('detailEmpty').style.display = 'none'
  $('detailPane').style.display = 'flex'

  const f = fundsMap().get(it.code) || {}
  const m = calcHoldingMetrics(it, f, state.member.isMember)
  state.detailPlatform = it.platform || ''

  $('dtName').textContent = f.name || it.code
  $('dtMeta').textContent = `${it.code}${f.type ? ' · ' + f.type : ''}`
  $('dtRate').textContent = f.error ? '--' : pct(f.estimateRate)
  $('dtRate').className = f.error ? '' : cls(f.estimateRate)
  $('dtEst').textContent = f.error ? '' : fmt(f.estimate)
  $('dtNav').textContent = f.nav ? `${fmt(f.nav)} (${(f.navDate || '').slice(5)})` : '--'
  $('dtPerf').innerHTML = `<span class="${cls(f.monthChange)}">${pct(f.monthChange)}</span> / <span class="${cls(f.yearChange)}">${pct(f.yearChange)}</span>`
  $('dtMgr').textContent = f.manager || '--'
  $('dtHoldVal').innerHTML = m
    ? `¥${fmtMoney(m.marketValue)} <small class="${cls(m.totalProfit)}">(${m.totalProfit >= 0 ? '+' : ''}${m.totalProfit.toFixed(1)})</small>`
    : '未记持仓'

  // 避免用户正在输入时覆盖光标焦点
  if (document.activeElement !== $('edShares')) $('edShares').value = it.shares > 0 ? String(it.shares) : ''
  if (document.activeElement !== $('edCost')) $('edCost').value = it.cost > 0 ? String(it.cost) : ''
  if (document.activeElement !== $('edTag')) $('edTag').value = it.tag || ''
  renderDetailPlatforms()
}

function renderDetailPlatforms() {
  const opts = [{ key: '', name: '未分组' }, ...PLATFORMS]
  $('edPlatforms').innerHTML = opts.map((p) => `
    <button type="button" class="pp-btn ${state.detailPlatform === p.key ? 'active' : ''}" data-pp="${p.key}">${p.name}</button>
  `).join('')
}

function closeDetail() {
  // 横版右栏常驻，无需关闭弹窗
}

// ===== Tab 2: 穿透体检 =====
function renderDiagPicker() {
  const validCodes = new Set(state.items.map((x) => x.code))
  state.diagSelected = state.diagSelected.filter((c) => validCodes.has(c))
  if (state.diagSelected.length === 0 && state.items.length > 0) {
    const held = state.items.filter((x) => x.shares > 0)
    state.diagSelected = (held.length ? held : state.items).slice(0, 20).map((x) => x.code)
  }
  const map = fundsMap()
  $('diagChips').innerHTML = state.items.length === 0
    ? '<span style="font-size:11px;color:var(--ink-3);">请先在自选页添加基金</span>'
    : state.items.map((it) => {
        const on = state.diagSelected.includes(it.code)
        const nm = map.get(it.code)?.name || it.code
        return `<button type="button" class="d-chip ${on ? 'on' : ''}" data-dc="${esc(it.code)}">${on ? '✓ ' : '+ '}${esc(nm)}</button>`
      }).join('')
  $('diagRunBtn').textContent = `开始体检 (${state.diagSelected.length})`
}

async function runDiagnose() {
  if (state.diagSelected.length === 0) { showToast('请至少勾选 1 只基金'); return }
  $('diagResult').innerHTML = '<div class="empty">正在穿透分析前十大重仓股…</div>'
  const map = fundsMap()
  const picked = state.items.filter((x) => state.diagSelected.includes(x.code)).slice(0, 20)
  const codes = picked.map((x) => x.code)
  const names = {}
  const mvMap = {}
  let mvSum = 0
  for (const it of picked) {
    const f = map.get(it.code)
    if (f?.name) names[it.code] = f.name
    const m = calcHoldingMetrics(it, f, state.member.isMember)
    if (m && m.marketValue > 0) { mvMap[it.code] = m.marketValue; mvSum += m.marketValue }
  }
  const weights = {}
  if (mvSum > 0) {
    for (const c of codes) if (mvMap[c] > 0) weights[c] = Number(((mvMap[c] / mvSum) * 100).toFixed(4))
  }
  try {
    const res = await apiPost(state.apiBase, '/api/diagnose', {
      codes, weights, names, clientId: state.clientId,
    }, state.appKey)
    if (res.code !== 0 || !res.data) {
      $('diagResult').innerHTML = `<div class="empty">${esc(res.msg || '体检暂时不可用')}</div>`
      return
    }
    state.diagReport = res.data
    renderDiagReport()
  } catch (e) {
    $('diagResult').innerHTML = '<div class="empty">体检请求失败，请检查网络连接</div>'
  }
}

function renderDiagReport() {
  const r = state.diagReport
  if (!r) return
  const s = r.summary
  const isStocks = state.diagTab === 'stocks'
  const maxW = isStocks
    ? Math.max(...(r.stocks || []).map((x) => x.totalWeight), 1)
    : Math.max(...(r.sectors || []).map((x) => x.weight), 1)

  const rowsHtml = isStocks
    ? (r.stocks || []).map((st) => `
        <div class="d-row">
          <div class="d-row-top">
            <span><strong>${esc(st.name)}</strong> <small style="color:var(--ink-3);">${esc(st.sector)}${st.fundCount >= 2 ? ` · ${st.fundCount}只重仓` : ''}</small></span>
            <strong>${st.totalWeight.toFixed(2)}%</strong>
          </div>
          <div class="d-track"><div class="d-fill" style="width:${Math.min(100, (st.totalWeight / maxW) * 100)}%"></div></div>
          <div class="d-sub">${st.funds.map((f) => `${esc(f.name)}(${f.weightInFund}%)`).join('、')}</div>
        </div>
      `).join('')
    : (r.sectors || []).map((sec) => `
        <div class="d-row">
          <div class="d-row-top">
            <span><strong>${esc(sec.name)}</strong> <small style="color:var(--ink-3);">(${sec.stockCount}只)</small></span>
            <strong>${sec.weight.toFixed(2)}%</strong>
          </div>
          <div class="d-track"><div class="d-fill" style="width:${Math.min(100, (sec.weight / maxW) * 100)}%"></div></div>
        </div>
      `).join('')

  const lockHtml = !r.isMember && (r.totalStocksCount > 1 || r.totalSectorsCount > 1)
    ? `<div class="d-lock">免费版展示前 1 项。可在「我的」页兑换激活码，解锁全部 ${r.totalStocksCount} 只重仓股与 ${r.totalSectorsCount} 个板块。</div>`
    : ''

  $('diagResult').innerHTML = `
    <div class="diag-stats">
      <div class="d-stat"><span>覆盖基金</span><strong>${s.coveredCount} / ${s.fundCount} 只</strong></div>
      <div class="d-stat"><span>重复重仓股</span><strong class="${s.overlapStockCount > 0 ? 'up' : ''}">${s.overlapStockCount} 只</strong></div>
      <div class="d-stat"><span>前 5 大穿透</span><strong>${s.top5Weight.toFixed(2)}%</strong></div>
      <div class="d-stat"><span>最大板块</span><strong>${esc(s.maxSector)} ${s.maxSectorWeight.toFixed(1)}%</strong></div>
    </div>
    <div class="d-tabs">
      <button type="button" class="d-tab ${isStocks ? 'active' : ''}" data-dtab="stocks">重仓查重 (${r.totalStocksCount})</button>
      <button type="button" class="d-tab ${!isStocks ? 'active' : ''}" data-dtab="sectors">板块分布 (${r.totalSectorsCount})</button>
    </div>
    ${rowsHtml || '<div class="empty">暂无股票重仓明细</div>'}
    ${lockHtml}
  `
}

// ===== Tab 3: 我的 / 会员 / 导入导出 =====
function renderMemberCard() {
  const m = state.member
  if (m.isMember) {
    $('memberBadge').textContent = '专业会员'
    $('memberBadge').className = 'm-badge pro'
    const exp = m.expiresAt ? new Date(m.expiresAt).toLocaleDateString('zh-CN') : '--'
    $('memberTitle').textContent = `有效期至 ${exp}`
    $('memberSub').textContent = '100 只自选 · 完整穿透体检 · 跨设备云同步已就绪'
    $('syncRow').style.display = state.syncCode ? 'flex' : 'none'
  } else {
    $('memberBadge').textContent = m.expired ? '会员已过期' : '免费版'
    $('memberBadge').className = 'm-badge'
    $('memberTitle').textContent = '免注册使用 · 持仓仅存本机'
    $('memberSub').textContent = '免费版 10 只自选 · 兑换激活码可扩容至 100 只并同步网页/手机'
    $('syncRow').style.display = 'none'
  }
}

async function handleRedeem() {
  const code = $('redeemInput').value.trim().toUpperCase()
  if (!code) { showToast('请输入激活码'); return }
  $('redeemBtn').disabled = true
  try {
    const res = await apiPost(state.apiBase, '/api/redeem', { code, clientId: state.clientId }, state.appKey)
    if (res.code !== 0) {
      showToast(res.msg || '兑换失败')
      return
    }
    state.syncCode = code
    state.member = { isMember: true, expiresAt: res.expiresAt }
    await chrome.storage.local.set({ syncCode: code, memberCache: state.member })
    $('redeemInput').value = ''
    renderMemberCard()
    showToast('会员兑换成功！正在同步云端自选…')
    await pullCloud(false)
    refreshAll()
  } catch (e) {
    showToast('兑换失败，请检查网络连接')
  } finally {
    $('redeemBtn').disabled = false
  }
}

async function handleImport() {
  const raw = $('importText').value.trim()
  if (!raw) { showToast('请先粘贴要导入的内容'); return }
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  let added = 0
  let updated = 0
  for (const line of lines) {
    const parts = line.split(/[,\t，]+/).map((s) => s.trim())
    const code = parts[0]
    if (!/^\d{6}$/.test(code)) continue
    const shares = parseFloat(parts[1]) || 0
    const cost = parseFloat(parts[2]) || 0
    const platform = PLATFORM_NAME_TO_KEY[parts[3]] || ''
    const tag = (parts[4] || '').slice(0, 20)
    const exist = state.items.find((x) => x.code === code)
    if (exist) {
      if (shares > 0) exist.shares = shares
      if (cost > 0) exist.cost = cost
      if (platform) exist.platform = platform
      if (tag) exist.tag = tag
      updated += 1
    } else if (state.items.length < getLimit()) {
      state.items.push(normalizeItem({ code, shares, cost, platform, tag }))
      added += 1
    }
  }
  if (added === 0 && updated === 0) { showToast('未识别到有效 6 位基金代码'); return }
  $('importText').value = ''
  await persistItems(true)
  showToast(`导入完成：新增 ${added} 只，更新 ${updated} 只`)
  refreshAll()
}

function handleExportCSV() {
  if (!state.member.isMember) {
    showToast('CSV 导出为会员功能，可在上方兑换激活码')
    return
  }
  const map = fundsMap()
  const rows = [['代码', '名称', '平台', '标签', '份额', '成本价', '最新估值/净值', '估算涨跌%', '本地市值', '累计盈亏']]
  for (const it of state.items) {
    const f = map.get(it.code) || {}
    const m = calcHoldingMetrics(it, f, true)
    rows.push([
      it.code,
      f.name || '',
      PLATFORM_MAP[it.platform]?.name || '未分组',
      it.tag || '',
      it.shares || '',
      it.cost || '',
      f.estimate || f.nav || '',
      Number.isFinite(Number(f.estimateRate)) ? Number(f.estimateRate).toFixed(2) : '',
      m ? m.marketValue.toFixed(2) : '',
      m ? m.totalProfit.toFixed(2) : '',
    ])
  }
  const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `基掌柜持仓_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  showToast('CSV 已导出')
}

// ===== 搜索与添加基金 =====
async function addCode(raw) {
  let code = String(raw || $('codeInput').value).trim()
  if (!/^\d{6}$/.test(code) && lastSearchList.length > 0 && !raw) code = lastSearchList[0].code
  if (!/^\d{6}$/.test(code)) { showToast('请输入 6 位代码或从搜索列表点选'); return }
  if (state.items.some((x) => x.code === code)) { showToast('该基金已在自选列表中'); return }
  if (state.items.length >= getLimit()) {
    showToast(state.member.isMember ? '已达 100 只上限' : `免费版最多 ${FREE_LIMIT} 只，兑换会员可扩容至 100 只`)
    return
  }
  const initPlat = (state.platformFilter !== 'all' && state.platformFilter !== 'ungrouped') ? state.platformFilter : ''
  state.items.push(normalizeItem({ code, platform: initPlat }))
  $('codeInput').value = ''
  lastSearchList = []
  $('searchDrop').className = 'search-drop'
  $('searchDrop').innerHTML = ''
  await persistItems(true)
  renderAll()
  refreshAll()
}

function handleSearch(val) {
  const q = String(val || '').trim()
  const box = $('searchDrop')
  if (!q || q.length < 2) { lastSearchList = []; box.className = 'search-drop'; box.innerHTML = ''; return }
  clearTimeout(searchTimer)
  searchTimer = setTimeout(async () => {
    try {
      const json = await apiGet(state.apiBase, `/api/search?q=${encodeURIComponent(q)}`, state.appKey)
      const list = Array.isArray(json.data) ? json.data : []
      lastSearchList = list
      if (list.length === 0) { box.className = 'search-drop'; return }
      box.className = 'search-drop show'
      box.innerHTML = list.slice(0, 6).map((x) => `
        <button type="button" class="s-item" data-pick="${esc(x.code)}">
          <strong>${esc(x.name)}</strong>
          <span>${esc(x.code)}</span>
        </button>
      `).join('')
    } catch (e) {}
  }, 240)
}

// ===== 事件绑定 =====
document.querySelectorAll('.nav-pill').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab))
})
$('refreshBtn').addEventListener('click', refreshAll)
$('themeBtn').addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark')
  chrome.storage.local.set({ theme: state.theme })
})
$('addBtn').addEventListener('click', () => addCode())
$('codeInput').addEventListener('input', (e) => handleSearch(e.target.value))
$('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') addCode() })
$('searchDrop').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick]')
  if (btn) addCode(btn.dataset.pick)
})
$('platTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pf]')
  if (!btn) return
  state.platformFilter = btn.dataset.pf
  renderPlatformTabs()
  renderList()
})
$('sortBtn').addEventListener('click', () => {
  state.sortIdx = (state.sortIdx + 1) % SORT_MODES.length
  renderPlatformTabs()
  renderList()
})
$('list').addEventListener('click', (e) => {
  const row = e.target.closest('[data-code]')
  if (row) openDetail(row.dataset.code)
})

// 右侧常驻详情面板事件
$('edPlatforms').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pp]')
  if (!btn) return
  state.detailPlatform = btn.dataset.pp
  renderDetailPlatforms()
})
$('dtSaveBtn').addEventListener('click', async () => {
  const it = state.items.find((x) => x.code === state.detailCode)
  if (!it) return
  const shares = Math.max(0, parseFloat($('edShares').value) || 0)
  const cost = Math.max(0, parseFloat($('edCost').value) || 0)
  const tag = $('edTag').value.trim().slice(0, 20)
  const cloudChanged = it.platform !== state.detailPlatform || it.tag !== tag || (state.syncHoldings && (it.shares !== shares || it.cost !== cost))
  it.shares = shares
  it.cost = cost
  it.platform = state.detailPlatform
  it.tag = tag
  await persistItems(cloudChanged)
  closeDetail()
  renderAll()
  showToast(state.member.isMember && state.syncCode && state.syncHoldings ? '已保存（将加密同步至多端）' : '已保存（仅存本机）')
})
$('dtClearHoldBtn').addEventListener('click', async () => {
  const it = state.items.find((x) => x.code === state.detailCode)
  if (!it) return
  it.shares = 0
  it.cost = 0
  await persistItems(state.syncHoldings)
  closeDetail()
  renderAll()
  showToast('已清空该基金持仓')
})
$('dtDiagBtn').addEventListener('click', () => {
  const code = state.detailCode
  closeDetail()
  state.diagSelected = [code]
  switchTab('diagnose')
  runDiagnose()
})
$('dtUpBtn').addEventListener('click', async () => {
  const idx = state.items.findIndex((x) => x.code === state.detailCode)
  if (idx > 0) {
    const [m] = state.items.splice(idx, 1)
    state.items.splice(idx - 1, 0, m)
    await persistItems(true)
    renderAll()
    showToast('已上移')
  }
})
$('dtDownBtn').addEventListener('click', async () => {
  const idx = state.items.findIndex((x) => x.code === state.detailCode)
  if (idx >= 0 && idx < state.items.length - 1) {
    const [m] = state.items.splice(idx, 1)
    state.items.splice(idx + 1, 0, m)
    await persistItems(true)
    renderAll()
    showToast('已下移')
  }
})
$('dtDelBtn').addEventListener('click', async () => {
  const idx = state.items.findIndex((x) => x.code === state.detailCode)
  if (idx < 0) return
  const [removed] = state.items.splice(idx, 1)
  closeDetail()
  await persistItems(true)
  renderAll()
  showToast(`已移除 ${removed.code}`, async () => {
    if (!state.items.some((x) => x.code === removed.code) && state.items.length < getLimit()) {
      state.items.splice(idx, 0, removed)
      await persistItems(true)
      renderAll()
    }
  })
})

// 体检事件
$('diagChips').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dc]')
  if (!btn) return
  const c = btn.dataset.dc
  if (state.diagSelected.includes(c)) state.diagSelected = state.diagSelected.filter((x) => x !== c)
  else if (state.diagSelected.length < 20) state.diagSelected.push(c)
  renderDiagPicker()
})
$('diagAllBtn').addEventListener('click', () => {
  state.diagSelected = state.items.slice(0, 20).map((x) => x.code)
  renderDiagPicker()
})
$('diagHoldBtn').addEventListener('click', () => {
  const held = state.items.filter((x) => x.shares > 0).slice(0, 20).map((x) => x.code)
  if (!held.length) { showToast('当前还没有记录持仓的基金'); return }
  state.diagSelected = held
  renderDiagPicker()
})
$('diagClearBtn').addEventListener('click', () => { state.diagSelected = []; renderDiagPicker() })
$('diagRunBtn').addEventListener('click', runDiagnose)
$('diagResult').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dtab]')
  if (!btn) return
  state.diagTab = btn.dataset.dtab
  renderDiagReport()
})

// 我的页事件
$('redeemBtn').addEventListener('click', handleRedeem)
$('syncNowBtn').addEventListener('click', async () => {
  await pushCloud()
  await pullCloud(true)
})
$('syncHoldCheck').addEventListener('change', async (e) => {
  state.syncHoldings = Boolean(e.target.checked)
  await chrome.storage.local.set({ syncHoldings: state.syncHoldings })
  await pushCloud()
  showToast(state.syncHoldings ? '已开启持仓加密同步' : '已关闭持仓同步并清除云端密文')
})
$('importBtn').addEventListener('click', handleImport)
$('exportBtn').addEventListener('click', handleExportCSV)
$('toastUndo').addEventListener('click', () => {
  if (typeof undoFn === 'function') undoFn()
  $('toast').classList.remove('show')
  undoFn = null
})

// ===== 启动：0ms 渲染本地缓存，再静默刷新 =====
async function init() {
  state.clientId = await ensureClientId()
  state.items = await loadNormalizedItems()
  const got = await chrome.storage.local.get([
    'apiBase', 'webUrl', 'appKey', 'theme', 'syncCode', 'syncHoldings', 'memberCache', 'fundsCache', 'indicesCache',
  ])
  state.apiBase = got.apiBase || DEFAULT_API
  let webUrl = got.webUrl || DEFAULT_WEB
  if (/\/(app\.html|#\/app)$/i.test(webUrl)) {
    webUrl = webUrl.replace(/\/(app\.html|#\/app)$/i, '/app')
    chrome.storage.local.set({ webUrl })
  }
  state.webUrl = webUrl
  state.appKey = got.appKey || DEFAULT_APP_KEY
  state.syncCode = got.syncCode || ''
  state.syncHoldings = got.syncHoldings !== false
  $('syncHoldCheck').checked = state.syncHoldings
  state.member = got.memberCache || { isMember: false }
  state.funds = Array.isArray(got.fundsCache?.data) ? got.fundsCache.data : []
  state.indices = Array.isArray(got.indicesCache?.data) ? got.indicesCache.data : []

  applyTheme(got.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  $('openWeb').href = state.webUrl
  if ($('openWebCardBtn')) $('openWebCardBtn').href = state.webUrl

  renderAll()
  await refreshAll()
  if (state.member.isMember && state.syncCode) pullCloud(false)
}

init()
