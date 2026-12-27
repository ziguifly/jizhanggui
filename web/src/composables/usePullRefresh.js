import { ref } from 'vue'

/** 移动端原生下拉刷新 Composable */
export function usePullRefresh({ isMobile, isBlocked, onRefresh }) {
  const ptrDist = ref(0)
  const ptrRefreshing = ref(false)
  let startY = 0
  let startX = 0
  let tracking = false

  function onPtrStart(e) {
    if (!isMobile() || ptrRefreshing.value || window.scrollY > 2 || isBlocked()) return
    const t = e.touches?.[0]
    if (!t) return
    startY = t.clientY
    startX = t.clientX
    tracking = true
  }

  function onPtrMove(e) {
    if (!tracking || ptrRefreshing.value) return
    const t = e.touches?.[0]
    if (!t) return
    const dy = t.clientY - startY
    const dx = Math.abs(t.clientX - startX)
    if (dy <= 0 || dx > dy) {
      if (ptrDist.value === 0) tracking = false
      return
    }
    if (window.scrollY <= 2) {
      ptrDist.value = Math.min(80, Math.round(dy * 0.42))
      if (ptrDist.value > 8 && e.cancelable) e.preventDefault()
    }
  }

  async function onPtrEnd() {
    if (!tracking) return
    tracking = false
    if (ptrDist.value >= 52) {
      ptrRefreshing.value = true
      ptrDist.value = 44
      try {
        await onRefresh()
      } finally {
        setTimeout(() => {
          ptrRefreshing.value = false
          ptrDist.value = 0
        }, 280)
      }
    } else {
      ptrDist.value = 0
    }
  }

  return { ptrDist, ptrRefreshing, onPtrStart, onPtrMove, onPtrEnd }
}
