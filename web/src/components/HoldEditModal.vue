<template>
  <div class="modal-mask" :class="{ show: open }" @click.self="close">
    <div class="modal hold-modal-box">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>设置持仓与平台 <span class="modal-sub-code">{{ code }}</span></h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>

      <div class="modal-body">
        <p class="hold-fund-name">{{ fundTitle }}</p>

        <!-- 三模式切换：按份额成本 / 按持有金额收益 / 交易流水记一笔 -->
        <div class="hold-mode-tabs" role="tablist">
          <button type="button" :class="{ active: mode === 'shares' }" @click="mode = 'shares'">按份额/成本</button>
          <button type="button" :class="{ active: mode === 'amount' }" @click="mode = 'amount'">按金额/收益</button>
          <button type="button" :class="{ active: mode === 'txns' }" @click="mode = 'txns'">
            记一笔<span v-if="fundTxns.length" class="txn-cnt-badge">{{ fundTxns.length }}</span>
          </button>
        </div>

        <!-- 模式 1：按份额与成本价 -->
        <template v-if="mode === 'shares'">
          <label for="holdSharesInput">持有份额</label>
          <input
            id="holdSharesInput"
            v-model="sharesInput"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            placeholder="如 10000（不记金额可留空）"
          >
          <label for="holdCostInput" style="margin-top:12px;">持仓成本价（元/份）</label>
          <input
            id="holdCostInput"
            v-model="costInput"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            placeholder="如 1.1500（留空按最新净值算）"
            @keydown.enter="submit"
          >
        </template>

        <!-- 模式 2：按持有金额 + 累计收益自动反算 -->
        <template v-else-if="mode === 'amount'">
          <label for="holdAmountInput">当前持有金额（元）</label>
          <input
            id="holdAmountInput"
            v-model="amountInput"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            placeholder="如 12500（直接填支付宝/天天显示的持有金额）"
          >
          <label for="holdProfitInput" style="margin-top:12px;">累计持有收益（元，亏损填负数）</label>
          <input
            id="holdProfitInput"
            v-model="profitInput"
            type="number"
            step="any"
            inputmode="decimal"
            placeholder="如 830 或 -420（留空按 0 算）"
            @keydown.enter="submit"
          >
          <div v-if="reverseResult" class="hold-reverse-tip" :class="{ err: !reverseResult.ok }">
            <template v-if="reverseResult.ok">
              自动反算：份额 <b>{{ reverseResult.shares }}</b> 份 · 成本价 <b>{{ reverseResult.cost }}</b> 元
            </template>
            <template v-else>{{ reverseResult.msg }}</template>
          </div>
        </template>

        <!-- 模式 3：轻交易流水账本（买入 / 卖出 / 定投 / 分红） -->
        <template v-else>
          <div class="txn-form">
            <div class="txn-type-row">
              <button
                v-for="t in txnTypes"
                :key="t.key"
                type="button"
                class="txn-type-btn"
                :class="{ active: txnDraft.type === t.key }"
                @click="txnDraft.type = t.key"
              >
                {{ t.label }}
              </button>
            </div>
            <div class="txn-grid">
              <div>
                <label>日期</label>
                <input v-model="txnDraft.date" type="date">
              </div>
              <div>
                <label>{{ txnDraft.type === 'div_cash' ? '分红金额(元)' : '金额(元)' }}</label>
                <input v-model="txnDraft.amount" type="number" min="0" step="any" inputmode="decimal" placeholder="如 1000">
              </div>
              <div v-if="txnDraft.type !== 'div_cash'">
                <label>成交净值</label>
                <input v-model="txnDraft.nav" type="number" min="0" step="any" inputmode="decimal" :placeholder="fmt(refPrice)">
              </div>
              <div v-if="txnDraft.type === 'buy' || txnDraft.type === 'sell'">
                <label>手续费(元)</label>
                <input v-model="txnDraft.fee" type="number" min="0" step="any" inputmode="decimal" placeholder="0">
              </div>
            </div>
            <button type="button" class="btn-primary btn-sm txn-add-btn" @click="addTxn">记录并自动重算持仓</button>
          </div>

          <div v-if="txnSummary" class="hold-preview show" style="margin-top:10px;">
            流水重算：<b>{{ txnSummary.shares }} 份</b> · 成本 <b>{{ txnSummary.cost }}</b> · 已落袋
            <b :class="cls(txnSummary.realizedPnl)">{{ txnSummary.realizedPnl >= 0 ? '+' : '' }}{{ txnSummary.realizedPnl.toFixed(2) }}</b>
          </div>

          <div v-if="fundTxns.length > 0" class="txn-list">
            <div v-for="tx in fundTxns" :key="tx.id" class="txn-item">
              <div class="txn-item-l">
                <span class="txn-badge" :class="tx.type">{{ txnLabel(tx.type) }}</span>
                <span class="txn-date">{{ tx.date }}</span>
                <span class="txn-val">¥{{ Number(tx.amount || 0).toFixed(2) }}<template v-if="tx.nav > 0"> @{{ Number(tx.nav).toFixed(4) }}</template></span>
              </div>
              <button type="button" class="txn-del" title="删除并重算" @click="removeTxn(tx.id)">×</button>
            </div>
          </div>
          <p v-else class="modal-hint" style="margin-top:8px;">暂无流水记录，记一笔加仓/减仓/分红后会自动更新份额与摊薄成本。</p>
        </template>

        <label style="margin-top:14px;">购买平台（用于分组汇总）</label>
        <PlatformPicker v-model="platformInput" />

        <!-- 实时持仓预览 -->
        <div v-if="mode !== 'txns' && preview" class="hold-preview show">
          预估市值：<strong>¥{{ fmtMoney(preview.mv) }}</strong>　|　累计盈亏：
          <strong :class="cls(preview.profit)">
            {{ preview.profit >= 0 ? '+' : '' }}{{ preview.profit.toFixed(2) }}（{{ pct(preview.rate) }}）
          </strong>
        </div>

        <!-- 本地补仓 / 回本试算器（可折叠） -->
        <div v-if="effectiveShares > 0 && effectiveCost > 0" class="sim-box">
          <button type="button" class="sim-toggle" @click="simOpen = !simOpen">
            <span>补仓 / 回本试算器（纯本机试算）</span>
            <span>{{ simOpen ? '收起 ⌃' : '展开 ⌄' }}</span>
          </button>
          <div v-if="simOpen" class="sim-body">
            <div class="sim-inputs">
              <div>
                <label>计划补仓金额（元）</label>
                <input v-model="simAddAmount" type="number" min="0" step="any" inputmode="decimal" placeholder="如 3000" @input="simTargetCost = ''">
              </div>
              <div>
                <label>或目标成本价（元）</label>
                <input v-model="simTargetCost" type="number" min="0" step="any" inputmode="decimal" placeholder="如 1.0500" @input="simAddAmount = ''">
              </div>
            </div>
            <div v-if="simResult" class="sim-result" :class="{ err: !simResult.ok }">
              <template v-if="simResult.ok">
                需补仓 <b>¥{{ fmtMoney(simResult.buyAmount) }}</b>（+{{ simResult.addedShares }} 份）→ 新成本 <b>{{ simResult.newCost }}</b>（降 {{ simResult.costDropPct }}%），距回本还需涨 <b>{{ simResult.needRisePct }}%</b>
              </template>
              <template v-else>{{ simResult.msg }}</template>
            </div>
          </div>
        </div>

        <p class="modal-hint">
          <template v-if="store.member.isMember && store.syncCode && store.syncHoldings">
            会员使用盘中自算估值实时换算盈亏；份额与成本经本地 AES-256 加密后同步多端（可在会员中心关闭）。
          </template>
          <template v-else-if="store.member.isMember">
            会员使用盘中自算估值实时换算盈亏；当前仅存本机，不会上传份额与成本。
          </template>
          <template v-else>
            免费版按收盘净值计算累计盈亏，并展示盘中估算涨跌；份额与成本只存本机，不会上传。
          </template>
        </p>
      </div>

      <div class="modal-foot hold-foot">
        <button class="btn-ghost btn-sm" type="button" @click="clearHold">清空持仓</button>
        <div class="foot-right">
          <button class="btn-ghost" type="button" @click="close">取消</button>
          <button class="btn-primary" type="button" @click="submit">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useFundStore } from '../stores/fund'
import { fmt, fmtMoney, pct, cls } from '../utils/api'
import { reverseHoldingFromAmount, simulateAddPosition, recalcHoldingFromTxns } from '../../../packages/core/metrics.js'
import PlatformPicker from './PlatformPicker.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  code: { type: String, default: '' },
  initialTab: { type: String, default: 'shares' },
})
const emit = defineEmits(['close'])

const store = useFundStore()
const mode = ref('shares')
const sharesInput = ref('')
const costInput = ref('')
const amountInput = ref('')
const profitInput = ref('')
const platformInput = ref('')

const simOpen = ref(false)
const simAddAmount = ref('')
const simTargetCost = ref('')

const txnTypes = [
  { key: 'buy', label: '买入/定投' },
  { key: 'sell', label: '卖出' },
  { key: 'div_cash', label: '现金分红' },
  { key: 'div_reinvest', label: '红利再投' },
]
const txnDraft = reactive({
  type: 'buy',
  date: new Date().toISOString().slice(0, 10),
  amount: '',
  nav: '',
  fee: '',
})

const fund = computed(() => store.fundsByCode.get(props.code))
const refPrice = computed(() => {
  const f = fund.value
  if (!f || f.error) return 0
  return store.member.isMember && Number.isFinite(f.estimate) && f.estimate > 0 ? f.estimate : Number(f.nav || 0)
})

const fundTitle = computed(() => {
  const f = fund.value
  if (!f || f.error) return props.code
  return `${f.name}（最新参考价 ${fmt(refPrice.value)}）`
})

const fundTxns = computed(() => store.txnsByCode[props.code] || [])
const txnSummary = computed(() => (fundTxns.value.length ? recalcHoldingFromTxns(fundTxns.value) : null))

const reverseResult = computed(() => {
  if (!amountInput.value) return null
  return reverseHoldingFromAmount(parseFloat(amountInput.value), parseFloat(profitInput.value || '0'), refPrice.value)
})

const effectiveShares = computed(() => {
  if (mode.value === 'amount') return reverseResult.value?.ok ? reverseResult.value.shares : 0
  return parseFloat(sharesInput.value) || 0
})
const effectiveCost = computed(() => {
  if (mode.value === 'amount') return reverseResult.value?.ok ? reverseResult.value.cost : 0
  const c = parseFloat(costInput.value)
  return c > 0 ? c : refPrice.value
})

const preview = computed(() => {
  const sh = effectiveShares.value
  const price = refPrice.value
  if (!(sh > 0) || !(price > 0)) return null
  const mv = price * sh
  const base = effectiveCost.value > 0 ? effectiveCost.value : price
  const profit = (price - base) * sh
  const rate = base > 0 ? ((price - base) / base) * 100 : 0
  return { mv, profit, rate }
})

const simResult = computed(() => {
  if (!simAddAmount.value && !simTargetCost.value) return null
  return simulateAddPosition({
    shares: effectiveShares.value,
    cost: effectiveCost.value,
    currentNav: refPrice.value,
    addAmount: parseFloat(simAddAmount.value) || 0,
    targetCost: parseFloat(simTargetCost.value) || 0,
  })
})

watch(
  () => [props.open, props.code, props.initialTab],
  ([isOpen]) => {
    if (!isOpen || !props.code) return
    const it = store.items.find((x) => x.code === props.code)
    mode.value = props.initialTab || 'shares'
    sharesInput.value = it && it.shares > 0 ? String(it.shares) : ''
    costInput.value = it && it.cost > 0 ? String(it.cost) : ''
    platformInput.value = it ? (it.platform || '') : ''
    if (it && it.shares > 0 && refPrice.value > 0) {
      const mv = it.shares * refPrice.value
      const base = it.cost > 0 ? it.cost : refPrice.value
      amountInput.value = mv.toFixed(2)
      profitInput.value = ((refPrice.value - base) * it.shares).toFixed(2)
    } else {
      amountInput.value = ''
      profitInput.value = ''
    }
    simOpen.value = false
    simAddAmount.value = ''
    simTargetCost.value = ''
    txnDraft.date = new Date().toISOString().slice(0, 10)
    txnDraft.amount = ''
    txnDraft.nav = refPrice.value > 0 ? refPrice.value.toFixed(4) : ''
    txnDraft.fee = ''
  }
)

function txnLabel(type) {
  return txnTypes.find((x) => x.key === type)?.label || type
}

function addTxn() {
  const amt = parseFloat(txnDraft.amount)
  const nav = txnDraft.type === 'div_cash' ? 0 : (parseFloat(txnDraft.nav) || refPrice.value)
  const fee = Math.max(0, parseFloat(txnDraft.fee) || 0)
  if (!(amt > 0)) {
    store.showToast('请输入大于 0 的金额', { type: 'err' })
    return
  }
  if (txnDraft.type !== 'div_cash' && !(nav > 0)) {
    store.showToast('请输入有效的成交净值', { type: 'err' })
    return
  }
  store.addTransaction(props.code, {
    type: txnDraft.type,
    date: txnDraft.date || new Date().toISOString().slice(0, 10),
    amount: amt,
    nav,
    fee,
  })
  const it = store.items.find((x) => x.code === props.code)
  if (it) {
    sharesInput.value = it.shares > 0 ? String(it.shares) : ''
    costInput.value = it.cost > 0 ? String(it.cost) : ''
  }
  txnDraft.amount = ''
  txnDraft.fee = ''
}

function removeTxn(id) {
  store.removeTransaction(props.code, id)
  const it = store.items.find((x) => x.code === props.code)
  if (it) {
    sharesInput.value = it.shares > 0 ? String(it.shares) : ''
    costInput.value = it.cost > 0 ? String(it.cost) : ''
  }
}

function submit() {
  if (mode.value === 'amount') {
    if (amountInput.value) {
      if (!reverseResult.value?.ok) {
        store.showToast(reverseResult.value?.msg || '请检查输入的金额与收益', { type: 'err' })
        return
      }
      store.saveHolding(props.code, reverseResult.value.shares, reverseResult.value.cost, platformInput.value)
    } else {
      store.saveHolding(props.code, 0, 0, platformInput.value)
    }
    emit('close')
    return
  }
  if (mode.value === 'txns') {
    const it = store.items.find((x) => x.code === props.code)
    if (it) store.saveHolding(props.code, it.shares, it.cost, platformInput.value)
    emit('close')
    return
  }
  const sh = parseFloat(sharesInput.value)
  const co = parseFloat(costInput.value)
  store.saveHolding(props.code, isNaN(sh) ? 0 : sh, isNaN(co) ? 0 : co, platformInput.value)
  emit('close')
}

function clearHold() {
  store.clearHolding(props.code)
  emit('close')
}

function close() {
  emit('close')
}
</script>
