<template>
  <main class="pricing-wrap">
    <div class="pricing-head">
      <h1>会员权益</h1>
      <p>基础功能免费且无广告。会员支持 1 个月、半年、1 年三种周期，解锁完整穿透体检、60 秒刷新与多端加密云同步。</p>
    </div>

    <!-- 移动端专属：会员版 / 免费版 分段切换器（默认直达会员方案，桌面端隐藏） -->
    <div class="pricing-mobile-tabs" role="tablist" aria-label="切换方案版本">
      <button
        type="button"
        class="p-tab-btn"
        :class="{ active: mobileTier === 'pro' }"
        @click="mobileTier = 'pro'"
      >
        会员版（推荐）
      </button>
      <button
        type="button"
        class="p-tab-btn"
        :class="{ active: mobileTier === 'free' }"
        @click="mobileTier = 'free'"
      >
        免费版
      </button>
    </div>

    <div class="tiers" :class="'m-tier-' + mobileTier">
      <div class="tier">
        <div class="tier-name">免费版</div>
        <div class="tier-price">0 <small>元 / 免费使用</small></div>
        <p class="tier-desc">够用，无广告</p>
        <ul>
          <li>盘中估值自行计算、免费查看（5 分钟刷新）</li>
          <li>收盘净值与日 / 月 / 年涨跌、大盘指数</li>
          <li>本地持仓记账、多平台分组与批量管理</li>
          <li>组合穿透体检（基础概览 + Top 1）</li>
          <li>最多 10 只自选，支持标签、筛选与本地导入</li>
          <li>数据只存本机，免注册、无广告</li>
        </ul>
        <RouterLink to="/app" class="btn-ghost" style="display:block;text-align:center;">立即使用</RouterLink>
      </div>

      <div class="tier pro">
        <span class="tier-badge">Pro 会员</span>
        <div class="tier-name">会员版</div>

        <!-- 1 个月 / 半年 / 1 年周期切换 -->
        <div class="plan-switch" role="tablist" aria-label="选择会员周期">
          <button
            v-for="p in plans"
            :key="p.key"
            type="button"
            class="plan-btn"
            :class="{ active: activePlanKey === p.key }"
            @click="activePlanKey = p.key"
          >
            {{ p.label }}
            <em v-if="p.tag" class="plan-tag">{{ p.tag }}</em>
          </button>
        </div>

        <div class="tier-price">
          {{ activePlan.price }} <small>{{ activePlan.unit }}</small>
        </div>
        <p class="tier-desc">{{ activePlan.desc }}</p>
        <ul>
          <li>免费版全部功能</li>
          <li>组合穿透体检完整报告（全部重仓查重与板块暴露）</li>
          <li>盘中估值 60 秒刷新，按盘中估值实时算持仓盈亏</li>
          <li>多设备云同步自选、标签、平台分组及可选加密持仓（最多 3 台设备）</li>
          <li>自选数量上限提升至 100 只</li>
          <li>CSV 导出完整持仓与盈亏明细（Excel 直接打开）</li>
        </ul>
        <button type="button" class="btn-primary" style="display:block;text-align:center;" @click="store.memberModalOpen = true">
          已有激活码？去兑换
        </button>
        <button type="button" class="btn-ghost" style="display:block;width:100%;text-align:center;margin-top:8px;" @click="store.supportModalOpen = true">
          内测期免费领体验码 / 联系客服
        </button>
      </div>
    </div>

    <div class="pricing-note">
      <p><strong>关于会员：</strong>会员费用对应的是<strong>工具计算与存储功能</strong>（组合穿透体检完整报告、盘中估值实时换算持仓盈亏、多设备云同步、CSV 导出、更多自选数量），不是任何形式的数据服务或投资建议。基金估值与净值均基于权威公开信息独立测算，免费用户同样可以查看估值，仅供记录参考，不构成投资建议。免费版持仓仅存本机；会员可自主开关「持仓份额与成本本地 AES-256 加密同步」，关闭即清除云端密文。</p>
      <p><strong>开通方式：</strong>支持 <strong>1 个月（30 天）/ 半年（180 天）/ 1 年（365 天）</strong> 三种周期激活码。获取激活码后，点右上角「会员中心」或上方按钮输入兑换即可，一个激活码可在 3 台设备（网页、安卓 App、浏览器插件）共用并自动同步。</p>
      <p>
        <strong>关于退款与客服：</strong>内测期间免费领取体验码即可使用；后续正式开通付费会员后，7 天内可申请无理由退款。如需领体验码、设备解绑或售后协助，请
        <button type="button" class="inline-link-btn" @click="store.supportModalOpen = true">扫码联系微信客服 →</button>
      </p>
      <p>
        使用前请阅读
        <RouterLink to="/terms" style="color:var(--brand);">用户协议</RouterLink>、
        <RouterLink to="/privacy" style="color:var(--brand);">隐私政策</RouterLink> 与
        <RouterLink to="/disclaimer" style="color:var(--brand);">免责声明</RouterLink>。
      </p>
    </div>
  </main>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useFundStore } from '../stores/fund'

const store = useFundStore()

const plans = [
  { key: 'month', label: '1 个月', price: '0', unit: '元 / 内测免费', desc: '30 天有效期 · 内测期间免费体验全部功能' },
  { key: 'half', label: '半年', price: '0', unit: '元 / 内测免费', desc: '180 天有效期 · 内测期间免费体验全部功能' },
  { key: 'year', label: '1 年', price: '0', unit: '元 / 内测免费', desc: '365 天有效期 · 内测期间免费体验全部功能' },
]
const activePlanKey = ref('year')
const activePlan = computed(() => plans.find((p) => p.key === activePlanKey.value) || plans[2])
const mobileTier = ref('pro')
</script>
