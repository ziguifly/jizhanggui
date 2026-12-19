/**
 * 基掌柜 · Capacitor 安卓原生能力桥接（纯浏览器环境自动静默）
 */
const FALLBACK_APP_VERSION = '2.0.0'
const FALLBACK_APP_VERSION_CODE = 2

export function getAppVersion() {
  return (typeof window !== 'undefined' && window.JZG_APP_VERSION)
    ? String(window.JZG_APP_VERSION)
    : FALLBACK_APP_VERSION
}

export function getAppVersionCode() {
  const n = typeof window !== 'undefined' ? Number(window.JZG_APP_VERSION_CODE) : 0
  return Number.isFinite(n) && n > 0 ? n : FALLBACK_APP_VERSION_CODE
}

const APP_VERSION = getAppVersion()
const APP_VERSION_CODE = getAppVersionCode()

function getCap() {
  return typeof window !== 'undefined' && window.Capacitor ? window.Capacitor : null
}

export function isNativeApp() {
  const cap = getCap()
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform())
}

function getPlugin(name) {
  const cap = getCap()
  return cap && cap.Plugins ? cap.Plugins[name] : null
}

export function syncNativeStatusBar(mode) {
  if (!isNativeApp()) return
  const StatusBar = getPlugin('StatusBar')
  if (!StatusBar) return
  const isDark = mode === 'dark'
  try {
    StatusBar.setBackgroundColor?.({ color: isDark ? '#090e1a' : '#f6f8fc' })
    StatusBar.setStyle?.({ style: isDark ? 'DARK' : 'LIGHT' })
  } catch (e) {}
}

export async function exportNativeTextFile(filename, content) {
  if (!isNativeApp()) return false
  const Filesystem = getPlugin('Filesystem')
  const Share = getPlugin('Share')
  if (!Filesystem || !Share) return false
  try {
    const writeRes = await Filesystem.writeFile({
      path: filename,
      data: '\uFEFF' + content,
      directory: 'CACHE',
      encoding: 'utf8',
    })
    await Share.share({
      title: filename,
      text: '基掌柜持仓明细导出',
      url: writeRes.uri,
      dialogTitle: '保存或分享 CSV 文件',
    })
    return true
  } catch (e) {
    return false
  }
}

export function setupNativeBridge(router, showToast, onUpdateAvailable) {
  if (!isNativeApp()) return
  document.documentElement.classList.add('is-native-app')

  const CapApp = getPlugin('App')
  if (CapApp && typeof CapApp.addListener === 'function') {
    let lastBackAt = 0
    CapApp.addListener('backButton', () => {
      // 1. 若有打开的弹层先关闭
      const openModal = document.querySelector('.modal-mask.show')
      if (openModal) {
        window.dispatchEvent(new CustomEvent('jzg:close-modals'))
        return
      }
      // 2. 二级页正常回退；其他一级 Tab（体检/我的）直接回「自选」主 Tab
      const cur = router.currentRoute.value
      if (cur.meta?.isSubPage) {
        if (window.history.length > 1) router.back()
        else router.replace('/mine')
        return
      }
      if (cur.path !== '/app') {
        router.replace('/app')
        return
      }
      // 3. 工作台根页 2 秒内双击退出
      const now = Date.now()
      if (now - lastBackAt < 2000) {
        CapApp.exitApp?.()
      } else {
        lastBackAt = now
        showToast?.('再按一次退出基掌柜')
      }
    })
  }

  // 静默检查更新（优先走动态 /api/app-version，失败兜底静态 /app-version.json）
  const base = (window.JZG_API_BASE || '').replace(/\/$/, '')
  if (base && !base.includes('localhost')) {
    setTimeout(async () => {
      try {
        let res = await fetch(base + '/api/app-version', { cache: 'no-store' })
        if (!res.ok) res = await fetch(base + '/app-version.json', { cache: 'no-store' })
        if (!res.ok) return
        const info = await res.json()
        const curCode = getAppVersionCode()
        if (!info || Number(info.versionCode) <= curCode || !info.downloadUrl) return
        if (typeof onUpdateAvailable === 'function') {
          onUpdateAvailable(info)
        } else {
          showToast?.(`发现新版本 v${info.version}：${info.notes || '优化体验'}`, {
            duration: 8000,
            actionText: '立即下载',
            onAction: () => window.open(info.downloadUrl, '_blank'),
          })
        }
      } catch (e) {}
    }, 2500)
  }
}

export { APP_VERSION, APP_VERSION_CODE }
