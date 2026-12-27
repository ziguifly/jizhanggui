<template>
  <div class="modal-mask" :class="{ show: !!item }" @click.self="emit('close')">
    <div v-if="item" class="modal detail-sheet">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head detail-sheet-head">
        <div class="detail-sheet-title">
          <h2>{{ fund.name || item.code }}</h2>
          <div class="detail-sheet-sub">
            <span>{{ item.code }}</span>
            <span v-if="fund.type">· {{ fund.type }}</span>
            <span class="detail-plat-pill" :style="{ '--pclr': platInfo.clr }">
              {{ platInfo.name }}
            </span>
          </div>
        </div>
        <div v-if="!isError" class="detail-sheet-rate">
          <strong :class="cls(fund.estimateRate)">{{ pct(fund.estimateRate) }}</strong>
          <span>{{ fmt(fund.estimate) }}</span>
        </div>
      </div>

      <div class="modal-body">
        <div v-if="!isError" class="detail-grid sheet-grid">
          <div class="detail-kv">
            <span>收盘净值 ({{ fund.navDate?.slice(5) || '--' }})</span>
            <b>{{ fmt(fund.nav) }}</b>
          </div>
          <div class="detail-kv">
            <span>近 1 月 / 近 1 年</span>
            <b>
              <span :class="cls(fund.monthChange)">{{ pct(fund.monthChange) }}</span> /
              <span :class="cls(fund.yearChange)">{{ pct(fund.yearChange) }}</span>
            </b>
          </div>
          <div class="detail-kv">
            <span>基金经理</span>
            <b>{{ fund.manager || '--' }}</b>
          </div>
          <div class="detail-kv">
            <span>本地持仓 / 盈亏</span>
            <b v-if="hold">
              {{ store.privacyMasked ? '¥****' : '¥' + fmtMoney(hold.marketValue) }}
              <small :class="cls(hold.totalProfit)">({{ store.privacyMasked ? '****' : (hold.totalProfit >= 0 ? '+' : '') + hold.totalProfit.toFixed(1) }})</small>
            </b>
            <b v-else style="color:var(--ink-3);">未记持仓</b>
          </div>
        </div>

        <FundChart v-if="!isError" :code="item.code" :cost="item.cost" />

        <div v-if="!isError && fund.topHoldings?.length" class="detail-holdings-box sheet-holdings">
          <div class="detail-holdings-hd">
            <span>前十大重仓股{{ fund.holdingsPeriod ? `（${fund.holdingsPeriod}）` : '' }}</span>
            <span v-if="fund.stockRatio !== null && fund.stockRatio !== undefined">股票 {{ fund.stockRatio }}%</span>
          </div>
          <div class="detail-holdings-grid">
            <div v-for="h in fund.topHoldings" :key="h.code" class="dh-row">
              <span class="dh-name">{{ h.name }}</span>
              <span class="dh-w">{{ h.weight }}%</span>
              <span class="dh-r" :class="h.rate !== null ? cls(h.rate) : ''">{{ h.rate !== null ? pct(h.rate) : '--' }}</span>
            </div>
          </div>
        </div>

        <div class="sheet-tag-row">
          <label for="sheetTagInput">自定义标签</label>
          <input
            id="sheetTagInput"
            v-model="tagDraft"
            type="text"
            maxlength="20"
            placeholder="如 定投、核心仓、消费…"
            @change="saveTag"
            @blur="saveTag"
          >
        </div>

        <p v-if="!isError" class="detail-note" style="margin-top:12px;">
          {{ fund.note || fund.realtimeNote || (fund.holdingsPeriod ? `估值依据：${fund.holdingsPeriod}前十大重仓股（权重合计 ${fund.weightSum || '--'}%）· 仅供参考` : '数据来自公开渠道，仅供记录参考，不构成投资建议') }}
        </p>

        <div class="sheet-action-grid">
          <button type="button" class="btn-primary" @click="emit('open-hold', item.code, 'shares')">
            {{ item.shares > 0 ? '修改持仓 / 平台' : '记录持仓 / 平台' }}
          </button>
          <button type="button" class="btn-accent" @click="emit('diagnose', item.code)">单基重仓穿透</button>
        </div>

        <div class="sheet-sub-actions">
          <button type="button" class="btn-ghost btn-sm" @click="emit('open-hold', item.code, 'txns')">记一笔</button>
          <template v-if="canManualSort && store.items.length > 1">
            <button type="button" class="btn-ghost btn-sm" @click="store.moveItem(item.code, -1)">↑ 上移</button>
            <button type="button" class="btn-ghost btn-sm" @click="store.moveItem(item.code, 1)">↓ 下移</button>
          </template>
          <button type="button" class="btn-danger btn-sm" style="margin-left:auto;" @click="emit('delete', item.code)">移除自选</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useFundStore, PLATFORM_MAP } from '../stores/fund'
import { fmt, fmtMoney, pct, cls } from '../utils/api'
import FundChart from './FundChart.vue'

const props = defineProps({
  code: { type: String, default: '' },
  canManualSort: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'open-hold', 'diagnose', 'delete'])

const store = useFundStore()
const tagDraft = ref('')

const item = computed(() => store.items.find((x) => x.code === props.code) || null)
const fund = computed(() => (item.value ? store.fundsByCode.get(item.value.code) || {} : {}))
const isError = computed(() => !fund.value || Boolean(fund.value.error))
const hold = computed(() => (item.value ? store.calcHoldingMetrics(item.value) : null))
const platInfo = computed(() => PLATFORM_MAP[item.value?.platform] || { name: '未分组', short: '未', clr: '#94a3b8' })

watch(() => props.code, (code) => {
  const it = store.items.find((x) => x.code === code)
  tagDraft.value = it ? it.tag : ''
})

function saveTag() {
  if (!item.value) return
  store.setTag(item.value.code, tagDraft.value)
}
</script>
