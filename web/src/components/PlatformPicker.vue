<template>
  <div class="plat-picker" role="radiogroup" aria-label="所属平台">
    <button
      v-for="p in options"
      :key="p.key"
      type="button"
      class="plat-pill"
      :class="{ active: modelValue === p.key }"
      role="radio"
      :aria-checked="modelValue === p.key"
      @click="$emit('update:modelValue', p.key)"
    >
      <span class="plat-pill-dot" :style="{ background: p.clr }"></span>
      <span>{{ p.name }}</span>
    </button>
  </div>
</template>

<script setup>
import { PLATFORMS } from '../stores/fund'

defineProps({
  modelValue: { type: String, default: '' },
})
defineEmits(['update:modelValue'])

const options = [{ key: '', name: '未分组', clr: '#94a3b8' }, ...PLATFORMS]
</script>
