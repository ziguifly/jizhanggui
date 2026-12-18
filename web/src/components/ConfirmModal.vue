<template>
  <div class="modal-mask" :class="{ show: open }" @click.self="!loading && emit('cancel')">
    <div class="modal confirm-modal" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2 :id="titleId">{{ title }}</h2>
        <button class="modal-close" type="button" :disabled="loading" @click="emit('cancel')">×</button>
      </div>
      <div class="modal-body">
        <p class="confirm-msg">{{ message }}</p>
        <p v-if="hint" class="modal-hint" style="margin-top: 8px;">{{ hint }}</p>
      </div>
      <div class="modal-foot">
        <button class="btn-ghost" type="button" :disabled="loading" @click="emit('cancel')">
          {{ cancelText }}
        </button>
        <button
          :class="danger ? 'btn-danger' : 'btn-primary'"
          type="button"
          :disabled="loading"
          @click="emit('confirm')"
        >
          {{ loading ? '处理中…' : confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { watch, onBeforeUnmount } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '请确认' },
  message: { type: String, default: '' },
  hint: { type: String, default: '' },
  confirmText: { type: String, default: '确定' },
  cancelText: { type: String, default: '取消' },
  danger: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
})

const emit = defineEmits(['confirm', 'cancel'])
const titleId = 'confirm-modal-title'

function onKeydown(e) {
  if (e.key === 'Escape' && props.open && !props.loading) {
    emit('cancel')
  }
}

watch(
  () => props.open,
  (val) => {
    if (val) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.confirm-modal {
  max-width: 420px;
}
.confirm-msg {
  font-size: 14px;
  line-height: 1.7;
  color: var(--ink-2);
  margin: 0;
  word-break: break-word;
}
</style>
