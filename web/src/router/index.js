import { createRouter, createWebHistory } from 'vue-router'

// 全路由按需懒加载：首屏主包体积大幅缩减，首屏渲染空闲后再静默预加载常用页面分包
const preloadWatch = () => import('../views/WatchView.vue')
const preloadDiagnose = () => import('../views/DiagnoseView.vue')
const preloadMine = () => import('../views/MineView.vue')
const preloadPricing = () => import('../views/PricingView.vue')
const preloadLegal = () => import('../views/LegalView.vue')

const routes = [
  { path: '/', name: 'home', component: () => import('../views/HomeView.vue'), meta: { title: '基掌柜 - 你的基金，一目了然', tab: 'home' } },
  { path: '/app', name: 'app', component: preloadWatch, meta: { title: '自选管理 - 基掌柜', tab: 'app', nativeChrome: true } },
  { path: '/diagnose', name: 'diagnose', component: preloadDiagnose, meta: { title: '组合穿透体检 - 基掌柜', tab: 'diagnose', nativeChrome: true } },
  { path: '/mine', name: 'mine', component: preloadMine, meta: { title: '我的 - 基掌柜', tab: 'mine', nativeChrome: true } },
  { path: '/pricing', name: 'pricing', component: preloadPricing, meta: { title: '会员权益 - 基掌柜', tab: 'pricing', subTitle: '会员方案', isSubPage: true } },
  { path: '/terms', name: 'terms', component: preloadLegal, props: { kind: 'terms' }, meta: { title: '用户协议 - 基掌柜', subTitle: '用户协议', isSubPage: true } },
  { path: '/privacy', name: 'privacy', component: preloadLegal, props: { kind: 'privacy' }, meta: { title: '隐私政策 - 基掌柜', subTitle: '隐私政策', isSubPage: true } },
  { path: '/disclaimer', name: 'disclaimer', component: preloadLegal, props: { kind: 'disclaimer' }, meta: { title: '免责声明 - 基掌柜', subTitle: '免责声明', isSubPage: true } },
  { path: '/:pathMatch(.*)*', redirect: '/app' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) {
      const el = document.querySelector(to.hash)
      if (el) return { el, behavior: 'smooth' }
    }
    return { top: 0 }
  },
})

// 兼容旧版带 #/ 书签，自动平滑重定向到无锚点路径
router.beforeEach((to) => {
  if (to.path === '/' && to.hash && to.hash.startsWith('#/')) {
    return to.hash.slice(1)
  }
})

// 追踪站内路由步数 + 后台页动态注入 noindex
export let siteNavSteps = 0

function syncRobotsMeta(noindex) {
  if (typeof document === 'undefined') return
  let meta = document.querySelector('meta[name="robots"]')
  if (noindex) {
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'robots')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', 'noindex, nofollow')
  } else if (meta) {
    meta.remove()
  }
}

router.afterEach((to, from) => {
  if (from.matched.length > 0) siteNavSteps += 1
  document.title = to.meta?.title || '基掌柜'
  syncRobotsMeta(Boolean(to.meta?.noindex))
  schedulePrefetch()
})

let prefetched = false
function schedulePrefetch() {
  if (prefetched || typeof window === 'undefined') return
  if (navigator.connection?.saveData) return
  prefetched = true
  const run = () => {
    // 优先静默预加载工作台与高频功能页
    preloadWatch().catch(() => {})
    preloadDiagnose().catch(() => {})
    preloadMine().catch(() => {})
    preloadPricing().catch(() => {})
    preloadLegal().catch(() => {})
  }
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: 2000 })
  } else {
    setTimeout(run, 800)
  }
}

export default router
