<template>
  <div class="modal-mask" :class="{ show: open }" @click.self="close">
    <div class="modal">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>添加基金</h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>
      <div class="modal-body">
        <label for="addFundInput">输入 6 位代码或基金名称搜索</label>
        <input
          id="addFundInput"
          ref="inputRef"
          v-model="query"
          type="text"
          maxlength="30"
          placeholder="如 161725、招商中证白酒、沪深300"
          autocomplete="off"
          @input="onSearchInput"
          @keydown.enter="onEnter"
        >
        <div v-if="searching || results.length > 0 || searchErr" class="search-results show">
          <div v-if="searching" class="search-empty">搜索中…</div>
          <div v-else-if="searchErr" class="search-empty">{{ searchErr }}</div>
          <button
            v-for="item in results"
            :key="item.code"
            type="button"
            class="search-item"
            @click="submitAdd(item.code)"
          >
            <strong>{{ item.name }}</strong>
            <span>{{ item.code }} · {{ item.type }}</span>
          </button>
        </div>

        <label style="margin-top:14px;">所属平台（可选，方便分组）</label>
        <PlatformPicker v-model="platform" />

        <p class="modal-hint">
          {{
            store.member.isMember && store.syncCode
              ? '已开启多端云同步：基金代码、标签与平台会同步至云端。'
              : '自选与持仓仅保存在你的浏览器本地，免费版不会上传服务器。'
          }}
        </p>
        <div class="modal-quick">
          <span>示例基金（仅作演示）：</span>
          <button type="button" class="chip" @click="submitAdd('161725')">161725 白酒</button>
          <button type="button" class="chip" @click="submitAdd('110022')">110022 消费</button>
          <button type="button" class="chip" @click="submitAdd('005827')">005827 蓝筹</button>
          <button type="button" class="chip" @click="submitAdd('000311')">000311 沪深300</button>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-ghost" type="button" @click="close">取消</button>
        <button class="btn-primary" type="button" :disabled="submitting" @click="submitAdd(query)">
          {{ submitting ? '验证中…' : '按代码添加' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { useFundStore } from '../stores/fund'
import { apiGet, ensureSession, friendlyError } from '../utils/api'
import PlatformPicker from './PlatformPicker.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  defaultPlatform: { type: String, default: '' },
})
const emit = defineEmits(['close'])

const store = useFundStore()
const inputRef = ref(null)
const query = ref('')
const platform = ref('')
const searching = ref(false)
const searchErr = ref('')
const results = ref([])
const submitting = ref(false)

let searchTimer = null
let searchSeq = 0
let searchAbort = null
const searchCache = new Map()

function abortPendingSearch() {
  clearTimeout(searchTimer)
  searchTimer = null
  if (searchAbort) {
    searchAbort.abort()
    searchAbort = null
  }
  searchSeq += 1
}

watch(
  () => props.open,
  (isOpen) => {
    abortPendingSearch()
    if (!isOpen) return
    query.value = ''
    results.value = []
    searchErr.value = ''
    searching.value = false
    platform.value = props.defaultPlatform || ''
    ensureSession().catch(() => {})
    nextTick(() => inputRef.value?.focus())
  }
)

function onSearchInput() {
  const q = query.value.trim()
  abortPendingSearch()
  if (!q || q.length < 2 || (/^\d+$/.test(q) && q.length < 6)) {
    results.value = []
    searchErr.value = ''
    searching.value = false
    return
  }
  if (searchCache.has(q)) {
    const cached = searchCache.get(q)
    results.value = cached
    searchErr.value = cached.length === 0 ? '未找到匹配基金，可直接输入 6 位代码添加' : ''
    searching.value = false
    return
  }
  const seq = searchSeq
  const delay = /^\d{6}$/.test(q) ? 150 : 380
  searching.value = true
  searchErr.value = ''
  searchTimer = setTimeout(async () => {
    try {
      await ensureSession()
    } catch (e) {
      if (seq !== searchSeq) return
      results.value = []
      searchErr.value = friendlyError(e)
      searching.value = false
      return
    }
    if (seq !== searchSeq || q !== query.value.trim()) return

    const controller = new AbortController()
    searchAbort = controller
    try {
      const list = await apiGet('/api/search?q=' + encodeURIComponent(q), false, false, controller.signal)
      if (seq !== searchSeq) return
      const cleanList = Array.isArray(list) ? list : []
      if (searchCache.size > 50) {
        const firstKey = searchCache.keys().next().value
        if (firstKey) searchCache.delete(firstKey)
      }
      searchCache.set(q, cleanList)
      results.value = cleanList
      if (cleanList.length === 0) searchErr.value = '未找到匹配基金，可直接输入 6 位代码添加'
    } catch (e) {
      if (seq !== searchSeq || e?.name === 'AbortError') return
      results.value = []
      searchErr.value = friendlyError(e)
    } finally {
      if (searchAbort === controller) searchAbort = null
      if (seq === searchSeq) searching.value = false
    }
  }, delay)
}

function onEnter() {
  const val = query.value.trim()
  if (/^\d{6}$/.test(val)) submitAdd(val)
  else if (results.value.length > 0) submitAdd(results.value[0].code)
  else submitAdd(val)
}

async function submitAdd(code) {
  if (submitting.value) return
  submitting.value = true
  const ok = await store.addFund(code, platform.value)
  submitting.value = false
  if (ok) emit('close')
}

function close() {
  emit('close')
}

onBeforeUnmount(abortPendingSearch)
</script>
