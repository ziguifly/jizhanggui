<template>
  <main class="app-main">
    <div class="container">
      <section class="diagnose-view">
        <!-- 移动端原生大标题栏（桌面端隐藏） -->
        <header class="m-page-header">
          <h1>穿透体检</h1>
          <span class="m-header-pill">仅传代码与占比 · 绝不传金额</span>
        </header>

        <div class="diag-view-head">
          <div class="diag-view-left">
            <button class="btn-ghost btn-sm" type="button" @click="goBack">← 返回自选</button>
            <div>
              <h1>组合穿透体检</h1>
              <p class="app-sub">汇总季报前十大重仓股，透视跨基金重复持仓与真实板块暴露</p>
            </div>
          </div>
          <span class="diag-privacy-pill">隐私保护 · 仅传代码与本地占比，绝不上传金额</span>
        </div>

        <!-- 选基器 -->
        <div class="diag-picker">
          <div class="diag-picker-hd" @click="pickerCollapsed = !pickerCollapsed">
            <span>
              参与体检基金：<strong>已选 {{ selected.length }} / {{ Math.min(store.items.length, 20) }} 只</strong>
              <template v-if="store.items.length > 20">（单次最多 20 只）</template>
            </span>
            <span class="diag-picker-toggle">{{ pickerCollapsed ? '修改选基 ⌄' : '收起选基 ⌃' }}</span>
          </div>
          <template v-if="!pickerCollapsed">
            <div class="diag-chips">
              <button
                v-for="it in store.items"
                :key="it.code"
                type="button"
                class="diag-chip"
                :class="{ active: selected.includes(it.code) }"
                :disabled="!selected.includes(it.code) && selected.length >= 20"
                @click="togglePick(it.code)"
              >
                <span class="diag-chip-check">{{ selected.includes(it.code) ? '✓' : '+' }}</span>
                <span class="diag-chip-name">{{ store.fundsByCode.get(it.code)?.name || it.code }}</span>
                <span v-if="it.shares > 0" class="diag-chip-hold">持</span>
              </button>
            </div>
            <div class="diag-picker-foot">
              <div class="diag-quick-btns">
                <button type="button" class="btn-ghost btn-sm" @click="selectAll">
                  全选{{ store.items.length > 20 ? '(前20)' : '' }}
                </button>
                <button v-if="store.holdCount > 0" type="button" class="btn-ghost btn-sm" @click="selectHeld">仅选持仓</button>
                <button type="button" class="btn-ghost btn-sm" @click="selected = []">清空</button>
              </div>
              <button type="button" class="btn-primary btn-sm" :disabled="selected.length === 0 || loading" @click="runDiagnose">
                {{ loading ? '分析中…' : `开始体检（${selected.length} 只）` }}
              </button>
            </div>
          </template>
        </div>

        <!-- 结果区 -->
        <div v-if="loading" class="diag-result-card">
          <div class="diagnose-loading">正在穿透分析前十大重仓股与板块暴露…</div>
        </div>
        <div v-else-if="errorMsg" class="diag-result-card">
          <div class="diagnose-loading">{{ errorMsg }}</div>
        </div>
        <div v-else-if="report" class="diag-result-card">
          <div class="diag-summary">
            <div class="diag-stat">
              <span>覆盖基金</span>
              <strong>{{ report.summary.coveredCount }} / {{ report.summary.fundCount }} 只</strong>
            </div>
            <div class="diag-stat">
              <span>重复重仓股</span>
              <strong :class="{ up: report.summary.overlapStockCount > 0 }">{{ report.summary.overlapStockCount }} 只</strong>
            </div>
            <div class="diag-stat">
              <span>前 5 大穿透</span>
              <strong>{{ report.summary.top5Weight.toFixed(2) }}%</strong>
            </div>
            <div class="diag-stat">
              <span>最大板块</span>
              <strong>{{ report.summary.maxSector }} {{ report.summary.maxSectorWeight.toFixed(1) }}%</strong>
            </div>
          </div>

          <div v-if="report.insights?.length" class="diag-insights">
            <strong>客观集中度摘要（{{ report.summary.weightMode === 'portfolio' ? '按本地持仓市值加权' : '按等权测算' }}）</strong>
            <ul>
              <li v-for="(t, i) in report.insights" :key="i">{{ t }}</li>
            </ul>
          </div>

          <div class="diag-tabs" role="tablist">
            <button type="button" class="diag-tab" :class="{ active: activeTab === 'stocks' }" @click="activeTab = 'stocks'">
              重仓查重 ({{ report.totalStocksCount }})
            </button>
            <button type="button" class="diag-tab" :class="{ active: activeTab === 'sectors' }" @click="activeTab = 'sectors'">
              板块分布 ({{ report.totalSectorsCount }})
            </button>
            <button type="button" class="diag-tab" :class="{ active: activeTab === 'funds' }" @click="activeTab = 'funds'">
              基金明细 ({{ report.summary.fundCount }})
            </button>
          </div>

          <!-- Tab 1: 重仓查重 -->
          <div v-if="activeTab === 'stocks'" class="diag-section">
            <h3>
              底层重仓股穿透明细
              <small>共 {{ report.totalStocksCount }} 只（合计穿透 {{ report.summary.totalPenetratedWeight.toFixed(1) }}%）</small>
            </h3>
            <div v-for="st in report.stocks" :key="st.code" class="diag-bar-row">
              <div class="diag-bar-top">
                <div>
                  <span class="diag-bar-name">{{ st.name }}</span>
                  <span class="diag-sector-tag">{{ st.sector }}</span>
                  <span v-if="st.fundCount >= 2" class="diag-badge">{{ st.fundCount }} 只重仓</span>
                </div>
                <strong>{{ st.totalWeight.toFixed(2) }}%</strong>
              </div>
              <div class="diag-bar-track">
                <div class="diag-bar-fill" :style="{ width: Math.min(100, (st.totalWeight / maxStockW) * 100) + '%' }"></div>
              </div>
              <div class="diag-bar-sub">
                来源：{{ st.funds.map((f) => `${f.name}（${f.weightInFund}%）`).join('、') }}
              </div>
            </div>
          </div>

          <!-- Tab 2: 板块分布 -->
          <div v-else-if="activeTab === 'sectors'" class="diag-section">
            <h3>真实板块暴露分布 <small>基于前十大重仓股聚合</small></h3>
            <div v-for="sec in report.sectors" :key="sec.name" class="diag-bar-row">
              <div class="diag-bar-top">
                <span class="diag-bar-name">{{ sec.name }} <small style="color:var(--ink-3);">({{ sec.stockCount }} 只)</small></span>
                <strong>{{ sec.weight.toFixed(2) }}%</strong>
              </div>
              <div class="diag-bar-track">
                <div class="diag-bar-fill sector" :style="{ width: Math.min(100, (sec.weight / maxSectorW) * 100) + '%' }"></div>
              </div>
            </div>
          </div>

          <!-- Tab 3: 基金明细 -->
          <div v-else class="diag-section">
            <h3>参与基金覆盖明细 <small>{{ report.summary.coveredCount }} / {{ report.summary.fundCount }} 只含股票重仓</small></h3>
            <div v-for="fd in report.fundDetails" :key="fd.code" class="diag-fund-item">
              <div class="diag-fund-top">
                <strong>{{ fd.name }}</strong>
                <span>{{ fd.covered ? `占比 ${fd.fundWeight}% · 前十大合计 ${fd.top10Sum}%` : '无股票重仓明细' }}</span>
              </div>
              <div v-if="fd.covered && fd.topStocks?.length" class="diag-bar-sub">
                {{ fd.period || '季报' }}重仓：{{ fd.topStocks.map((x) => `${x.name}(${x.weight}%)`).join('、') }}
              </div>
            </div>
          </div>

          <div v-if="!report.isMember && (report.totalStocksCount > 1 || report.totalSectorsCount > 1)" class="diag-lock">
            免费版展示前 1 项重仓穿透与板块暴露。开通会员解锁全部 {{ report.totalStocksCount }} 只底层重仓股与 {{ report.totalSectorsCount }} 个板块完整分布 →
            <RouterLink to="/pricing">了解会员</RouterLink> 或
            <button type="button" class="btn-ghost btn-sm" style="margin-left:4px;padding:2px 9px;" @click="store.memberModalOpen = true">
              立即兑换激活码
            </button>
          </div>

          <p class="diag-disclaimer">{{ report.disclaimer }}</p>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useFundStore } from '../stores/fund'
import { apiPost, friendlyError } from '../utils/api'
import { siteNavSteps } from '../router'

const router = useRouter()
const store = useFundStore()

const selected = ref([])
const pickerCollapsed = ref(window.innerWidth <= 720)
const activeTab = ref('stocks')
const loading = ref(false)
const errorMsg = ref('')
const report = ref(null)

const maxStockW = computed(() => Math.max(...(report.value?.stocks || []).map((x) => x.totalWeight), 1))
const maxSectorW = computed(() => Math.max(...(report.value?.sectors || []).map((x) => x.weight), 1))

function goBack() {
  if (siteNavSteps > 0) router.back()
  else router.push('/app')
}

function togglePick(code) {
  if (selected.value.includes(code)) {
    selected.value = selected.value.filter((c) => c !== code)
  } else if (selected.value.length < 20) {
    selected.value = [...selected.value, code]
  }
}

function selectAll() {
  selected.value = store.items.slice(0, 20).map((it) => it.code)
}

function selectHeld() {
  selected.value = store.items.filter((it) => it.shares > 0).slice(0, 20).map((it) => it.code)
}

async function runDiagnose() {
  if (selected.value.length === 0) {
    errorMsg.value = '请在上方至少勾选 1 只基金后点击「开始体检」'
    report.value = null
    return
  }
  if (window.innerWidth <= 720) pickerCollapsed.value = true
  loading.value = true
  errorMsg.value = ''

  const picked = store.items.filter((it) => selected.value.includes(it.code)).slice(0, 20)
  const codes = picked.map((it) => it.code)
  const names = {}
  const mvMap = {}
  let mvSum = 0
  for (const it of picked) {
    const f = store.fundsByCode.get(it.code)
    if (f && f.name) names[it.code] = f.name
    const m = store.calcHoldingMetrics(it)
    if (m && m.marketValue > 0) {
      mvMap[it.code] = m.marketValue
      mvSum += m.marketValue
    }
  }
  const weights = {}
  if (mvSum > 0) {
    for (const c of codes) {
      if (mvMap[c] > 0) weights[c] = Number(((mvMap[c] / mvSum) * 100).toFixed(4))
    }
  }

  try {
    const res = await apiPost('/api/diagnose', { codes, weights, names, clientId: store.clientId })
    if (res.code !== 0 || !res.data) {
      errorMsg.value = res.msg || '体检暂时不可用'
      report.value = null
    } else {
      report.value = res.data
    }
  } catch (e) {
    errorMsg.value = friendlyError(e)
    report.value = null
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (store.items.length === 0) {
    errorMsg.value = '请先在自选管理中添加至少 1 只基金'
    return
  }
  if (Array.isArray(store.diagnosePresetCodes) && store.diagnosePresetCodes.length > 0) {
    selected.value = store.diagnosePresetCodes.slice(0, 20)
    store.diagnosePresetCodes = null
  } else {
    const held = store.items.filter((it) => it.shares > 0)
    const base = held.length > 0 ? held : store.items
    selected.value = base
      .slice()
      .sort((a, b) => (store.calcHoldingMetrics(b)?.marketValue || 0) - (store.calcHoldingMetrics(a)?.marketValue || 0))
      .slice(0, 20)
      .map((it) => it.code)
  }
  runDiagnose()
})

// 若用户在体检页内兑换激活码升级为会员，自动重跑一次体检以切换为完整版结果
watch(
  () => store.member.isMember,
  (isPro, wasPro) => {
    if (isPro && !wasPro && selected.value.length > 0 && !loading.value) {
      runDiagnose()
    }
  }
)
</script>
