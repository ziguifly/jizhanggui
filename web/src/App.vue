<template>
  <header class="site-header">
    <div class="container nav-inner">
      <RouterLink class="brand" to="/">
        <img class="brand-logo" src="/assets/logo.png" alt="基掌柜">
        <span class="brand-name">基掌柜</span>
      </RouterLink>

      <!-- 桌面端顶栏胶囊导航（移动端隐藏，由底部原生 Tab 栏接管） -->
      <nav class="nav-links desktop-nav" aria-label="主导航">
        <RouterLink to="/" :class="{ active: activeTab === 'home' }">
          <span>首页</span>
        </RouterLink>
        <RouterLink to="/app" :class="{ active: activeTab === 'app' || activeTab === 'diagnose' }">
          <span>自选管理</span>
        </RouterLink>
        <RouterLink to="/pricing" :class="{ active: activeTab === 'pricing' || activeTab === 'mine' }">
          <span>会员</span>
        </RouterLink>
        <button type="button" class="nav-link-btn" @click="store.supportModalOpen = true">
          <span>客服</span>
        </button>
      </nav>

      <div class="nav-right-group">
        <button
          v-if="route.path === '/'"
          type="button"
          class="nav-support-mobile"
          title="联系客服 / 领内测码"
          @click="store.supportModalOpen = true"
        >
          客服
        </button>
        <button
          class="theme-toggle"
          type="button"
          title="切换浅色 / 暗夜模式"
          aria-label="切换主题"
          @click="store.toggleTheme()"
        >
          {{ store.theme === 'dark' ? '☀' : '☾' }}
        </button>
        <button
          v-if="route.path === '/app' || route.path === '/diagnose'"
          class="nav-cta"
          type="button"
          @click="store.memberModalOpen = true"
        >
          {{ memberBtnLabel }}
        </button>
        <RouterLink v-else to="/app" class="nav-cta">进入自选</RouterLink>
      </div>

      <!-- 移动端二级页面专用原生返回导航栏（桌面端自动隐藏） -->
      <div class="mobile-subbar">
        <button type="button" class="subbar-back" aria-label="返回" @click="goBack">‹ 返回</button>
        <span class="subbar-title">{{ route.meta?.subTitle || '' }}</span>
        <span></span>
      </div>
    </div>
  </header>

  <!-- 移动端原生底部 Tab 栏（3 个核心功能 Tab：自选 / 体检 / 我的；二级页自动隐藏） -->
  <nav class="mobile-tabbar" aria-label="底部导航">
    <RouterLink to="/app" :class="{ active: activeTab === 'app' }">
      <svg class="nav-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 3v18h18" />
        <path d="M7 15l4-4 4 3 5-6" />
      </svg>
      <span>自选</span>
    </RouterLink>
    <RouterLink to="/diagnose" :class="{ active: activeTab === 'diagnose' }">
      <svg class="nav-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3v9l6.5 3.8" />
      </svg>
      <span>体检</span>
    </RouterLink>
    <RouterLink to="/mine" :class="{ active: activeTab === 'mine' }">
      <svg class="nav-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
      </svg>
      <span>我的</span>
    </RouterLink>
  </nav>

  <RouterView v-slot="{ Component }">
    <Transition name="page-fade" mode="out-in">
      <component :is="Component" :key="route.fullPath" />
    </Transition>
  </RouterView>

  <!-- 桌面端全站页脚（移动端仅官网首页展示，App 核心页与二级页自动隐藏） -->
  <footer class="site-footer">
    <div class="container footer-inner">
      <RouterLink class="brand" to="/">
        <img class="brand-logo small" src="/assets/logo.png" alt="基掌柜">
        <span class="brand-name">基掌柜</span>
      </RouterLink>
      <div class="footer-links">
        <button type="button" class="footer-link-btn" @click="store.supportModalOpen = true">联系客服 / 领内测码</button>
        <RouterLink to="/terms">用户协议</RouterLink>
        <RouterLink to="/privacy">隐私政策</RouterLink>
        <RouterLink to="/disclaimer">免责声明</RouterLink>
      </div>
      <p class="disclaimer">估算值仅供参考，以官方净值为准，不构成投资建议。基金有风险，投资需谨慎。</p>
      <p class="copyright">© {{ year }} 基掌柜</p>
    </div>
  </footer>

  <!-- 全局弹层：会员中心 + 导入导出 + 微信客服 + 版本更新 + 收益日历 -->
  <MemberModal />
  <IoModal />
  <SupportModal />
  <UpdateModal />
  <ProfitCalendar />

  <!-- 全局非阻塞 Toast -->
  <div class="toast-wrap" aria-live="polite">
    <div v-for="t in store.toasts" :key="t.id" class="toast" :class="{ err: t.type === 'err' }">
      <span>{{ t.msg }}</span>
      <button v-if="t.actionText" type="button" @click="onToastAction(t)">{{ t.actionText }}</button>
    </div>
  </div>

  <!-- 移动端分场景「添加到桌面」轻引导条（原生 App 内自动隐藏） -->
  <div v-if="pwaBar.show" class="pwa-bar">
    <img class="pwa-bar-icon" src="/assets/logo.png" alt="基掌柜">
    <div class="pwa-bar-text">
      <strong>{{ pwaBar.title }}</strong>
      <span>{{ pwaBar.desc }}</span>
    </div>
    <button v-if="pwaBar.actionText" type="button" class="pwa-bar-btn" @click="triggerPwaInstall">
      {{ pwaBar.actionText }}
    </button>
    <button type="button" class="pwa-bar-close" aria-label="关闭" @click="dismissPwa">×</button>
  </div>
</template>

<script setup>
import { reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFundStore } from './stores/fund'
import { siteNavSteps } from './router'
import { isNativeApp, setupNativeBridge } from './utils/native'
import MemberModal from './components/MemberModal.vue'
import IoModal from './components/IoModal.vue'
import SupportModal from './components/SupportModal.vue'
import UpdateModal from './components/UpdateModal.vue'
import ProfitCalendar from './components/ProfitCalendar.vue'

const route = useRoute()
const router = useRouter()
const store = useFundStore()
const year = new Date().getFullYear()

const activeTab = computed(() => route.meta?.tab || '')

const memberBtnLabel = computed(() => {
  if (store.memberQueryFailed) return '会员(离线)'
  if (store.member.isMember) return '✓ 会员'
  if (store.member.expired) return '会员已过期'
  return '会员中心'
})

const WORKSPACE_ROUTES = new Set(['/app', '/diagnose', '/mine'])
let workspaceBooted = false
let lastVisibleRefreshAt = 0

function bootWorkspaceIfNeeded(path) {
  if (workspaceBooted || !WORKSPACE_ROUTES.has(path)) return
  workspaceBooted = true
  lastVisibleRefreshAt = Date.now()
  if (store.syncCode) {
    store.loadMember().then((ok) => {
      if (ok && store.member.isMember && store.syncCode) store.pullCloud(false)
      store.restartAutoRefresh()
    })
  }
  store.refreshAll()
  store.restartAutoRefresh()
}

// 同步 body 页面标记 + 仅进入工具页时才按需初始化数据与 Turnstile（官网首页零接口阻塞）
watch(
  () => route.path,
  (p) => {
    const page = route.meta?.isSubPage
      ? (p === '/pricing' ? 'pricing' : 'legal')
      : (route.meta?.tab || 'home')
    document.body.setAttribute('data-current-page', page)
    document.body.classList.toggle('in-subview', Boolean(route.meta?.isSubPage))
    document.body.classList.toggle('native-chrome', Boolean(route.meta?.nativeChrome))
    bootWorkspaceIfNeeded(p)
  },
  { immediate: true }
)

function goBack() {
  if (siteNavSteps > 0) {
    router.back()
  } else {
    router.push('/mine')
  }
}

function onToastAction(t) {
  if (typeof t.onAction === 'function') t.onAction()
  store.removeToast(t.id)
}

// 移动端分场景 PWA 安装引导
const pwaBar = reactive({ show: false, title: '', desc: '', actionText: '' })
let deferredPrompt = null

function dismissPwa() {
  pwaBar.show = false
  try { localStorage.setItem('jzg_pwa_dismiss_at', String(Date.now())) } catch (e) {}
}

function triggerPwaInstall() {
  if (!deferredPrompt) return
  deferredPrompt.prompt()
  deferredPrompt.userChoice.finally(() => {
    deferredPrompt = null
    dismissPwa()
  })
}

function initPwaGuide() {
  if (isNativeApp()) return
  const isMobile = /Android|iPhone|iPad|iPod|HarmonyOS/i.test(navigator.userAgent)
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  if (!isMobile || isStandalone) return
  try {
    const last = Number(localStorage.getItem('jzg_pwa_dismiss_at') || 0)
    if (last && Date.now() - last < 30 * 24 * 60 * 60 * 1000) return
  } catch (e) {}

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e
    pwaBar.title = '把基掌柜放到桌面'
    pwaBar.desc = '免下载安装包，全屏打开像 App 一样快'
    pwaBar.actionText = '一键添加'
    pwaBar.show = true
  })

  setTimeout(() => {
    if (deferredPrompt || pwaBar.show) return
    const ua = navigator.userAgent
    if (/MicroMessenger|QQ\//i.test(ua)) {
      pwaBar.title = '像 App 一样全屏打开'
      pwaBar.desc = '点右上角 ··· →「在浏览器中打开」，即可添加到手机桌面'
      pwaBar.actionText = ''
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
      pwaBar.title = '添加到 iPhone 主屏幕'
      pwaBar.desc = '点 Safari 底部分享图标 ↑ →「添加到主屏幕」，全屏无地址栏'
      pwaBar.actionText = ''
    } else {
      pwaBar.title = '放到手机桌面快捷打开'
      pwaBar.desc = '点浏览器菜单 →「添加到桌面 / 主屏幕」，无需安装包'
      pwaBar.actionText = ''
    }
    pwaBar.show = true
  }, 1500)
}

onMounted(() => {
  store.applyTheme(store.theme)
  setupNativeBridge(
    router,
    (m, o) => store.showToast(m, o),
    (info) => { store.updateInfo = info }
  )
  initPwaGuide()
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      store.memberModalOpen = false
      store.ioModalOpen = false
      store.supportModalOpen = false
      store.profitCalendarOpen = false
      store.updateInfo = null
      window.dispatchEvent(new CustomEvent('jzg:close-modals'))
    }
  })
  window.addEventListener('jzg:close-modals', () => {
    store.memberModalOpen = false
    store.ioModalOpen = false
    store.supportModalOpen = false
    store.profitCalendarOpen = false
    store.updateInfo = null
  })
  bootWorkspaceIfNeeded(route.path)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && workspaceBooted && WORKSPACE_ROUTES.has(route.path)) {
      const now = Date.now()
      if (now - lastVisibleRefreshAt >= 30 * 1000) {
        lastVisibleRefreshAt = now
        store.refreshAll()
        // 切回前台时顺带校验会员状态：吊销 / 解绑 / 到期后最迟下次回到前台即同步
        if (store.syncCode || store.member.isMember) store.loadMember()
      }
    }
  })
})
</script>
