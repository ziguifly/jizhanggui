<template>
  <div class="fchart-box">
    <div class="fchart-top">
      <div class="fchart-ranges" role="tablist">
        <button
          v-for="r in ranges"
          :key="r.key"
          type="button"
          class="fchart-rbtn"
          :class="{ active: range === r.key }"
          @click="pickRange(r.key)"
        >
          {{ r.label }}
        </button>
      </div>
      <div v-if="hoverPoint" class="fchart-hover-info">
        <span>{{ hoverPoint.date }}</span>
        <b>{{ Number(hoverPoint.nav).toFixed(4) }}</b>
        <em :class="cls(hoverPoint.rate)">{{ pct(hoverPoint.rate) }}</em>
      </div>
      <div v-else-if="stats" class="fchart-stats">
        <span>区间 <b :class="cls(stats.periodReturn)">{{ pct(stats.periodReturn) }}</b></span>
        <span>回撤 <b>-{{ stats.maxDrawdown }}%</b></span>
      </div>
    </div>

    <div v-if="loading" class="fchart-state">加载净值走势…</div>
    <div v-else-if="errorMsg" class="fchart-state">{{ errorMsg }}</div>
    <div v-else-if="points.length < 2" class="fchart-state">暂无足够历史净值数据</div>
    <div
      v-else
      class="fchart-svg-wrap"
      @mousemove="onPointerMove"
      @mouseleave="hoverIdx = -1"
      @touchmove.passive="onPointerMove"
      @touchend="hoverIdx = -1"
    >
      <svg ref="svgRef" viewBox="0 0 360 120" preserveAspectRatio="none" class="fchart-svg">
        <defs>
          <linearGradient :id="gradId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" :stop-color="strokeColor" stop-opacity="0.22" />
            <stop offset="100%" :stop-color="strokeColor" stop-opacity="0.01" />
          </linearGradient>
        </defs>

        <!-- 面积填充 -->
        <path :d="areaPath" :fill="`url(#${gradId})`" />

        <!-- 持仓成本虚线（仅当用户记录了本地成本价时展示） -->
        <g v-if="costY !== null">
          <line x1="0" :y1="costY" x2="360" :y2="costY" stroke="#f59e0b" stroke-width="1" stroke-dasharray="4 3" />
          <text x="4" :y="Math.max(11, costY - 3)" fill="#d97706" font-size="9.5" font-weight="600">
            成本 {{ Number(cost).toFixed(4) }}
          </text>
        </g>

        <!-- 主净值折线 -->
        <path :d="linePath" fill="none" :stroke="strokeColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />

        <!-- 悬停十字准星 -->
        <g v-if="hoverCoord">
          <line :x1="hoverCoord.x" y1="0" :x2="hoverCoord.x" y2="120" stroke="currentColor" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="2 2" />
          <circle :cx="hoverCoord.x" :cy="hoverCoord.y" r="3.5" :fill="strokeColor" stroke="#fff" stroke-width="1.5" />
        </g>
      </svg>
      <div class="fchart-axis-foot">
        <span>{{ points[0]?.date?.slice(5) }}</span>
        <span>低 {{ minVal.toFixed(4) }} / 高 {{ maxVal.toFixed(4) }}</span>
        <span>{{ points[points.length - 1]?.date?.slice(5) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { apiGet, friendlyError, pct, cls } from '../utils/api'

const props = defineProps({
  code: { type: String, required: true },
  cost: { type: Number, default: 0 },
})

const ranges = [
  { key: '1m', label: '1月' },
  { key: '3m', label: '3月' },
  { key: '6m', label: '6月' },
  { key: '1y', label: '1年' },
]

const range = ref('3m')
const loading = ref(false)
const errorMsg = ref('')
const points = ref([])
const stats = ref(null)
const hoverIdx = ref(-1)
const svgRef = ref(null)

const gradId = computed(() => `fcg-${props.code}-${range.value}`)
const memCache = new Map()

async function loadHistory() {
  if (!props.code) return
  const key = `${props.code}:${range.value}`
  if (memCache.has(key)) {
    const cached = memCache.get(key)
    points.value = cached.points
    stats.value = cached.stats
    errorMsg.value = ''
    return
  }
  loading.value = true
  errorMsg.value = ''
  try {
    const data = await apiGet(`/api/fund/history?code=${encodeURIComponent(props.code)}&range=${range.value}`)
    const pts = Array.isArray(data?.points) ? data.points : []
    const st = { periodReturn: data?.periodReturn ?? 0, maxDrawdown: data?.maxDrawdown ?? 0 }
    memCache.set(key, { points: pts, stats: st })
    points.value = pts
    stats.value = st
  } catch (e) {
    errorMsg.value = friendlyError(e)
    points.value = []
    stats.value = null
  } finally {
    loading.value = false
  }
}

function pickRange(r) {
  if (range.value === r) return
  range.value = r
  hoverIdx.value = -1
}

watch(() => [props.code, range.value], () => { loadHistory() }, { immediate: true })

const W = 360
const H = 120
const PAD_Y = 10

const minVal = computed(() => {
  const vals = points.value.map((p) => p.nav)
  if (props.cost > 0) vals.push(props.cost)
  return vals.length ? Math.min(...vals) : 0
})
const maxVal = computed(() => {
  const vals = points.value.map((p) => p.nav)
  if (props.cost > 0) vals.push(props.cost)
  return vals.length ? Math.max(...vals) : 1
})

function mapY(val) {
  const span = maxVal.value - minVal.value || 0.0001
  return PAD_Y + (1 - (val - minVal.value) / span) * (H - PAD_Y * 2)
}

const coords = computed(() => {
  const pts = points.value
  if (pts.length < 2) return []
  return pts.map((p, i) => ({
    x: Number(((i / (pts.length - 1)) * W).toFixed(2)),
    y: Number(mapY(p.nav).toFixed(2)),
  }))
})

const linePath = computed(() => {
  if (coords.value.length < 2) return ''
  return coords.value.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x} ${c.y}`).join(' ')
})

const areaPath = computed(() => {
  if (coords.value.length < 2) return ''
  const first = coords.value[0]
  const last = coords.value[coords.value.length - 1]
  return `${linePath.value} L${last.x} ${H} L${first.x} ${H} Z`
})

const costY = computed(() => {
  if (!(props.cost > 0) || points.value.length < 2) return null
  return Number(mapY(props.cost).toFixed(2))
})

const strokeColor = computed(() => {
  const ret = stats.value?.periodReturn ?? 0
  return ret >= 0 ? '#e11d48' : '#059669'
})

const hoverPoint = computed(() => (hoverIdx.value >= 0 ? points.value[hoverIdx.value] || null : null))
const hoverCoord = computed(() => (hoverIdx.value >= 0 ? coords.value[hoverIdx.value] || null : null))

function onPointerMove(e) {
  const el = svgRef.value
  if (!el || points.value.length < 2) return
  const rect = el.getBoundingClientRect()
  const clientX = e.touches ? e.touches[0]?.clientX : e.clientX
  if (clientX === undefined || rect.width <= 0) return
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  hoverIdx.value = Math.round(ratio * (points.value.length - 1))
}
</script>
