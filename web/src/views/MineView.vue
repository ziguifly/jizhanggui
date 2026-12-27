<template>
  <main class="mine-main">
    <div class="container mine-wrap">
      <!-- 原生大标题栏 -->
      <header class="m-page-header">
        <h1>我的</h1>
      </header>

      <!-- 曜石会员身份卡 -->
      <section class="mine-member-card">
        <div class="mine-member-top">
          <div>
            <span class="mine-badge" :class="{ pro: store.member.isMember }">
              {{ store.member.isMember ? '专业会员' : (store.member.expired ? '会员已过期' : '免费版') }}
            </span>
            <h2>
              <template v-if="store.member.isMember">
                有效期至 {{ expireDate }}
                <span v-if="daysLeft <= 7 && daysLeft >= 0" style="font-size:12px;color:var(--up);font-weight:600;margin-left:6px;">
                  剩余 {{ daysLeft }} 天
                </span>
              </template>
              <template v-else-if="store.member.expired">
                会员已于 {{ expireDate }} 到期
              </template>
              <template v-else>
                免注册使用 · 持仓仅存本机
              </template>
            </h2>
            <p class="mine-member-sub">
              <template v-if="store.member.isMember">
                自选上限 100 只 · 60 秒实时刷新 · 完整穿透体检与云同步
              </template>
              <template v-else>
                当前免费版支持 10 只自选与盘中自算估值
              </template>
            </p>
          </div>
          <div class="mine-quota">
            <strong>{{ store.items.length }}</strong>
            <span>/ {{ store.limit }} 只</span>
          </div>
        </div>
        <div class="mine-member-actions">
          <button type="button" class="mine-btn-primary" @click="store.memberModalOpen = true">
            {{ store.member.isMember ? '管理同步与激活码' : '兑换激活码' }}
          </button>
          <RouterLink to="/pricing" class="mine-btn-ghost">
            {{ store.member.isMember ? '查看会员权益' : '了解月卡 / 半年 / 年卡' }}
          </RouterLink>
        </div>
      </section>

      <!-- 分组 1：数据与工具 -->
      <div class="mine-group-label">数据与工具</div>
      <section class="mine-group">
        <button type="button" class="mine-cell" @click="store.memberModalOpen = true">
          <span class="mine-cell-ico" style="background: rgba(79,70,229,0.12); color: var(--brand);">☁</span>
          <div class="mine-cell-body">
            <strong>跨设备云同步</strong>
            <span>{{ syncDesc }}</span>
          </div>
          <span class="mine-cell-right">{{ store.member.isMember ? (store.syncCode ? '已开启' : '去绑定') : '会员' }}</span>
          <span class="mine-chev">›</span>
        </button>

        <div
          v-if="store.member.isMember && store.syncCode"
          class="mine-cell"
          role="button"
          tabindex="0"
          @click="store.toggleSyncHoldings()"
        >
          <span class="mine-cell-ico" style="background: rgba(79,70,229,0.12); color: var(--brand);">🔒</span>
          <div class="mine-cell-body">
            <strong>加密同步持仓份额与成本</strong>
            <span>{{ store.syncHoldings ? '本地 AES-256 加密后同步多端，关闭将清除云端密文' : '当前仅同步代码/标签/平台，持仓仅留本机' }}</span>
          </div>
          <span class="native-switch" :class="{ on: store.syncHoldings }" aria-hidden="true">
            <span class="native-switch-thumb"></span>
          </span>
        </div>

        <button type="button" class="mine-cell" @click="store.profitCalendarOpen = true">
          <span class="mine-cell-ico" style="background: rgba(225,29,72,0.12); color: var(--up);">📅</span>
          <div class="mine-cell-body">
            <strong>收益日历</strong>
            <span>按月回顾本机每日持仓盈亏与胜率</span>
          </div>
          <span class="mine-chev">›</span>
        </button>

        <button type="button" class="mine-cell" @click="store.ioModalOpen = true">
          <span class="mine-cell-ico" style="background: rgba(16,185,129,0.12); color: #059669;">⇅</span>
          <div class="mine-cell-body">
            <strong>导入 / 导出数据</strong>
            <span>本地批量导入文本或 CSV，会员支持导出</span>
          </div>
          <span class="mine-chev">›</span>
        </button>
      </section>

      <!-- 分组 2：外观与显示 -->
      <div class="mine-group-label">外观与显示</div>
      <section class="mine-group">
        <div class="mine-cell" role="button" tabindex="0" @click="store.togglePrivacyMask()">
          <span class="mine-cell-ico" style="background: rgba(99,102,241,0.12); color: var(--brand);">{{ store.privacyMasked ? '🙈' : '👁' }}</span>
          <div class="mine-cell-body">
            <strong>隐私防窥模式</strong>
            <span>{{ store.privacyMasked ? '已隐藏所有持仓金额与盈亏数字' : '开启后所有金额显示为 ****' }}</span>
          </div>
          <span class="native-switch" :class="{ on: store.privacyMasked }" aria-hidden="true">
            <span class="native-switch-thumb"></span>
          </span>
        </div>

        <div class="mine-cell" role="button" tabindex="0" @click="store.toggleTheme()">
          <span class="mine-cell-ico" style="background: rgba(245,158,11,0.14); color: #d97706;">{{ store.theme === 'dark' ? '☀' : '☾' }}</span>
          <div class="mine-cell-body">
            <strong>深色模式</strong>
            <span>{{ store.theme === 'dark' ? '已开启暗夜看盘终端' : '当前为浅色模式' }}</span>
          </div>
          <span class="native-switch" :class="{ on: store.theme === 'dark' }" aria-hidden="true">
            <span class="native-switch-thumb"></span>
          </span>
        </div>
      </section>

      <!-- 分组 3：关于与合规 -->
      <div class="mine-group-label">关于与合规</div>
      <section class="mine-group">
        <button type="button" class="mine-cell" @click="store.supportModalOpen = true">
          <span class="mine-cell-ico" style="background: rgba(16,185,129,0.12); color: #059669;">💬</span>
          <div class="mine-cell-body">
            <strong>联系客服 · 领内测体验码</strong>
            <span>微信扫码领体验码、使用咨询或申请 7 天退款</span>
          </div>
          <span class="mine-chev">›</span>
        </button>
        <RouterLink to="/" class="mine-cell">
          <span class="mine-cell-ico" style="background: rgba(59,130,246,0.12); color: #2563eb;">i</span>
          <div class="mine-cell-body">
            <strong>关于基掌柜</strong>
            <span>查看产品介绍、自算原理与隐私说明</span>
          </div>
          <span class="mine-chev">›</span>
        </RouterLink>
        <RouterLink to="/terms" class="mine-cell">
          <div class="mine-cell-body"><strong>用户协议</strong></div>
          <span class="mine-chev">›</span>
        </RouterLink>
        <RouterLink to="/privacy" class="mine-cell">
          <div class="mine-cell-body"><strong>隐私政策</strong></div>
          <span class="mine-chev">›</span>
        </RouterLink>
        <RouterLink to="/disclaimer" class="mine-cell">
          <div class="mine-cell-body"><strong>免责声明</strong></div>
          <span class="mine-chev">›</span>
        </RouterLink>
      </section>

      <p class="mine-foot-note">
        估算值仅供参考，以官方净值为准，不构成投资建议。<br>
        免费版数据仅存本机；会员可按需开启本地加密持仓同步。
      </p>
    </div>
  </main>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useFundStore } from '../stores/fund'

const store = useFundStore()

const expireDate = computed(() => {
  if (!store.member.expiresAt) return '--'
  return new Date(store.member.expiresAt).toLocaleDateString('zh-CN')
})

const daysLeft = computed(() => {
  if (!store.member.expiresAt) return 999
  return Math.ceil((store.member.expiresAt - Date.now()) / (24 * 60 * 60 * 1000))
})

const syncDesc = computed(() => {
  if (!store.member.isMember) return '免费版仅存本机；会员支持多端同步自选与加密持仓'
  if (!store.syncCode) return '绑定激活码后可在手机、电脑与插件间同步'
  const mode = store.syncHoldings ? '含本地加密持仓' : '仅代码/标签/平台'
  if (store.lastSyncAt) {
    const t = new Date(store.lastSyncAt).toLocaleTimeString('zh-CN', { hour12: false })
    return `最近同步于 ${t} · ${mode}`
  }
  return `已绑定激活码 · ${mode}`
})

onMounted(() => {
  if (store.syncCode && !store.member.isMember) {
    store.loadMember()
  }
})
</script>
