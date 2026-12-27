<template>
  <div class="modal-mask" :class="{ show: store.profitCalendarOpen }" @click.self="close">
    <div class="modal cal-modal">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>收益日历（本机记录）</h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>

      <div class="modal-body">
        <div class="cal-nav">
          <button
            type="button"
            class="btn-ghost btn-sm"
            :disabled="!canGoPrev"
            @click="shiftMonth(-1)"
          >
            ‹ 上月
          </button>
          <strong>{{ curYear }} 年 {{ curMonth }} 月</strong>
          <button
            type="button"
            class="btn-ghost btn-sm"
            :disabled="isCurrentMonth"
            @click="shiftMonth(1)"
          >
            下月 ›
          </button>
        </div>

        <div class="cal-summary">
          <div class="cal-stat">
            <span>本月累计盈亏</span>
            <strong :class="cls(monthSummary.total)">
              {{ store.privacyMasked ? '****' : (monthSummary.total >= 0 ? '+' : '') + monthSummary.total.toFixed(2) }}
            </strong>
          </div>
          <div class="cal-stat">
            <span>红盘 / 绿盘</span>
            <strong>
              <em class="up">{{ monthSummary.winDays }}</em> / <em class="down">{{ monthSummary.loseDays }}</em> 天
            </strong>
          </div>
          <div class="cal-stat">
            <span>已记录交易日</span>
            <strong>{{ monthSummary.recordedDays }} 天</strong>
          </div>
        </div>

        <div class="cal-weekdays">
          <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
        </div>

        <div class="cal-grid">
          <div v-for="(cell, i) in calendarCells" :key="i" class="cal-cell" :class="cell.cls">
            <template v-if="cell.day">
              <span class="cal-day">{{ cell.day }}</span>
              <span v-if="cell.rec" class="cal-pnl">
                {{ store.privacyMasked ? '**' : formatShortPnl(cell.rec.dayPnl) }}
              </span>
            </template>
          </div>
        </div>

        <p v-if="!store.member.isMember" class="modal-hint" style="margin-top:10px;">
          免费版支持查看当月收益日历；开通会员可翻阅近 1 年历史月份记录。
        </p>
        <p class="modal-hint" style="margin-top:6px;">
          每日打开自选页刷新行情时自动记录当日持仓盈亏（纯本机存储，不上传服务器）。
        </p>
      </div>

      <div class="modal-foot">
        <button class="btn-ghost" type="button" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useFundStore } from '../stores/fund'
import { cls } from '../utils/api'

const store = useFundStore()
const nowBJ = () => new Date(Date.now() + 8 * 60 * 60 * 1000)

const curYear = ref(nowBJ().getUTCFullYear())
const curMonth = ref(nowBJ().getUTCMonth() + 1)

watch(() => store.profitCalendarOpen, (open) => {
  if (open) {
    const d = nowBJ()
    curYear.value = d.getUTCFullYear()
    curMonth.value = d.getUTCMonth() + 1
  }
})

const isCurrentMonth = computed(() => {
  const d = nowBJ()
  return curYear.value === d.getUTCFullYear() && curMonth.value === d.getUTCMonth() + 1
})

const canGoPrev = computed(() => {
  if (!store.member.isMember) return false
  const d = nowBJ()
  const monthsAgo = (d.getUTCFullYear() - curYear.value) * 12 + (d.getUTCMonth() + 1 - curMonth.value)
  return monthsAgo < 11
})

function shiftMonth(delta) {
  let m = curMonth.value + delta
  let y = curYear.value
  if (m < 1) { m = 12; y -= 1 }
  if (m > 12) { m = 1; y += 1 }
  curYear.value = y
  curMonth.value = m
}

const calendarCells = computed(() => {
  const y = curYear.value
  const m = curMonth.value
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7 // 周一=0
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells = []
  for (let i = 0; i < firstDow; i++) cells.push({ day: 0, cls: 'empty' })
  const pad = (n) => String(n).padStart(2, '0')
  const todayKey = nowBJ().toISOString().slice(0, 10)
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${y}-${pad(m)}-${pad(d)}`
    const rec = store.dailyPnl[key] || null
    const classes = []
    if (key === todayKey) classes.push('today')
    if (rec) {
      if (rec.dayPnl > 0) classes.push('pos')
      else if (rec.dayPnl < 0) classes.push('neg')
      else classes.push('flat')
    }
    cells.push({ day: d, key, rec, cls: classes.join(' ') })
  }
  return cells
})

const monthSummary = computed(() => {
  let total = 0
  let winDays = 0
  let loseDays = 0
  let recordedDays = 0
  for (const c of calendarCells.value) {
    if (!c.rec) continue
    recordedDays++
    total += Number(c.rec.dayPnl) || 0
    if (c.rec.dayPnl > 0) winDays++
    else if (c.rec.dayPnl < 0) loseDays++
  }
  return { total, winDays, loseDays, recordedDays }
})

function formatShortPnl(v) {
  const n = Number(v) || 0
  const sign = n > 0 ? '+' : ''
  if (Math.abs(n) >= 10000) return `${sign}${(n / 10000).toFixed(1)}万`
  if (Math.abs(n) >= 1000) return `${sign}${Math.round(n)}`
  return `${sign}${n.toFixed(0)}`
}

function close() {
  store.profitCalendarOpen = false
}
</script>
