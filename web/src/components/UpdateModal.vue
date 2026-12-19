<template>
  <div class="modal-mask" :class="{ show: Boolean(store.updateInfo) }" @click.self="close">
    <div v-if="store.updateInfo" class="modal" style="max-width:400px;">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>发现新版本 v{{ store.updateInfo.version }}</h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>
      <div class="modal-body">
        <p class="upd-meta">
          当前版本：v{{ curVersion }} → 最新版本：<strong>v{{ store.updateInfo.version }}</strong>
        </p>
        <p class="upd-notes">{{ store.updateInfo.notes || '优化使用体验与修复已知问题。' }}</p>
        <p class="upd-tip">
          提示：点击后将在系统浏览器中下载新版 APK，<strong>请直接覆盖安装</strong>（勿先卸载），以完整保留本机持仓数据。
        </p>
      </div>
      <div class="modal-foot">
        <button class="btn-ghost" type="button" @click="close">稍后再说</button>
        <button class="btn-primary" type="button" @click="download">立即下载更新</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useFundStore } from '../stores/fund'
import { getAppVersion } from '../utils/native'

const store = useFundStore()
const curVersion = getAppVersion()

function close() {
  store.updateInfo = null
}

function download() {
  const url = store.updateInfo?.downloadUrl
  if (url) window.open(url, '_blank', 'noopener')
  close()
}
</script>

<style scoped>
.upd-meta {
  font-size: 13px;
  color: var(--ink-2);
  margin: 0 0 10px;
}
.upd-meta strong {
  color: var(--brand);
}
.upd-notes {
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--ink);
  background: var(--surface-2);
  padding: 10px 12px;
  border-radius: 10px;
  margin: 0 0 10px;
}
.upd-tip {
  font-size: 12px;
  line-height: 1.65;
  color: var(--ink-2);
  margin: 0;
}
</style>
