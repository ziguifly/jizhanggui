<template>
  <section class="index-strip">
    <template v-if="store.indices.length > 0">
      <div v-for="i in store.indices" :key="i.code" class="index-item">
        <div class="index-left">
          <span class="index-name">{{ i.name }}</span>
          <span class="index-val">{{ fmt(i.current, 2) }}</span>
        </div>
        <span class="index-chg" :class="cls(i.changeRate)">{{ pct(i.changeRate) }}</span>
      </div>
    </template>
    <div v-else class="index-loading" :style="store.indexError ? { color: 'var(--up)' } : {}">
      {{ store.indexError ? `大盘行情暂不可用（${store.indexError}），不影响自选列表` : '行情加载中…' }}
    </div>
  </section>
</template>

<script setup>
import { useFundStore } from '../stores/fund'
import { fmt, pct, cls } from '../utils/api'

const store = useFundStore()
</script>
