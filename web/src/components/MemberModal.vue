<template>
  <div class="modal-mask" :class="{ show: store.memberModalOpen }" @click.self="close">
    <div class="modal">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>会员中心</h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="member-status" :class="{ 'is-member': store.member.isMember }">
          <template v-if="store.memberQueryFailed">
            <strong style="color:var(--up);">⚠ 会员状态查询失败</strong><br>
            暂时无法连接服务器确认会员状态，请稍后重试。
          </template>
          <template v-else-if="store.member.isMember">
            <strong>✓ 会员已开通</strong><br>
            有效期至：{{ expireDate }}
            <span v-if="daysLeft <= 7 && daysLeft >= 0" style="color:var(--up);font-weight:600;">
              （剩余 {{ daysLeft }} 天到期）
            </span>
            <br>
            <span v-if="store.syncCode" style="font-size:12px;">
              云同步已开启 · 激活码 {{ store.syncCode.slice(0, 7) }}…
              <template v-if="lastSyncText"> · 上次同步 {{ lastSyncText }}</template>
              <button
                type="button"
                class="btn-ghost btn-sm"
                :disabled="syncingNow"
                style="margin-left:6px;padding:2px 8px;font-size:11px;"
                @click="manualSync"
              >
                {{ syncingNow ? '同步中…' : '立即同步' }}
              </button>
              <label class="sync-hold-toggle" style="display:flex;align-items:center;gap:8px;margin-top:10px;cursor:pointer;font-size:12px;">
                <input
                  type="checkbox"
                  :checked="store.syncHoldings"
                  style="width:15px;height:15px;accent-color:var(--brand);cursor:pointer;"
                  @change="store.toggleSyncHoldings($event.target.checked)"
                >
                <span>同步持仓份额与成本（本地 AES-256 加密后同步；关闭即清除云端密文）</span>
              </label>
              <div v-if="store.syncHoldings" style="margin-top:8px;">
                <button type="button" class="inline-link-btn" style="font-size:11.5px;" @click="e2eeOpen = !e2eeOpen">
                  {{ e2eeOpen ? '收起高级加密设置 ⌃' : (store.customSyncPassphrase ? '🔒 已启用自定义口令（零知识 E2EE）' : '高级：自定义加密口令（零知识 E2EE）⌄') }}
                </button>
                <div v-if="e2eeOpen" style="margin-top:6px;display:flex;gap:6px;align-items:center;">
                  <input
                    v-model="customPassInput"
                    type="password"
                    placeholder="留空则使用激活码默认加密"
                    style="flex:1;padding:6px 8px;font-size:12px;border-radius:7px;border:1px solid var(--line-strong);background:var(--surface);color:var(--ink);"
                  >
                  <button type="button" class="btn-ghost btn-sm" @click="saveCustomPass">保存口令</button>
                </div>
                <p v-if="e2eeOpen" style="margin:4px 0 0;font-size:11px;color:var(--ink-3);line-height:1.4;">
                  自定义口令永不上传服务器，遗忘将无法解密云端持仓；多台设备需填写相同口令。
                </p>
              </div>
            </span>
            <span v-else style="font-size:12px;">输入激活码即可开启多设备云同步</span>
          </template>
          <template v-else>
            <strong v-if="store.member.expired" style="color:var(--up);">⚠ 会员已过期</strong>
            <strong v-else>当前为免费版</strong><br>
            <template v-if="store.member.expired">
              续费兑换新激活码即可恢复 100 只上限、多设备云同步与完整穿透体检。<br>
            </template>
            免费版支持 10 只自选、盘中自算估值、多平台本地记账与基础体检。<br>
            <RouterLink to="/pricing" style="color:var(--brand);" @click="close">查看会员权益 →</RouterLink>
          </template>
        </div>

        <hr class="modal-divider">
        <label for="redeemCodeInput">{{ store.member.isMember ? '更换或绑定新激活码' : '已有激活码？输入兑换' }}</label>
        <input
          id="redeemCodeInput"
          ref="inputRef"
          v-model="codeInput"
          type="text"
          placeholder="JZG-XXXX-XXXX-XXXX"
          autocomplete="off"
          style="text-transform:uppercase;"
          @keydown.enter="onRedeem"
        >
        <p class="modal-hint">
          <template v-if="store.member.isMember">
            当前设备绑定新激活码后将直接切换为新码有效期（不与原激活码剩余天数叠加）。
          </template>
          <template v-else>
            会员解锁完整穿透体检、60 秒刷新、盘中实时盈亏计算、多设备云同步与 CSV 导出。
          </template>
          <RouterLink to="/pricing" style="color:var(--brand);" @click="close">了解会员权益</RouterLink>
        </p>
        <p class="modal-hint" style="margin-top:6px;">
          内测期可免费领体验码，开通、解绑或 7 天无理由退款请
          <button type="button" class="inline-link-btn" @click="openSupport">联系微信客服 →</button>
        </p>
        <div class="redeem-msg" :class="msgType">{{ msgText }}</div>
      </div>
      <div class="modal-foot">
        <button class="btn-ghost" type="button" @click="close">关闭</button>
        <button class="btn-primary" type="button" :disabled="submitting" @click="onRedeem">
          {{ submitting ? '兑换中…' : (store.member.isMember ? '更换' : '兑换') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useFundStore } from '../stores/fund'

const store = useFundStore()
const codeInput = ref('')
const msgText = ref('')
const msgType = ref('')
const submitting = ref(false)
const syncingNow = ref(false)
const inputRef = ref(null)
const e2eeOpen = ref(false)
const customPassInput = ref('')

const expireDate = computed(() => {
  if (!store.member.expiresAt) return '—'
  const d = new Date(store.member.expiresAt)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('zh-CN')
})

const daysLeft = computed(() => {
  if (!store.member.expiresAt) return 999
  return Math.ceil((store.member.expiresAt - Date.now()) / (24 * 60 * 60 * 1000))
})

const lastSyncText = computed(() => {
  if (!store.lastSyncAt) return ''
  return new Date(store.lastSyncAt).toLocaleTimeString('zh-CN', { hour12: false })
})

watch(() => store.memberModalOpen, (open) => {
  if (open) {
    msgText.value = ''
    msgType.value = ''
    e2eeOpen.value = false
    customPassInput.value = store.customSyncPassphrase || ''
    store.loadMember()
    nextTick(() => inputRef.value?.focus())
  }
})

async function saveCustomPass() {
  await store.setCustomSyncPassphrase(customPassInput.value)
  e2eeOpen.value = false
}

function close() {
  store.memberModalOpen = false
}

function openSupport() {
  store.memberModalOpen = false
  store.supportModalOpen = true
}

async function onRedeem() {
  if (submitting.value) return
  submitting.value = true
  msgText.value = '兑换中…'
  msgType.value = ''
  const res = await store.redeemCode(codeInput.value)
  submitting.value = false
  msgText.value = res.msg
  msgType.value = res.ok ? 'ok' : 'err'
  if (res.ok) codeInput.value = ''
}

async function manualSync() {
  if (syncingNow.value) return
  syncingNow.value = true
  // 先拉取合并（避免直接覆盖另一台设备的新增数据），再按需回写本地最新变动
  const pulled = await store.pullCloud(true)
  const pushed = pulled ? await store.pushCloud(false) : false
  syncingNow.value = false
  if (pulled && pushed) {
    msgText.value = ''
    msgType.value = ''
    store.showToast('云端数据已同步')
  } else {
    msgText.value = '同步失败，请检查网络后重试（改动已保存在本机）'
    msgType.value = 'err'
    store.showToast('云端同步失败，请稍后重试', { type: 'err' })
  }
}
</script>
