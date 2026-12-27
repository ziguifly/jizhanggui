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
      <!-- 桌面端顶部：标题 + 工具操作 -->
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

      <!-- 曜石资产概览仪表盘 + 大盘指数条 -->
      <OverviewCard />
      <IndexStrip />

      <!-- 移动端展开式搜索框 -->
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
          <button v-if="store.keyword" class="search-clear" type="button" aria-label="清空搜索" @click="store.keyword = ''">×</button>
        </div>
        <button type="button" class="m-search-cancel" @click="closeMobileSearch">取消</button>
      </div>

      <!-- 移动端轻量单行筛选栏 -->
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

      <!-- 桌面端工作台工具栏 -->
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
            <input v-model="store.keyword" class="tool-search" type="text" placeholder="筛选代码 / 名称 / 标签…" autocomplete="off">
            <button v-if="store.keyword" class="search-clear" type="button" aria-label="清空搜索" @click="store.keyword = ''">×</button>
          </div>
          <CustomSelect v-model="store.sortBy" :options="sortOptions" />
          <button class="btn-ghost btn-sm" :class="{ active: store.batchMode }" type="button" @click="toggleBatchMode()">批量管理</button>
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

      <!-- 未分组轻引导（仅桌面端） -->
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
            <div v-if="!g.hideHeader" class="platform-hd" @click="toggleGroupCollapse(g.key)">
              <span class="platform-icon" :style="{ background: platformInfo(g.key).clr }">{{ platformInfo(g.key).short }}</span>
              <span class="platform-name">{{ platformInfo(g.key).name }}</span>
              <span class="platform-count">{{ g.items.length }} 只</span>
              <div class="platform-meta">
                <span v-if="groupSummary(g.items).hasHold" class="platform-mv">市值 {{ store.privacyMasked ? '¥****' : '¥' + fmtMoney(groupSummary(g.items).mv) }}</span>
                <span v-if="groupSummary(g.items).hasHold" class="platform-sum" :class="cls(groupSummary(g.items).pnl)">
                  {{ store.privacyMasked ? '****' : (groupSummary(g.items).pnl >= 0 ? '+' : '') + groupSummary(g.items).pnl.toFixed(2) }}
                </span>
              </div>
              <span class="platform-caret" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </div>

            <div :class="g.hideHeader ? '' : 'platform-rows'">
              <div v-for="(it, gi) in g.items" :key="it.code" class="fund-row-wrap">
                <div class="swipe-shell" :class="{ revealed: swipedCode === it.code || (swipeActiveCode === it.code && swipeOffset > 2) }">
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
                          <input class="tag-input desktop-only-tag" :value="it.tag" placeholder="+ 标签" maxlength="20" @click.stop @change="store.setTag(it.code, $event.target.value)">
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
                          <span v-if="fundOf(it.code).navUpdatedToday && !fundOf(it.code).realtime" class="nav-updated-badge">已更新</span>
                          <span v-if="it.tag" class="m-tag-badge">{{ it.tag }}</span>
                          <input class="tag-input desktop-only-tag" :value="it.tag" placeholder="+ 标签" maxlength="20" @click.stop @change="store.setTag(it.code, $event.target.value)">
                        </div>
                        <div class="fund-meta-line">
                          <span class="fund-code-mobile">{{ it.code }}</span>
                          <span class="fund-type desktop-only-meta">{{ fundOf(it.code).type }} · {{ it.code }}</span>
                          <span v-if="holdingOf(it)" class="m-hold-chip" :class="cls(holdingOf(it).totalProfit)">
                            持 {{ store.privacyMasked ? '****' : (holdingOf(it).totalProfit >= 0 ? '+' : '') + holdingOf(it).totalProfit.toFixed(1) }}
                          </span>
                          <span v-if="Number.isFinite(fundOf(it.code).monthChange) || Number.isFinite(fundOf(it.code).yearChange)" class="fund-perf desktop-only-meta">
                            <template v-if="Number.isFinite(fundOf(it.code).monthChange)">月 <em :class="cls(fundOf(it.code).monthChange)">{{ pct(fundOf(it.code).monthChange) }}</em></template>
                            <template v-if="Number.isFinite(fundOf(it.code).monthChange) && Number.isFinite(fundOf(it.code).yearChange)"> · </template>
                            <template v-if="Number.isFinite(fundOf(it.code).yearChange)">年 <em :class="cls(fundOf(it.code).yearChange)">{{ pct(fundOf(it.code).yearChange) }}</em></template>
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
                          <span>{{ store.privacyMasked ? '****' : (holdingOf(it).totalProfit >= 0 ? '+' : '') + holdingOf(it).totalProfit.toFixed(2) }}</span>
                          <small>
                            {{ store.member.isMember ? '估' : '收' }} {{ pct(holdingOf(it).totalRate) }} · 今{{ store.privacyMasked ? '****' : (holdingOf(it).dayProfit >= 0 ? '+' : '') + holdingOf(it).dayProfit.toFixed(1) }}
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

                <!-- 桌面端内联展开详情 -->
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
                      <b>{{ holdingOf(it) ? (store.privacyMasked ? '¥**** (****份)' : `¥${fmtMoney(holdingOf(it).marketValue)} (${it.shares}份)`) : '未设置' }}</b>
                    </div>
                  </div>

                  <FundChart :code="it.code" :cost="it.cost" />

                  <div v-if="fundOf(it.code).topHoldings?.length" class="detail-holdings-box">
                    <div class="detail-holdings-hd">
                      <span>重仓股明细{{ fundOf(it.code).holdingsPeriod ? `（${fundOf(it.code).holdingsPeriod}）` : '' }}</span>
                      <span v-if="fundOf(it.code).stockRatio !== null && fundOf(it.code).stockRatio !== undefined">
                        股票仓位 {{ fundOf(it.code).stockRatio }}%
                      </span>
                    </div>
                    <div class="detail-holdings-grid">
                      <div v-for="h in fundOf(it.code).topHoldings" :key="h.code" class="dh-row">
                        <span class="dh-name">{{ h.name }}</span>
                        <span class="dh-w">{{ h.weight }}%</span>
                        <span class="dh-r" :class="h.rate !== null ? cls(h.rate) : ''">{{ h.rate !== null ? pct(h.rate) : '--' }}</span>
                      </div>
                    </div>
                  </div>

                  <div class="detail-note">
                    {{ fundOf(it.code).note || fundOf(it.code).realtimeNote || (fundOf(it.code).holdingsPeriod ? `估值依据：${fundOf(it.code).holdingsPeriod}前十大重仓股（权重合计 ${fundOf(it.code).weightSum || '--'}%）· 仅供参考` : '数据来自公开渠道，仅供记录参考，不构成投资建议') }}
                  </div>
                  <div class="detail-quick-actions">
                    <button type="button" class="btn-ghost btn-sm" @click="openHoldModal(it.code, 'shares')">设置持仓与平台</button>
                    <button type="button" class="btn-ghost btn-sm" @click="openHoldModal(it.code, 'txns')">记一笔流水</button>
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

    <!-- 移动端底部抽屉 A：基金详情 -->
    <FundDetailSheet
      :code="detailCode"
      :can-manual-sort="canManualSort"
      @close="detailCode = ''"
      @open-hold="onSheetOpenHold"
      @diagnose="onSheetDiagnose"
      @delete="onSheetDelete"
    />

    <!-- 移动端底部抽屉 B：排序方式 -->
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

    <!-- 移动端底部抽屉 C：更多操作 -->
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
          <button v-for="p in PLATFORMS" :key="p.key" type="button" class="sheet-list-item" @click="applyBatchGroup(p.key)">
            <span class="sheet-plat-row"><i class="ptab-dot" :style="{ background: p.clr }"></i><span>{{ p.name }}</span></span>
            <span class="sheet-arrow">›</span>
          </button>
          <button type="button" class="sheet-list-item" @click="applyBatchGroup('')">
            <span class="sheet-plat-row"><i class="ptab-dot" style="background:#94a3b8;"></i><span>未分组</span></span>
            <span class="sheet-arrow">›</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 弹层 1：添加基金 -->
    <AddFundModal :open="addModalOpen" :default-platform="addDefaultPlatform" @close="addModalOpen = false" />

    <!-- 弹层 2：持仓与平台 / 金额反算 / 补仓试算 / 交易流水 -->
    <HoldEditModal :open="holdModal.open" :code="holdModal.code" :initial-tab="holdModal.tab" @close="holdModal.open = false" />
  </main>
</template>

<script setup>
import { ref, reactive, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useFundStore, PLATFORMS, PLATFORM_MAP } from '../stores/fund'
import { friendlyError, fmt, fmtMoney, pct, cls } from '../utils/api'
import { useSwipeRow } from '../composables/useSwipeRow'
import { usePullRefresh } from '../composables/usePullRefresh'
import CustomSelect from '../components/CustomSelect.vue'
import OverviewCard from '../components/OverviewCard.vue'
import IndexStrip from '../components/IndexStrip.vue'
import HoldEditModal from '../components/HoldEditModal.vue'
import AddFundModal from '../components/AddFundModal.vue'
import FundDetailSheet from '../components/FundDetailSheet.vue'
import FundChart from '../components/FundChart.vue'

const router = useRouter()
const store = useFundStore()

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

const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth <= 720
const platformInfo = (key) => PLATFORM_MAP[key] || { name: '未分组', short: '未', clr: '#94a3b8' }
const fundOf = (code) => store.fundsByCode.get(code) || {}
const isFundError = (code) => { const f = store.fundsByCode.get(code); return !f || Boolean(f.error) }
const fundErrorText = (code) => { const f = store.fundsByCode.get(code); return f && f.error ? friendlyError(f.error) : '等待数据加载…' }
const holdingOf = (it) => store.calcHoldingMetrics(it)

function groupSummary(items) {
  let pnl = 0; let mv = 0; let hasHold = false
  for (const it of items) {
    const m = store.calcHoldingMetrics(it)
    if (m) { pnl += m.totalProfit; mv += m.marketValue; hasHold = true }
  }
  return { pnl, mv, hasHold }
}
const isGroupCollapsed = (key) => store.collapsedPlatforms.includes(key)
function toggleGroupCollapse(key) {
  if (store.collapsedPlatforms.includes(key)) store.collapsedPlatforms = store.collapsedPlatforms.filter((k) => k !== key)
  else store.collapsedPlatforms.push(key)
}
function resetFilter() { store.platformFilter = 'all'; store.keyword = '' }

// 弹层与抽屉状态
const addModalOpen = ref(false)
const addDefaultPlatform = computed(() => (store.platformFilter !== 'all' && store.platformFilter !== 'ungrouped' ? store.platformFilter : ''))
const holdModal = reactive({ open: false, code: '', tab: 'shares' })
const detailCode = ref('')
const mSearchOpen = ref(false)
const mSearchInputRef = ref(null)
const sortSheetOpen = ref(false)
const moreSheetOpen = ref(false)
const batchGroupSheetOpen = ref(false)

// 手势 Composables
const { ptrDist, ptrRefreshing, onPtrStart, onPtrMove, onPtrEnd } = usePullRefresh({
  isMobile: isMobileViewport,
  isBlocked: () => addModalOpen.value || holdModal.open || !!detailCode.value || sortSheetOpen.value || moreSheetOpen.value || batchGroupSheetOpen.value,
  onRefresh: () => store.refreshAll(),
})
const {
  swipedCode, swipeActiveCode, swipeOffset,
  swipeRowStyle, onRowTouchStart, onRowTouchMove, onRowTouchEnd, closeAnySwipe, consumeSwipeMoved,
} = useSwipeRow({ isMobile: isMobileViewport, isDisabled: () => store.batchMode })

function openAddModal() { addModalOpen.value = true }
function openHoldModal(code, tab = 'shares') {
  if (!store.items.some((x) => x.code === code)) return
  holdModal.code = code
  holdModal.tab = tab
  holdModal.open = true
}
function toggleBatchMode(force) {
  store.batchMode = force !== undefined ? force : !store.batchMode
  if (!store.batchMode) store.selectedCodes = []
  swipedCode.value = ''
}
function toggleSelectAll(checked) {
  const codes = store.visibleItems.map((it) => it.code)
  if (checked) store.selectedCodes = [...new Set([...store.selectedCodes, ...codes])]
  else { const rm = new Set(codes); store.selectedCodes = store.selectedCodes.filter((c) => !rm.has(c)) }
}
function toggleSelectOne(code, checked) {
  if (checked && !store.selectedCodes.includes(code)) store.selectedCodes.push(code)
  else if (!checked) store.selectedCodes = store.selectedCodes.filter((c) => c !== code)
}
function openBatchGroupSheet() {
  if (store.selectedCodes.length === 0) { store.showToast('请先勾选至少 1 只基金', { type: 'err' }); return }
  batchGroupSheetOpen.value = true
}
function applyBatchGroup(platformKey) { store.batchMovePlatform(platformKey); batchGroupSheetOpen.value = false }
function toggleMobileSearch() { mSearchOpen.value = !mSearchOpen.value; if (mSearchOpen.value) nextTick(() => mSearchInputRef.value?.focus()) }
function closeMobileSearch() { store.keyword = ''; mSearchOpen.value = false }
function pickSort(val) { store.sortBy = val; sortSheetOpen.value = false }
function onMoreBatch() { moreSheetOpen.value = false; toggleBatchMode() }
function onMoreIo() { moreSheetOpen.value = false; store.ioModalOpen = true }
function onMoreRefresh() { moreSheetOpen.value = false; store.refreshAll() }
function onSwipeHold(code) { swipedCode.value = ''; openHoldModal(code) }
function onSwipeDelete(code) { swipedCode.value = ''; store.removeFund(code) }

function onRowClick(code) {
  if (consumeSwipeMoved()) return
  if (swipedCode.value) { swipedCode.value = ''; return }
  if (store.batchMode) { toggleSelectOne(code, !store.selectedCodes.includes(code)); return }
  if (isMobileViewport()) detailCode.value = code
  else if (store.expandedCodes.includes(code)) store.expandedCodes = store.expandedCodes.filter((c) => c !== code)
  else store.expandedCodes.push(code)
}
function onSheetOpenHold(code, tab) { detailCode.value = ''; openHoldModal(code, tab) }
function onSheetDiagnose(code) { detailCode.value = ''; goDiagnose([code]) }
function onSheetDelete(code) { detailCode.value = ''; store.removeFund(code) }

// 桌面端拖拽排序
const draggingCode = ref('')
const dragOverCode = ref('')
const onDragStart = (code) => { draggingCode.value = code }
const onDragOver = (code) => { if (draggingCode.value && draggingCode.value !== code) dragOverCode.value = code }
function onDrop(targetCode) {
  if (draggingCode.value) store.reorderByDrag(draggingCode.value, targetCode)
  draggingCode.value = ''; dragOverCode.value = ''
}
const onDragEnd = () => { draggingCode.value = ''; dragOverCode.value = '' }

function goDiagnose(presetCodes = null) {
  if (store.items.length === 0) { store.showToast('请先添加至少 1 只基金再进行穿透体检', { type: 'err' }); return }
  store.diagnosePresetCodes = presetCodes
  router.push('/diagnose')
}
function diagnoseSelected() {
  if (store.selectedCodes.length === 0) { store.showToast('请先勾选至少 1 只基金', { type: 'err' }); return }
  goDiagnose([...store.selectedCodes])
}

function closeAllModals() {
  addModalOpen.value = false
  holdModal.open = false
  detailCode.value = ''
  sortSheetOpen.value = false
  moreSheetOpen.value = false
  batchGroupSheetOpen.value = false
}

onMounted(() => { window.addEventListener('jzg:close-modals', closeAllModals) })
onBeforeUnmount(() => { window.removeEventListener('jzg:close-modals', closeAllModals) })
</script>
