<template>
  <section class="overview-card">
    <div class="ov-item">
      <span class="ov-label">
        自选 / 持仓
        <button
          type="button"
          class="ov-eye-btn"
          :title="store.privacyMasked ? '显示金额' : '隐藏金额（防窥）'"
          :aria-label="store.privacyMasked ? '显示金额' : '隐藏金额'"
          @click="store.togglePrivacyMask()"
        >
          {{ store.privacyMasked ? '🙈' : '👁' }}
        </button>
      </span>
      <strong class="ov-value">
        {{ store.items.length }}<small class="ov-limit"> / {{ store.limit }}</small>
      </strong>
      <span class="ov-sub">{{ store.holdCount }} 只已记持仓</span>
    </div>

    <div class="ov-item">
      <span class="ov-label">
        {{ store.member.isMember ? '持仓总市值' : '昨收总市值' }}
        <em class="ov-local-tag">本机</em>
      </span>
      <strong class="ov-value">
        <template v-if="totals.hasHold">{{ store.privacyMasked ? '¥****' : '¥' + fmtMoney(totals.totalMv) }}</template>
        <template v-else>--</template>
      </strong>
      <span class="ov-sub">
        <template v-if="totals.hasHold">
          今日估算：<span :class="cls(totals.totalDayPnl)">
            {{ store.privacyMasked ? '****' : (totals.totalDayPnl >= 0 ? '+' : '') + totals.totalDayPnl.toFixed(2) }}
          </span>
        </template>
        <template v-else>
          <span class="desktop-only-text">点行内「记持仓」记录本地持仓</span>
          <span class="mobile-only-text">左滑或点击基金记持仓</span>
        </template>
      </span>
    </div>

    <div class="ov-item">
      <span class="ov-label">
        累计持仓盈亏
        <button
          v-if="totals.hasHold"
          type="button"
          class="ov-cal-btn"
          title="查看收益日历"
          @click="store.profitCalendarOpen = true"
        >
          收益日历
        </button>
      </span>
      <strong class="ov-value" :class="totals.hasHold ? cls(totals.totalPnl) : ''">
        <template v-if="totals.hasHold">
          {{ store.privacyMasked ? '****' : (totals.totalPnl >= 0 ? '+' : '') + totals.totalPnl.toFixed(2) }}
        </template>
        <template v-else>--</template>
      </strong>
      <span class="ov-sub">
        <template v-if="totals.hasHold">
          收益率：<span :class="cls(totals.totalRate)">{{ pct(totals.totalRate) }}</span>
        </template>
        <template v-else>份额与金额仅存本机</template>
      </span>
    </div>

    <div class="ov-item">
      <span class="ov-label">自选均涨跌</span>
      <strong class="ov-value" :class="store.avgChangeRate !== null ? cls(store.avgChangeRate) : ''">
        {{ store.avgChangeRate !== null ? pct(store.avgChangeRate) : '--' }}
      </strong>
      <span class="ov-sub">
        <template v-if="navProgress.show">
          今日净值已出 <b>{{ navProgress.updated }}/{{ navProgress.total }}</b>
        </template>
        <template v-else>{{ store.latestTime !== '--' ? '更新 ' + store.latestTime : '--' }}</template>
      </span>
    </div>

    <!-- 晚间官方净值更新进度条（当有部分基金已更新今日官方净值时自动展示） -->
    <div v-if="navProgress.show" class="ov-progress-bar">
      <div class="ov-progress-meta">
        <span>晚间官方净值进度：<b>{{ navProgress.updated }} / {{ navProgress.total }}</b> 只已公布</span>
        <span>{{ navProgress.pct }}%</span>
      </div>
      <div class="ov-progress-track">
        <div class="ov-progress-fill" :style="{ width: navProgress.pct + '%' }"></div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useFundStore } from '../stores/fund'
import { fmtMoney, pct, cls } from '../utils/api'

const store = useFundStore()
const totals = computed(() => store.portfolioTotals)
const navProgress = computed(() => store.navUpdateProgress)
</script>
