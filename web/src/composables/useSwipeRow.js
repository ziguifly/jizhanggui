import { ref } from 'vue'

/** 移动端基金行左滑快捷操作 Composable */
export function useSwipeRow({ isMobile, isDisabled }) {
  const SWIPE_MAX = 136
  const swipedCode = ref('')
  const swipeActiveCode = ref('')
  const swipeOffset = ref(0)

  let startX = 0
  let startY = 0
  let baseOffset = 0
  let locked = false
  let moved = false

  function swipeRowStyle(code) {
    if (swipeActiveCode.value === code) return { transform: `translateX(${-swipeOffset.value}px)` }
    if (swipedCode.value === code) return { transform: `translateX(${-SWIPE_MAX}px)` }
    return {}
  }

  function onRowTouchStart(e, code) {
    if (!isMobile() || isDisabled()) return
    const t = e.touches?.[0]
    if (!t) return
    startX = t.clientX
    startY = t.clientY
    baseOffset = swipedCode.value === code ? SWIPE_MAX : 0
    locked = false
    moved = false
  }

  function onRowTouchMove(e, code) {
    if (!isMobile() || isDisabled()) return
    const t = e.touches?.[0]
    if (!t) return
    const dx = startX - t.clientX
    const dy = Math.abs(t.clientY - startY)
    if (!locked) {
      if (Math.abs(dx) < 10) return
      if (dy > Math.abs(dx) * 0.9) return
      locked = true
      swipeActiveCode.value = code
      if (swipedCode.value && swipedCode.value !== code) swipedCode.value = ''
    }
    if (e.cancelable) e.preventDefault()
    moved = true
    swipeOffset.value = Math.max(0, Math.min(SWIPE_MAX + 16, baseOffset + dx))
  }

  function onRowTouchEnd(code) {
    if (swipeActiveCode.value !== code) return
    swipedCode.value = swipeOffset.value >= 52 ? code : ''
    swipeActiveCode.value = ''
    swipeOffset.value = 0
  }

  function closeAnySwipe() {
    if (swipedCode.value) swipedCode.value = ''
  }

  function consumeSwipeMoved() {
    if (moved) {
      moved = false
      return true
    }
    return false
  }

  return {
    swipedCode,
    swipeActiveCode,
    swipeOffset,
    swipeRowStyle,
    onRowTouchStart,
    onRowTouchMove,
    onRowTouchEnd,
    closeAnySwipe,
    consumeSwipeMoved,
  }
}
