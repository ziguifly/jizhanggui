<template>
  <div class="cselect" :class="{ open }" ref="rootRef">
    <button
      type="button"
      class="cselect-trigger"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click.stop="open = !open"
    >
      <span class="cselect-label">{{ currentLabel }}</span>
      <span class="cselect-arrow" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
          <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
    </button>
    <div class="cselect-menu" role="listbox">
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        class="cselect-opt"
        :class="{ active: opt.value === modelValue }"
        @click.stop="select(opt.value)"
      >
        <span class="cselect-opt-left">
          <span v-if="opt.dot" class="plat-pill-dot" :style="{ background: opt.dot }"></span>
          <span>{{ opt.label }}</span>
        </span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  options: { type: Array, required: true },
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const rootRef = ref(null)

const currentLabel = computed(() => {
  const hit = props.options.find((o) => o.value === props.modelValue)
  return hit ? hit.label : (props.options[0]?.label || '')
})

function select(val) {
  emit('update:modelValue', val)
  open.value = false
}

function onDocClick(e) {
  if (open.value && rootRef.value && !rootRef.value.contains(e.target)) {
    open.value = false
  }
}
function onKeyDown(e) {
  if (e.key === 'Escape') open.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeyDown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeyDown)
})
</script>
