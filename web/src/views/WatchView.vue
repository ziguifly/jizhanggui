<template>
  <main
    class="app-main"
    @touchstart.passive="onPtrStart"
    @touchmove="onPtrMove"
    @touchend="onPtrEnd"
    @click="closeAnySwipe"
  >
    <!-- 移动端原生下拉刷新指示器 -->
    <div
      class="ptr-indicator"
      :class="{ active: ptrDist > 6 || ptrRefreshing, ready: ptrDist >= 52 }"
      :style="{ height: (ptrRefreshing ? 44 : ptrDist) + 'px' }"
      aria-hidden="true"
    >
      <span class="ptr-spinner" :class="{ spin: ptrRefreshing }"></span>
      <span>{{ ptrRefreshing ? '正在刷新行情…' : (ptrDist >= 52 ? '松开立即刷新' : '下拉刷新行情') }}</span>
    </div>

    <!-- 移动端原生极简吸顶顶栏（桌面端隐藏） -->
    <header class="m-appbar">
      <div class="m-appbar-left">
        <span class="m-appbar-title">自选</span>
        <span class="m-status-pill" :class="{ err: store.statusIsError, live: hasRealtimeFund }">
          <i class="m-status-dot"></i>
          <span>{{ mobileStatusShort }}</span>
        </span>
      </div>
      <div class="m-appbar-actions">
        <button
          type="button"
          class="m-icon-btn"
          :class="{ active: mSearchOpen || !!store.keyword }"
          aria-label="筛选基金"
          @click="toggleMobileSearch"
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </button>
        <button type="button" class="m-icon-btn" aria-label="添加基金" @click="openAddModal">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button type="button" class="m-icon-btn" aria-label="更多操作" @click="moreSheetOpen = true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
      </div>
    </header>

    <div class="container">
      <!-- 桌面端顶部：标题 + 工具操作（移动端由 .m-appbar 取代） -->
      <section class="app-head desktop-only-head">
        <div>
          <h1>我的自选</h1>
          <p class="app-sub" :style="store.statusIsError ? { color: 'var(--up)' } : {}">{{ store.statusText }}</p>
        </div>
        <div class="app-head-actions">
          <button class="btn-accent" type="button" @click="goDiagnose()">穿透体检</button>
          <button class="btn-ghost" type="button" @click="store.ioModalOpen = true">导入 / 导出</button>
          <button class="btn-ghost" type="button" :disabled="store.loading" @click="store.refreshAll()">
            {{ store.loading ? '刷新中…' : '刷新' }}
          </button>
          <button class="btn-primary" type="button" @click="openAddModal">+ 添加基金</button>
        </div>
      </section>

      <!-- 全局降级 / 错误横幅 -->
      <div v-for="(b, key) in store.banners" :key="key" class="app-banner" :class="b.type || 'warn'">
        <span>⚠ {{ b.msg }}</span>
        <button v-if="b.retry" type="button" @click="store.refreshAll()">立即重试</button>
      </div>

      <!-- 曜石资产概览仪表盘 -->
      <section class="overview-card">
        <div class="ov-item">
          <span class="ov-label">自选 / 持仓</span>
          <strong class="ov-value">
            {{ store.items.length }}<small class="ov-limit"> / {{ store.limit }}</small>
          </strong>
          <span class="ov-sub">{{ store.holdCount }} 只已记持仓</span>
        </div>
        <div class="ov-item">
          <span class="ov-label">持仓总市值<em class="ov-local-tag">本机</em></span>
          <strong class="ov-value">{{ totals.hasHold ? '¥' + fmtMoney(totals.totalMv) : '--' }}</strong>
          <span class="ov-sub">
            <template v-if="totals.hasHold">
              今日估算：<span :class="cls(totals.totalDayPnl)">{{ totals.totalDayPnl >= 0 ? '+' : '' }}{{ totals.totalDayPnl.toFixed(2) }}</span>
            </template>
            <template v-else><span class="desktop-only-text">点行内「记持仓」记录本地持仓</span><span class="mobile-only-text">左滑或点击基金记持仓</span></template>
          </span>
        </div>
        <div class="ov-item">
          <span class="ov-label">累计持仓盈亏</span>
          <strong class="ov-value" :class="totals.hasHold ? cls(totals.totalPnl) : ''">
            {{ totals.hasHold ? (totals.totalPnl >= 0 ? '+' : '') + totals.totalPnl.toFixed(2) : '--' }}
          </strong>
          <span class="ov-sub">
            <template v-if="totals.hasHold">
              收益率：<span :class="cls(totals.totalRate)">{{ pct(totals.totalRate) }}</span>
            </template>
            <template v-else>份额与金额仅存本机</template>
          </span>
        </div>
        <div class="ov-item">
          <span class="ov-label">自选均涨跌</span>
          <strong class="ov-value" :class="store.avgChangeRate !== null ? cls(store.avgChangeRate) : ''">
            {{ store.avgChangeRate !== null ? pct(store.avgChangeRate) : '--' }}
          </strong>
          <span class="ov-sub">{{ store.latestTime !== '--' ? '更新 ' + store.latestTime : '--' }}</span>
        </div>
      </section>

      <!-- 大盘指数条 -->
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

      <!-- 移动端展开式搜索框（仅点顶栏 🔍 或有关键词时出现） -->
      <div v-if="mSearchOpen || store.keyword" class="m-search-drawer">
        <div class="search-box">
          <span class="search-ico" aria-hidden="true">⌕</span>
          <input
            ref="mSearchInputRef"
            v-model="store.keyword"
            class="tool-search"
            type="text"
            placeholder="筛选代码 / 名称 / 标签…"
            autocomplete="off"
          >
          <button
            v-if="store.keyword"
            class="search-clear"
            type="button"
            aria-label="清空搜索"
            @click="store.keyword = ''"
          >
            ×
          </button>
        </div>
        <button type="button" class="m-search-cancel" @click="closeMobileSearch">取消</button>
      </div>

      <!-- 移动端轻量单行筛选栏（桌面端隐藏） -->
      <section class="m-filter-bar">
        <div class="platform-tabs" role="tablist" aria-label="按平台筛选">
          <button
            v-for="t in platformTabList"
            :key="t.key"
            type="button"
            class="ptab"
            :class="{ active: store.platformFilter === t.key }"
            @click="store.platformFilter = t.key"
          >
            <span v-if="t.clr" class="ptab-dot" :style="{ background: t.clr }"></span>
            <span>{{ t.name }}</span>
            <span class="ptab-cnt">{{ t.count }}</span>
          </button>
        </div>
        <button type="button" class="m-sort-trigger" :class="{ active: store.sortBy !== 'manual' }" @click="sortSheetOpen = true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18M6 12h12M10 18h4" />
          </svg>
          <span>{{ currentSortShort }}</span>
        </button>
      </section>

      <!-- 桌面端工作台工具栏（移动端隐藏） -->
      <section class="toolbar desktop-only-toolbar">
        <div class="platform-tabs" role="tablist" aria-label="按平台筛选">
          <button
            v-for="t in platformTabList"
            :key="t.key"
            type="button"
            class="ptab"
            :class="{ active: store.platformFilter === t.key }"
            @click="store.platformFilter = t.key"
          >
            <span v-if="t.clr" class="ptab-dot" :style="{ background: t.clr }"></span>
            <span>{{ t.name }}</span>
            <span class="ptab-cnt">{{ t.count }}</span>
          </button>
        </div>

        <div class="toolbar-controls">
          <div class="search-box">
            <span class="search-ico" aria-hidden="true">⌕</span>
            <input
              v-model="store.keyword"
              class="tool-search"
              type="text"
              placeholder="筛选代码 / 名称 / 标签…"
              autocomplete="off"
            >
            <button
              v-if="store.keyword"
              class="search-clear"
              type="button"
              aria-label="清空搜索"
              @click="store.keyword = ''"
            >
              ×
            </button>
          </div>

          <CustomSelect v-model="store.sortBy" :options="sortOptions" />

          <button
            class="btn-ghost btn-sm"
            :class="{ active: store.batchMode }"
            type="button"
            @click="toggleBatchMode()"
          >
            批量管理
          </button>
        </div>
      </section>

      <!-- 批量操作栏 -->
      <section v-if="store.batchMode" class="batch-bar">
        <label class="batch-check-all">
          <input type="checkbox" :checked="isAllVisibleChecked" @change="toggleSelectAll($event.target.checked)">
          <span>全选（已选 <b>{{ store.selectedCodes.length }}</b> 只）</span>
        </label>
        <div class="batch-actions">
          <button class="btn-accent btn-sm" type="button" @click="diagnoseSelected">体检已选</button>
          <button class="btn-ghost btn-sm" type="button" @click="openBatchGroupSheet">改分组</button>
          <button class="btn-danger btn-sm" type="button" @click="store.batchDelete()">移除</button>
          <button class="btn-ghost btn-sm" type="button" @click="toggleBatchMode(false)">完成</button>
        </div>
      </section>

      <!-- 未分组轻引导（仅桌面端显示，移动端保持首屏纯净） -->
      <div v-if="!store.hasAnyGrouped && store.items.length > 0 && !store.groupTipDismissed" class="group-tip desktop-only-tip">
        <span>提示：点击每行右侧「记持仓」或开启「批量管理」，即可按支付宝、天天基金、理财通等渠道分组汇总盈亏。</span>
        <button type="button" aria-label="关闭提示" @click="store.dismissGroupTip()">×</button>
      </div>

      <!-- 自选列表 -->
      <section class="fund-list">
        <div v-if="store.items.length === 0" class="empty-state">
          <div class="empty-icon">＋</div>
          <p>还没有自选基金</p>
          <span>点右上角「＋」输入代码或基金名称搜索添加</span>
          <div style="margin-top:16px;">
            <button type="button" class="btn-primary btn-sm" @click="openAddModal">+ 添加第一只基金</button>
          </div>
        </div>

        <div v-else-if="store.visibleItems.length === 0" class="empty-state">
          <p>没有符合筛选条件的基金</p>
          <span>试试清空关键词或切换平台标签</span>
          <div style="margin-top:14px;">
            <button type="button" class="btn-ghost btn-sm" @click="resetFilter">重置筛选</button>
          </div>
        </div>

        <template v-else>
          <div
            v-for="g in store.groupedVisible"
            :key="g.key"
            :class="g.hideHeader ? '' : ['platform-group', { collapsed: isGroupCollapsed(g.key) }]"
          >
            <!-- 分组头 -->
            <div v-if="!g.hideHeader" class="platform-hd" @click="toggleGroupCollapse(g.key)">
              <span class="platform-icon" :style="{ background: platformInfo(g.key).clr }">{{ platformInfo(g.key).short }}</span>
              <span class="platform-name">{{ platformInfo(g.key).name }}</span>
              <span class="platform-count">{{ g.items.length }} 只</span>
              <div class="platform-meta">
                <span v-if="groupSummary(g.items).hasHold" class="platform-mv">市值 ¥{{ fmtMoney(groupSummary(g.items).mv) }}</span>
                <span v-if="groupSummary(g.items).hasHold" class="platform-sum" :class="cls(groupSummary(g.items).pnl)">
                  {{ groupSummary(g.items).pnl >= 0 ? '+' : '' }}{{ groupSummary(g.items).pnl.toFixed(2) }}
                </span>
              </div>
              <span class="platform-caret" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </div>

            <!-- 组内行 -->
            <div :class="g.hideHeader ? '' : 'platform-rows'">
              <div v-for="(it, gi) in g.items" :key="it.code" class="fund-row-wrap">
                <div class="swipe-shell" :class="{ revealed: swipedCode === it.code || (swipeActiveCode === it.code && swipeOffset > 2) }">
                  <!-- 移动端左滑露出的原生快捷操作 -->
                  <div class="swipe-actions" aria-hidden="true">
                    <button type="button" class="swipe-btn hold" @click.stop="onSwipeHold(it.code)">
                      {{ it.shares > 0 ? '改持仓' : '记持仓' }}
                    </button>
                    <button type="button" class="swipe-btn del" @click.stop="onSwipeDelete(it.code)">删除</button>
                  </div>

                  <div
                    class="fund-row"
                    :class="{
                      'batch-mode': store.batchMode,
                      'fund-error': isFundError(it.code),
                      dragging: draggingCode === it.code,
                      'drag-over': dragOverCode === it.code,
                      swiping: swipeActiveCode === it.code,
                    }"
                    :style="swipeRowStyle(it.code)"
                    :draggable="canManualSort && !store.batchMode"
                    @dragstart="onDragStart(it.code)"
                    @dragover.prevent="onDragOver(it.code)"
                    @drop.prevent="onDrop(it.code)"
                    @dragend="onDragEnd"
                    @touchstart.passive="onRowTouchStart($event, it.code)"
                    @touchmove="onRowTouchMove($event, it.code)"
                    @touchend="onRowTouchEnd(it.code)"
                    @click.stop="onRowClick(it.code)"
                  >
                    <input
                      v-if="store.batchMode"
                      type="checkbox"
                      class="row-check"
                      :checked="store.selectedCodes.includes(it.code)"
                      @click.stop
                      @change="toggleSelectOne(it.code, $event.target.checked)"
                    >

                    <!-- 异常行 -->
                    <template v-if="isFundError(it.code)">
                      <div class="fund-info">
                        <div class="fund-title-line">
                          <strong class="fund-name-text">{{ it.code }}</strong>
                          <span v-if="it.tag" class="m-tag-badge">{{ it.tag }}</span>
                          <input
                            class="tag-input desktop-only-tag"
                            :value="it.tag"
                            placeholder="+ 标签"
                            maxlength="20"
                            @click.stop
                            @change="store.setTag(it.code, $event.target.value)"
                          >
                        </div>
                        <span class="fund-type err-text">⚠ {{ fundErrorText(it.code) }}</span>
                      </div>
                      <div class="fund-nav"><b>--</b></div>
                      <div class="fund-rate">--</div>
                      <div class="fund-pnl">--</div>
                      <div class="fund-actions">
                        <div v-if="canManualSort && !store.batchMode && g.items.length > 1" class="row-sort">
                          <button type="button" :disabled="gi === 0" title="上移" @click.stop="store.moveItem(it.code, -1)">↑</button>
                          <button type="button" :disabled="gi === g.items.length - 1" title="下移" @click.stop="store.moveItem(it.code, 1)">↓</button>
                        </div>
                        <button class="row-hold" type="button" @click.stop="openHoldModal(it.code)">设平台</button>
                        <button class="row-del" type="button" aria-label="移除" @click.stop="store.removeFund(it.code)">×</button>
                      </div>
                    </template>

                    <!-- 正常基金行 -->
                    <template v-else>
                      <div class="fund-info">
                        <div class="fund-title-line">
                          <button type="button" class="fund-name-btn" title="点击查看详情">{{ fundOf(it.code).name }}</button>
                          <span v-if="it.tag" class="m-tag-badge">{{ it.tag }}</span>
                          <input
                            class="tag-input desktop-only-tag"
                            :value="it.tag"
                            placeholder="+ 标签"
                            maxlength="20"
                            @click.stop
                            @change="store.setTag(it.code, $event.target.value)"
                          >
                        </div>
                        <div class="fund-meta-line">
                          <span class="fund-code-mobile">{{ it.code }}</span>
                          <span class="fund-type desktop-only-meta">{{ fundOf(it.code).type }} · {{ it.code }}</span>
                          <span v-if="holdingOf(it)" class="m-hold-chip" :class="cls(holdingOf(it).totalProfit)">
                            持 {{ holdingOf(it).totalProfit >= 0 ? '+' : '' }}{{ holdingOf(it).totalProfit.toFixed(1) }}
                          </span>
                          <span v-if="Number.isFinite(fundOf(it.code).monthChange) || Number.isFinite(fundOf(it.code).yearChange)" class="fund-perf desktop-only-meta">
                            <template v-if="Number.isFinite(fundOf(it.code).monthChange)">
                              月 <em :class="cls(fundOf(it.code).monthChange)">{{ pct(fundOf(it.code).monthChange) }}</em>
                            </template>
                            <template v-if="Number.isFinite(fundOf(it.code).monthChange) && Number.isFinite(fundOf(it.code).yearChange)"> · </template>
                            <template v-if="Number.isFinite(fundOf(it.code).yearChange)">
                              年 <em :class="cls(fundOf(it.code).yearChange)">{{ pct(fundOf(it.code).yearChange) }}</em>
                            </template>
                          </span>
                        </div>
                      </div>

                      <div class="fund-nav">
                        <b>{{ fmt(fundOf(it.code).estimate) }}</b>
                        <small>
                          <template v-if="fundOf(it.code).realtime">昨收 {{ fmt(fundOf(it.code).nav) }}</template>
                          <template v-else>{{ fundOf(it.code).navDate ? fundOf(it.code).navDate.slice(5) : '收盘' }}</template>
                        </small>
                      </div>

                      <div class="fund-rate" :class="cls(fundOf(it.code).estimateRate)">
                        {{ pct(fundOf(it.code).estimateRate) }}
                      </div>

                      <div class="fund-pnl">
                        <div v-if="holdingOf(it)" class="pnl-val" :class="cls(holdingOf(it).totalProfit)">
                          <span>{{ holdingOf(it).totalProfit >= 0 ? '+' : '' }}{{ holdingOf(it).totalProfit.toFixed(2) }}</span>
                          <small>
                            {{ store.member.isMember ? '估' : '收' }} {{ pct(holdingOf(it).totalRate) }} · 今{{ holdingOf(it).dayProfit >= 0 ? '+' : '' }}{{ holdingOf(it).dayProfit.toFixed(1) }}
                          </small>
                        </div>
                        <button v-else class="pnl-empty" type="button" @click.stop="openHoldModal(it.code)">记持仓</button>
                      </div>

                      <div class="fund-actions">
                        <span v-if="canManualSort && !store.batchMode" class="drag-handle" title="拖拽调整顺序">⋮⋮</span>
                        <div v-if="canManualSort && !store.batchMode && g.items.length > 1" class="row-sort">
                          <button type="button" :disabled="gi === 0" title="上移" @click.stop="store.moveItem(it.code, -1)">↑</button>
                          <button type="button" :disabled="gi === g.items.length - 1" title="下移" @click.stop="store.moveItem(it.code, 1)">↓</button>
                        </div>
                        <button v-if="it.shares > 0" class="row-hold has" type="button" title="修改持仓与所属平台" @click.stop="openHoldModal(it.code)">持仓</button>
                        <button class="row-del" type="button" aria-label="移除" @click.stop="store.removeFund(it.code)">×</button>
                      </div>
                    </template>
                  </div>
                </div>

                <!-- 桌面端内联展开的基金详情面板（移动端用底部详情抽屉） -->
                <div v-if="store.expandedCodes.includes(it.code) && !isFundError(it.code)" class="fund-detail desktop-only-detail">
                  <div class="detail-grid">
                    <div class="detail-kv">
                      <span>收盘净值 ({{ fundOf(it.code).navDate || '--' }})</span>
                      <b>{{ fmt(fundOf(it.code).nav) }}</b>
                    </div>
                    <div class="detail-kv">
                      <span>近 1 月 / 近 1 年</span>
                      <b>
                        <span :class="cls(fundOf(it.code).monthChange)">{{ pct(fundOf(it.code).monthChange) }}</span> /
                        <span :class="cls(fundOf(it.code).yearChange)">{{ pct(fundOf(it.code).yearChange) }}</span>
                      </b>
                    </div>
                    <div class="detail-kv">
                      <span>基金经理 / 平台</span>
                      <b>{{ fundOf(it.code).manager || '--' }} · {{ PLATFORM_MAP[it.platform]?.name || '未分组' }}</b>
                    </div>
                    <div class="detail-kv">
                      <span>本地持仓市值 / 份额</span>
                      <b>{{ holdingOf(it) ? `¥${fmtMoney(holdingOf(it).marketValue)} (${it.shares}份)` : '未设置' }}</b>
                    </div>
                  </div>
                  <div class="detail-note">
                    {{ fundOf(it.code).note || fundOf(it.code).realtimeNote || (fundOf(it.code).holdingsPeriod ? `估值依据：${fundOf(it.code).holdingsPeriod}前十大重仓股（权重合计 ${fundOf(it.code).weightSum || '--'}%）· 仅供参考` : '数据来自公开渠道，仅供记录参考，不构成投资建议') }}
                  </div>
                  <div class="detail-quick-actions">
                    <button type="button" class="btn-ghost btn-sm" @click="openHoldModal(it.code)">设置持仓与平台</button>
                    <button type="button" class="btn-accent btn-sm" @click="goDiagnose([it.code])">单基重仓穿透</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- 数据说明（合规必需） -->
      <section class="data-note">
        <p>估算值仅供参考，以官方净值为准，不构成投资建议。相关数据来自权威公开渠道，盘中估值独立测算；免费版持仓仅存本机，会员可按需开关本地 AES-256 加密持仓同步。</p>
        <RouterLink to="/disclaimer">查看完整免责声明</RouterLink>
      </section>
    </div>

    <!-- 移动端底部抽屉 A：基金详情与操作（点击卡片触发） -->
    <div class="modal-mask" :class="{ show: !!detailItem }" @click.self="detailCode = ''">
      <div v-if="detailItem" class="modal detail-sheet">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head detail-sheet-head">
          <div class="detail-sheet-title">
            <h2>{{ detailFund.name || detailItem.code }}</h2>
            <div class="detail-sheet-sub">
              <span>{{ detailItem.code }}</span>
              <span v-if="detailFund.type">· {{ detailFund.type }}</span>
              <span class="detail-plat-pill" :style="{ '--pclr': platformInfo(detailItem.platform).clr }">
                {{ platformInfo(detailItem.platform).name }}
              </span>
            </div>
          </div>
          <div v-if="!isFundError(detailItem.code)" class="detail-sheet-rate">
            <strong :class="cls(detailFund.estimateRate)">{{ pct(detailFund.estimateRate) }}</strong>
            <span>{{ fmt(detailFund.estimate) }}</span>
          </div>
        </div>
        <div class="modal-body">
          <div v-if="!isFundError(detailItem.code)" class="detail-grid sheet-grid">
            <div class="detail-kv">
              <span>收盘净值 ({{ detailFund.navDate?.slice(5) || '--' }})</span>
              <b>{{ fmt(detailFund.nav) }}</b>
            </div>
            <div class="detail-kv">
              <span>近 1 月 / 近 1 年</span>
              <b>
                <span :class="cls(detailFund.monthChange)">{{ pct(detailFund.monthChange) }}</span> /
                <span :class="cls(detailFund.yearChange)">{{ pct(detailFund.yearChange) }}</span>
              </b>
            </div>
            <div class="detail-kv">
              <span>基金经理</span>
              <b>{{ detailFund.manager || '--' }}</b>
            </div>
            <div class="detail-kv">
              <span>本地持仓 / 盈亏</span>
              <b v-if="detailHold">
                ¥{{ fmtMoney(detailHold.marketValue) }}
                <small :class="cls(detailHold.totalProfit)">({{ detailHold.totalProfit >= 0 ? '+' : '' }}{{ detailHold.totalProfit.toFixed(1) }})</small>
              </b>
              <b v-else style="color:var(--ink-3);">未记持仓</b>
            </div>
          </div>

          <!-- 自定义标签（收在抽屉里编辑，列表零误触） -->
          <div class="sheet-tag-row">
            <label for="sheetTagInput">自定义标签</label>
            <input
              id="sheetTagInput"
              v-model="detailTagDraft"
              type="text"
              maxlength="20"
              placeholder="如 定投、核心仓、消费…"
              @change="saveDetailTag"
              @blur="saveDetailTag"
            >
          </div>

          <p v-if="!isFundError(detailItem.code)" class="detail-note" style="margin-top:12px;">
            {{ detailFund.note || detailFund.realtimeNote || (detailFund.holdingsPeriod ? `估值依据：${detailFund.holdingsPeriod}前十大重仓股（权重合计 ${detailFund.weightSum || '--'}%）· 仅供参考` : '数据来自公开渠道，仅供记录参考，不构成投资建议') }}
          </p>

          <!-- 原生操作按钮网格 -->
          <div class="sheet-action-grid">
            <button type="button" class="btn-primary" @click="openHoldFromDetail">
              {{ detailItem.shares > 0 ? '修改持仓 / 平台' : '记录持仓 / 平台' }}
            </button>
            <button type="button" class="btn-accent" @click="diagnoseFromDetail">单基重仓穿透</button>
          </div>

          <div class="sheet-sub-actions">
            <template v-if="canManualSort && store.items.length > 1">
              <button type="button" class="btn-ghost btn-sm" @click="store.moveItem(detailItem.code, -1)">↑ 上移</button>
              <button type="button" class="btn-ghost btn-sm" @click="store.moveItem(detailItem.code, 1)">↓ 下移</button>
            </template>
            <button type="button" class="btn-danger btn-sm" style="margin-left:auto;" @click="deleteFromDetail">移除自选</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 移动端底部抽屉 B：排序方式选择 -->
    <div class="modal-mask" :class="{ show: sortSheetOpen }" @click.self="sortSheetOpen = false">
      <div class="modal action-sheet">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head">
          <h2>排序方式</h2>
          <button class="modal-close" type="button" @click="sortSheetOpen = false">×</button>
        </div>
        <div class="sheet-list">
          <button
            v-for="opt in sortOptions"
            :key="opt.value"
            type="button"
            class="sheet-list-item"
            :class="{ active: store.sortBy === opt.value }"
            @click="pickSort(opt.value)"
          >
            <span>{{ opt.label }}</span>
            <span v-if="store.sortBy === opt.value" class="sheet-check">✓</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 移动端底部抽屉 C：右上角「···」更多操作 -->
    <div class="modal-mask" :class="{ show: moreSheetOpen }" @click.self="moreSheetOpen = false">
      <div class="modal action-sheet">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head">
          <h2>更多操作</h2>
          <button class="modal-close" type="button" @click="moreSheetOpen = false">×</button>
        </div>
        <div class="sheet-list">
          <button type="button" class="sheet-list-item" @click="onMoreBatch">
            <span>{{ store.batchMode ? '退出批量管理' : '批量管理（改平台 / 移除 / 选基体检）' }}</span>
            <span class="sheet-arrow">›</span>
          </button>
          <button type="button" class="sheet-list-item" @click="onMoreIo">
            <span>导入 / 导出 CSV 数据</span>
            <span class="sheet-arrow">›</span>
          </button>
          <button type="button" class="sheet-list-item" @click="onMoreRefresh">
            <span>立即刷新行情</span>
            <span class="sheet-arrow">↻</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 底部抽屉 D：批量改分组 -->
    <div class="modal-mask" :class="{ show: batchGroupSheetOpen }" @click.self="batchGroupSheetOpen = false">
      <div class="modal action-sheet">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head">
          <h2>将已选 {{ store.selectedCodes.length }} 只基金归类到</h2>
          <button class="modal-close" type="button" @click="batchGroupSheetOpen = false">×</button>
        </div>
        <div class="sheet-list">
          <button
            v-for="p in PLATFORMS"
            :key="p.key"
            type="button"
            class="sheet-list-item"
            @click="applyBatchGroup(p.key)"
          >
            <span class="sheet-plat-row">
              <i class="ptab-dot" :style="{ background: p.clr }"></i>
              <span>{{ p.name }}</span>
            </span>
            <span class="sheet-arrow">›</span>
          </button>
          <button type="button" class="sheet-list-item" @click="applyBatchGroup('')">
            <span class="sheet-plat-row">
              <i class="ptab-dot" style="background:#94a3b8;"></i>
              <span>未分组</span>
            </span>
            <span class="sheet-arrow">›</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 弹层 1：添加基金 -->
    <div class="modal-mask" :class="{ show: addModal.open }" @click.self="addModal.open = false">
      <div class="modal">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head">
          <h2>添加基金</h2>
          <button class="modal-close" type="button" @click="addModal.open = false">×</button>
        </div>
        <div class="modal-body">
          <label for="addFundInput">输入 6 位代码或基金名称搜索</label>
          <input
            id="addFundInput"
            ref="addInputRef"
            v-model="addModal.query"
            type="text"
            maxlength="30"
            placeholder="如 161725、招商中证白酒、沪深300"
            autocomplete="off"
            @input="onSearchInput"
            @keydown.enter="onAddEnter"
          >
          <div v-if="addModal.searching || addModal.results.length > 0 || addModal.searchErr" class="search-results show">
            <div v-if="addModal.searching" class="search-empty">搜索中…</div>
            <div v-else-if="addModal.searchErr" class="search-empty">{{ addModal.searchErr }}</div>
            <button
              v-for="item in addModal.results"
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
          <PlatformPicker v-model="addModal.platform" />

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
          <button class="btn-ghost" type="button" @click="addModal.open = false">取消</button>
          <button class="btn-primary" type="button" :disabled="addModal.submitting" @click="submitAdd(addModal.query)">
            {{ addModal.submitting ? '验证中…' : '按代码添加' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 弹层 2：设置持仓与平台 -->
    <div class="modal-mask" :class="{ show: holdModal.open }" @click.self="holdModal.open = false">
      <div class="modal">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head">
          <h2>设置持仓与平台 <span class="modal-sub-code">{{ holdModal.code }}</span></h2>
          <button class="modal-close" type="button" @click="holdModal.open = false">×</button>
        </div>
        <div class="modal-body">
          <p class="hold-fund-name">{{ holdModalTitle }}</p>
          <label for="holdSharesInput">持有份额</label>
          <input
            id="holdSharesInput"
            v-model="holdModal.shares"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            placeholder="如 10000（不记金额可留空）"
          >
          <label for="holdCostInput" style="margin-top:14px;">持仓成本价（元/份）</label>
          <input
            id="holdCostInput"
            v-model="holdModal.cost"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            placeholder="如 1.1500（留空按最新净值算）"
            @keydown.enter="submitHold"
          >
          <label style="margin-top:14px;">购买平台（用于分组汇总）</label>
          <PlatformPicker v-model="holdModal.platform" />

          <div v-if="holdPreview" class="hold-preview show">
            预估市值：<strong>¥{{ fmtMoney(holdPreview.mv) }}</strong>　|　累计盈亏：
            <strong :class="cls(holdPreview.profit)">
              {{ holdPreview.profit >= 0 ? '+' : '' }}{{ holdPreview.profit.toFixed(2) }}（{{ pct(holdPreview.rate) }}）
            </strong>
          </div>
          <p class="modal-hint">
            <template v-if="store.member.isMember && store.syncCode && store.syncHoldings">
              会员使用盘中自算估值实时换算盈亏；份额与成本经本地 AES-256 加密后同步多端（可在会员中心关闭）。
            </template>
            <template v-else-if="store.member.isMember">
              会员使用盘中自算估值实时换算盈亏；当前仅存本机，不会上传份额与成本。
            </template>
            <template v-else>
              免费版按收盘净值计算累计盈亏，并展示盘中估算涨跌；份额与成本只存本机，不会上传。
            </template>
          </p>
        </div>
        <div class="modal-foot hold-foot">
          <button class="btn-ghost btn-sm" type="button" @click="clearHold">清空持仓</button>
          <div class="foot-right">
            <button class="btn-ghost" type="button" @click="holdModal.open = false">取消</button>
            <button class="btn-primary" type="button" @click="submitHold">保存</button>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useFundStore, PLATFORMS, PLATFORM_MAP } from '../stores/fund'
import { apiGet, ensureSession, friendlyError, fmt, fmtMoney, pct, cls } from '../utils/api'
import CustomSelect from '../components/CustomSelect.vue'
import PlatformPicker from '../components/PlatformPicker.vue'

const router = useRouter()
const store = useFundStore()

const totals = computed(() => store.portfolioTotals)
const canManualSort = computed(() => store.sortBy === 'manual' && !store.keyword.trim())
const hasRealtimeFund = computed(() => store.funds.some((f) => f && f.realtime))

const mobileStatusShort = computed(() => {
  if (store.loading) return '更新中'
  if (store.statusIsError) return '离线缓存'
  if (hasRealtimeFund.value) return '盘中估算'
  return store.latestTime !== '--' ? `收盘 ${store.latestTime.slice(5)}` : '收盘净值'
})

const sortOptions = [
  { value: 'manual', label: '默认分组顺序', short: '默认' },
  { value: 'rate_desc', label: '涨跌幅 从高到低', short: '涨幅↓' },
  { value: 'rate_asc', label: '涨跌幅 从低到高', short: '涨幅↑' },
  { value: 'pnl_desc', label: '累计盈亏 从高到低', short: '盈亏↓' },
  { value: 'val_desc', label: '持仓市值 从高到低', short: '市值↓' },
]
const currentSortShort = computed(() => sortOptions.find((o) => o.value === store.sortBy)?.short || '排序')

const batchGroupSheetOpen = ref(false)
function openBatchGroupSheet() {
  if (store.selectedCodes.length === 0) {
    store.showToast('请先勾选至少 1 只基金', { type: 'err' })
    return
  }
  batchGroupSheetOpen.value = true
}
function applyBatchGroup(platformKey) {
  store.batchMovePlatform(platformKey)
  batchGroupSheetOpen.value = false
}

const platformTabList = computed(() => {
  const c = store.platformCounts
  const list = [
    { key: 'all', name: '全部', clr: '', count: c.all },
    ...PLATFORMS.filter((p) => c[p.key] > 0 || store.platformFilter === p.key).map((p) => ({
      key: p.key, name: p.name, clr: p.clr, count: c[p.key],
    })),
  ]
  if (c.ungrouped > 0 || store.platformFilter === 'ungrouped') {
    list.push({ key: 'ungrouped', name: '未分组', clr: '#94a3b8', count: c.ungrouped })
  }
  return list
})

const isAllVisibleChecked = computed(() => {
  const v = store.visibleItems
  return v.length > 0 && v.every((it) => store.selectedCodes.includes(it.code))
})

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 720
}

function platformInfo(key) {
  const p = PLATFORM_MAP[key]
  return p || { name: '未分组', short: '未', clr: '#94a3b8' }
}

function groupSummary(items) {
  let pnl = 0
  let mv = 0
  let hasHold = false
  for (const it of items) {
    const m = store.calcHoldingMetrics(it)
    if (m) { pnl += m.totalProfit; mv += m.marketValue; hasHold = true }
  }
  return { pnl, mv, hasHold }
}

function isGroupCollapsed(key) {
  return store.collapsedPlatforms.includes(key)
}
function toggleGroupCollapse(key) {
  if (store.collapsedPlatforms.includes(key)) {
    store.collapsedPlatforms = store.collapsedPlatforms.filter((k) => k !== key)
  } else {
    store.collapsedPlatforms.push(key)
  }
}

function fundOf(code) {
  return store.fundsByCode.get(code) || {}
}
function isFundError(code) {
  const f = store.fundsByCode.get(code)
  return !f || Boolean(f.error)
}
function fundErrorText(code) {
  const f = store.fundsByCode.get(code)
  return f && f.error ? friendlyError(f.error) : '等待数据加载…'
}
function holdingOf(it) {
  return store.calcHoldingMetrics(it)
}

function resetFilter() {
  store.platformFilter = 'all'
  store.keyword = ''
}

function toggleBatchMode(force) {
  store.batchMode = force !== undefined ? force : !store.batchMode
  if (!store.batchMode) store.selectedCodes = []
  swipedCode.value = ''
}

function toggleSelectAll(checked) {
  const codes = store.visibleItems.map((it) => it.code)
  if (checked) {
    store.selectedCodes = [...new Set([...store.selectedCodes, ...codes])]
  } else {
    const rm = new Set(codes)
    store.selectedCodes = store.selectedCodes.filter((c) => !rm.has(c))
  }
}

function toggleSelectOne(code, checked) {
  if (checked && !store.selectedCodes.includes(code)) store.selectedCodes.push(code)
  else if (!checked) store.selectedCodes = store.selectedCodes.filter((c) => c !== code)
}

// ===== 移动端顶部搜索 / 排序 / 更多菜单 =====
const mSearchOpen = ref(false)
const mSearchInputRef = ref(null)
const sortSheetOpen = ref(false)
const moreSheetOpen = ref(false)

function toggleMobileSearch() {
  mSearchOpen.value = !mSearchOpen.value
  if (mSearchOpen.value) nextTick(() => mSearchInputRef.value?.focus())
}
function closeMobileSearch() {
  store.keyword = ''
  mSearchOpen.value = false
}
function pickSort(val) {
  store.sortBy = val
  sortSheetOpen.value = false
}
function onMoreBatch() {
  moreSheetOpen.value = false
  toggleBatchMode()
}
function onMoreIo() {
  moreSheetOpen.value = false
  store.ioModalOpen = true
}
function onMoreRefresh() {
  moreSheetOpen.value = false
  store.refreshAll()
}

// ===== 移动端原生下拉刷新 (Pull-to-Refresh) =====
const ptrDist = ref(0)
const ptrRefreshing = ref(false)
let ptrStartY = 0
let ptrStartX = 0
let ptrTracking = false

function onPtrStart(e) {
  if (!isMobileViewport() || ptrRefreshing.value || window.scrollY > 2) return
  if (addModal.open || holdModal.open || !!detailCode.value || sortSheetOpen.value || moreSheetOpen.value || batchGroupSheetOpen.value) return
  const t = e.touches?.[0]
  if (!t) return
  ptrStartY = t.clientY
  ptrStartX = t.clientX
  ptrTracking = true
}
function onPtrMove(e) {
  if (!ptrTracking || ptrRefreshing.value) return
  const t = e.touches?.[0]
  if (!t) return
  const dy = t.clientY - ptrStartY
  const dx = Math.abs(t.clientX - ptrStartX)
  if (dy <= 0 || dx > dy) {
    if (ptrDist.value === 0) ptrTracking = false
    return
  }
  if (window.scrollY <= 2) {
    ptrDist.value = Math.min(80, Math.round(dy * 0.42))
    if (ptrDist.value > 8 && e.cancelable) e.preventDefault()
  }
}
async function onPtrEnd() {
  if (!ptrTracking) return
  ptrTracking = false
  if (ptrDist.value >= 52) {
    ptrRefreshing.value = true
    ptrDist.value = 44
    try { await store.refreshAll() } finally {
      setTimeout(() => {
        ptrRefreshing.value = false
        ptrDist.value = 0
      }, 280)
    }
  } else {
    ptrDist.value = 0
  }
}

// ===== 移动端基金行左滑快捷操作 (Swipe Actions) =====
const SWIPE_MAX = 136
const swipedCode = ref('')
const swipeActiveCode = ref('')
const swipeOffset = ref(0)
let swipeStartX = 0
let swipeStartY = 0
let swipeBaseOffset = 0
let swipeLocked = false
let swipeMoved = false

function swipeRowStyle(code) {
  if (swipeActiveCode.value === code) {
    return { transform: `translateX(${-swipeOffset.value}px)` }
  }
  if (swipedCode.value === code) {
    return { transform: `translateX(${-SWIPE_MAX}px)` }
  }
  return {}
}

function onRowTouchStart(e, code) {
  if (!isMobileViewport() || store.batchMode) return
  const t = e.touches?.[0]
  if (!t) return
  swipeStartX = t.clientX
  swipeStartY = t.clientY
  swipeBaseOffset = swipedCode.value === code ? SWIPE_MAX : 0
  swipeLocked = false
  swipeMoved = false
}

function onRowTouchMove(e, code) {
  if (!isMobileViewport() || store.batchMode) return
  const t = e.touches?.[0]
  if (!t) return
  const dx = swipeStartX - t.clientX
  const dy = Math.abs(t.clientY - swipeStartY)
  if (!swipeLocked) {
    if (Math.abs(dx) < 10) return
    if (dy > Math.abs(dx) * 0.9) return
    swipeLocked = true
    swipeActiveCode.value = code
    if (swipedCode.value && swipedCode.value !== code) swipedCode.value = ''
  }
  if (e.cancelable) e.preventDefault()
  swipeMoved = true
  const next = Math.max(0, Math.min(SWIPE_MAX + 16, swipeBaseOffset + dx))
  swipeOffset.value = next
}

function onRowTouchEnd(code) {
  if (swipeActiveCode.value !== code) return
  if (swipeOffset.value >= 52) {
    swipedCode.value = code
  } else {
    swipedCode.value = ''
  }
  swipeActiveCode.value = ''
  swipeOffset.value = 0
}

function closeAnySwipe() {
  if (swipedCode.value) swipedCode.value = ''
}

function onSwipeHold(code) {
  swipedCode.value = ''
  openHoldModal(code)
}
function onSwipeDelete(code) {
  swipedCode.value = ''
  store.removeFund(code)
}

// ===== 点击基金行：移动端弹原生底部详情抽屉 / 桌面端内联展开 =====
const detailCode = ref('')
const detailTagDraft = ref('')

const detailItem = computed(() => store.items.find((x) => x.code === detailCode.value) || null)
const detailFund = computed(() => (detailItem.value ? fundOf(detailItem.value.code) : {}))
const detailHold = computed(() => (detailItem.value ? holdingOf(detailItem.value) : null))

watch(detailCode, (code) => {
  const it = store.items.find((x) => x.code === code)
  detailTagDraft.value = it ? it.tag : ''
})

function onRowClick(code) {
  if (swipeMoved) {
    swipeMoved = false
    return
  }
  if (swipedCode.value) {
    swipedCode.value = ''
    return
  }
  if (store.batchMode) {
    const checked = !store.selectedCodes.includes(code)
    toggleSelectOne(code, checked)
    return
  }
  if (isMobileViewport()) {
    detailCode.value = code
  } else {
    if (store.expandedCodes.includes(code)) {
      store.expandedCodes = store.expandedCodes.filter((c) => c !== code)
    } else {
      store.expandedCodes.push(code)
    }
  }
}

function saveDetailTag() {
  if (!detailItem.value) return
  store.setTag(detailItem.value.code, detailTagDraft.value)
}
function openHoldFromDetail() {
  const code = detailCode.value
  detailCode.value = ''
  openHoldModal(code)
}
function diagnoseFromDetail() {
  const code = detailCode.value
  detailCode.value = ''
  goDiagnose([code])
}
function deleteFromDetail() {
  const code = detailCode.value
  detailCode.value = ''
  store.removeFund(code)
}

// 桌面端拖拽排序
const draggingCode = ref('')
const dragOverCode = ref('')
function onDragStart(code) { draggingCode.value = code }
function onDragOver(code) { if (draggingCode.value && draggingCode.value !== code) dragOverCode.value = code }
function onDrop(targetCode) {
  if (draggingCode.value) store.reorderByDrag(draggingCode.value, targetCode)
  draggingCode.value = ''
  dragOverCode.value = ''
}
function onDragEnd() { draggingCode.value = ''; dragOverCode.value = '' }

// 穿透体检跳转
function goDiagnose(presetCodes = null) {
  if (store.items.length === 0) {
    store.showToast('请先添加至少 1 只基金再进行穿透体检', { type: 'err' })
    return
  }
  store.diagnosePresetCodes = presetCodes
  router.push('/diagnose')
}
function diagnoseSelected() {
  if (store.selectedCodes.length === 0) {
    store.showToast('请先勾选至少 1 只基金', { type: 'err' })
    return
  }
  goDiagnose([...store.selectedCodes])
}

// ===== 弹层 1：添加基金 =====
const addInputRef = ref(null)
const addModal = reactive({
  open: false,
  query: '',
  platform: '',
  searching: false,
  searchErr: '',
  results: [],
  submitting: false,
})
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

function openAddModal() {
  abortPendingSearch()
  addModal.query = ''
  addModal.results = []
  addModal.searchErr = ''
  addModal.searching = false
  addModal.platform = (store.platformFilter !== 'all' && store.platformFilter !== 'ungrouped') ? store.platformFilter : ''
  addModal.open = true
  // 打开弹窗时提前静默预热会话（已有有效 Token 时为空操作，避免输入期间堆积多个待发请求）
  ensureSession().catch(() => {})
  nextTick(() => addInputRef.value?.focus())
}

function onSearchInput() {
  const q = addModal.query.trim()
  abortPendingSearch()
  if (!q || q.length < 2) {
    addModal.results = []
    addModal.searchErr = ''
    addModal.searching = false
    return
  }
  // 纯数字输入按 6 位基金代码规则处理：未输满 6 位前不发请求，避免产生无意义的模糊查询
  if (/^\d+$/.test(q) && q.length < 6) {
    addModal.results = []
    addModal.searchErr = ''
    addModal.searching = false
    return
  }
  if (searchCache.has(q)) {
    const cached = searchCache.get(q)
    addModal.results = cached
    addModal.searchErr = cached.length === 0 ? '未找到匹配基金，可直接输入 6 位代码添加' : ''
    addModal.searching = false
    return
  }
  const seq = searchSeq
  const delay = /^\d{6}$/.test(q) ? 150 : 380
  addModal.searching = true
  addModal.searchErr = ''
  searchTimer = setTimeout(async () => {
    // 等待会话 Token 就绪前再次校验输入是否已变更，避免排队释放时发出过期前缀请求
    try {
      await ensureSession()
    } catch (e) {
      if (seq !== searchSeq) return
      addModal.results = []
      addModal.searchErr = friendlyError(e)
      addModal.searching = false
      return
    }
    if (seq !== searchSeq || q !== addModal.query.trim()) return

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
      addModal.results = cleanList
      if (cleanList.length === 0) addModal.searchErr = '未找到匹配基金，可直接输入 6 位代码添加'
    } catch (e) {
      if (seq !== searchSeq || e?.name === 'AbortError') return
      addModal.results = []
      addModal.searchErr = friendlyError(e)
    } finally {
      if (searchAbort === controller) searchAbort = null
      if (seq === searchSeq) addModal.searching = false
    }
  }, delay)
}

function onAddEnter() {
  const val = addModal.query.trim()
  if (/^\d{6}$/.test(val)) submitAdd(val)
  else if (addModal.results.length > 0) submitAdd(addModal.results[0].code)
  else submitAdd(val)
}

async function submitAdd(code) {
  if (addModal.submitting) return
  addModal.submitting = true
  const ok = await store.addFund(code, addModal.platform)
  addModal.submitting = false
  if (ok) addModal.open = false
}

// ===== 弹层 2：持仓设置 =====
const holdModal = reactive({ open: false, code: '', shares: '', cost: '', platform: '' })

const holdModalTitle = computed(() => {
  const f = store.fundsByCode.get(holdModal.code)
  if (!f || f.error) return holdModal.code
  const refPrice = store.member.isMember ? f.estimate : f.nav
  return `${f.name}（最新参考价 ${fmt(refPrice)}）`
})

const holdPreview = computed(() => {
  const shares = parseFloat(holdModal.shares)
  const cost = parseFloat(holdModal.cost)
  const f = store.fundsByCode.get(holdModal.code)
  if (!(shares > 0) || !f || f.error) return null
  const price = store.member.isMember ? f.estimate : f.nav
  const mv = price * shares
  const base = cost > 0 ? cost : f.nav
  const profit = (price - base) * shares
  const rate = base > 0 ? ((price - base) / base) * 100 : 0
  return { mv, profit, rate }
})

function openHoldModal(code) {
  const it = store.items.find((x) => x.code === code)
  if (!it) return
  holdModal.code = code
  holdModal.shares = it.shares > 0 ? String(it.shares) : ''
  holdModal.cost = it.cost > 0 ? String(it.cost) : ''
  holdModal.platform = it.platform || ''
  holdModal.open = true
}

function submitHold() {
  const sVal = String(holdModal.shares ?? '').trim()
  const cVal = String(holdModal.cost ?? '').trim()
  const shares = parseFloat(sVal)
  const cost = parseFloat(cVal)
  if (sVal && (!Number.isFinite(shares) || shares < 0)) {
    store.showToast('持有份额需为不小于 0 的数字', { type: 'err' })
    return
  }
  if (cVal && (!Number.isFinite(cost) || cost < 0)) {
    store.showToast('成本价需为不小于 0 的数字', { type: 'err' })
    return
  }
  store.saveHolding(holdModal.code, sVal ? shares : 0, cVal ? cost : 0, holdModal.platform)
  holdModal.open = false
}

function clearHold() {
  store.clearHolding(holdModal.code)
  holdModal.open = false
}

watch(() => addModal.open, (isOpen) => {
  if (!isOpen) abortPendingSearch()
})

function closeAllModals() {
  abortPendingSearch()
  addModal.open = false
  holdModal.open = false
  detailCode.value = ''
  sortSheetOpen.value = false
  moreSheetOpen.value = false
  batchGroupSheetOpen.value = false
}

onMounted(() => {
  window.addEventListener('jzg:close-modals', closeAllModals)
})
onBeforeUnmount(() => {
  abortPendingSearch()
  window.removeEventListener('jzg:close-modals', closeAllModals)
})
</script>
