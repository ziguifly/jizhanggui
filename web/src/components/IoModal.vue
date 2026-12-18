<template>
  <div class="modal-mask" :class="{ show: store.ioModalOpen }" @click.self="close">
    <div class="modal">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>导入 / 导出数据</h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="io-block">
          <h3>导出 CSV（会员）</h3>
          <p class="modal-hint" style="margin-top:4px;">导出当前全部自选、所属平台、标签、持有份额、成本价、估算盈亏，可直接用 Excel 打开。</p>
          <button class="btn-primary btn-sm" type="button" style="margin-top:10px;" @click="store.exportCSV()">
            {{ store.member.isMember ? '导出 CSV 文件' : '导出 CSV（会员专享）' }}
          </button>
        </div>
        <hr class="modal-divider">
        <div class="io-block">
          <h3>本地批量导入（免费 · 仅存本机）</h3>
          <p class="modal-hint" style="margin-top:4px;">每行一条，支持仅代码，或 <code>代码,份额,成本,平台,标签</code>（平台可填：支付宝/天天基金/理财通/银行/其他）。</p>
          <textarea
            v-model="text"
            rows="5"
            class="import-textarea"
            placeholder="161725, 1000, 1.12, 支付宝, 白酒&#10;110022, 500, 3.20, 天天基金, 消费&#10;005827"
          ></textarea>
          <div class="io-file-row">
            <label class="btn-ghost btn-sm file-label">
              选择 CSV 文件
              <input type="file" accept=".csv,.txt" hidden @change="onImportFile">
            </label>
            <button class="btn-primary btn-sm" type="button" @click="submitImport">开始导入</button>
          </div>
          <div class="redeem-msg" :class="ok ? 'ok' : 'err'">{{ msg }}</div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-ghost" type="button" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useFundStore } from '../stores/fund'

const store = useFundStore()
const text = ref('')
const msg = ref('')
const ok = ref(true)

watch(() => store.ioModalOpen, (open) => {
  if (open) msg.value = ''
})

function close() {
  store.ioModalOpen = false
}

function onImportFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { text.value = String(reader.result || '') }
  reader.readAsText(file, 'utf-8')
  e.target.value = ''
}

function submitImport() {
  const res = store.importFromText(text.value)
  ok.value = res.ok
  msg.value = res.msg
  if (res.ok) text.value = ''
}
</script>
