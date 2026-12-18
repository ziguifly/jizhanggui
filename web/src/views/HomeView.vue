<template>
  <div>
    <!-- 首页二级模块切换器（桌面右侧悬浮磨砂条 / 窄屏吸顶横向胶囊） -->
    <nav ref="sectionNavRef" class="section-nav" aria-label="首页模块切换">
      <a
        v-for="sec in sections"
        :key="sec.id"
        :href="'#' + sec.id"
        class="sec-link"
        :class="{ active: activeSec === sec.id }"
        @click.prevent="scrollToSec(sec.id)"
      >
        <span class="sec-dot"></span>
        <span>{{ sec.label }}</span>
      </a>
    </nav>

    <!-- 首屏 Hero -->
    <section class="hero" id="top">
      <div class="container hero-inner">
        <div class="hero-copy">
          <div class="hero-badges-row">
            <div class="hero-badge">网页版 · 安卓 App · Chrome / Edge 插件</div>
            <button type="button" class="hero-beta-pill" @click="store.supportModalOpen = true">
              内测期间免费体验 · 扫码领会员码 →
            </button>
          </div>
          <h1>你的基金<br><span class="accent">一目了然</span></h1>
          <p class="hero-desc">
            把分散在支付宝、天天基金、理财通和银行的基金收进同一张清单。<br>
            <strong>盘中估值自己算、底层重仓一键穿透、持仓数据留在自己手里。</strong>
          </p>
          <div class="hero-actions">
            <RouterLink to="/app" class="btn btn-primary hero-btn-main">立即开始使用 →</RouterLink>
            <a href="#platforms" class="btn btn-ghost" @click.prevent="scrollToSec('platforms')">下载 App / 插件 ↓</a>
            <a href="#highlights" class="btn btn-ghost" @click.prevent="scrollToSec('highlights')">查看核心亮点</a>
          </div>
          <div class="hero-points">
            <span>✓ 免费免注册</span>
            <span>✓ 免费版零上传</span>
            <span>✓ 会员 AES-256 加密同步</span>
            <span>✓ 零广告不荐基</span>
          </div>
        </div>
        <div
          class="hero-visual"
          @mouseenter="pauseCarousel"
          @mouseleave="resumeCarousel"
        >
          <div class="hero-carousel">
            <div
              class="shot-phone shot-clickable"
              title="点击或左右滑动切换预览画面"
              @click="nextSlide"
              @touchstart.passive="onCarouselTouchStart"
              @touchend.passive="onCarouselTouchEnd"
            >
              <Transition name="shot-swap" mode="out-in">
                <img
                  :key="heroSlides[heroSlideIdx].src"
                  :src="heroSlides[heroSlideIdx].src"
                  :alt="heroSlides[heroSlideIdx].alt"
                >
              </Transition>
            </div>
            <div class="shot-switcher" role="tablist" aria-label="切换预览界面">
              <button
                v-for="(s, idx) in heroSlides"
                :key="s.key"
                type="button"
                class="shot-tab"
                :class="{ active: heroSlideIdx === idx }"
                @click="selectSlide(idx)"
              >
                <span class="shot-tab-dot"></span>
                <span>{{ s.label }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 首屏底部 4 项硬指标信任带 -->
      <div class="container">
        <div class="hero-pillars">
          <div class="pillar">
            <strong>0 第三方估值依赖</strong>
            <span>基于权威公开数据独立测算，稳定不失效</span>
          </div>
          <div class="pillar">
            <strong>多端加密互通</strong>
            <span>网页、安卓 App、Chrome/Edge 插件同步</span>
          </div>
          <div class="pillar">
            <strong>本地 AES-256 加密</strong>
            <span>免费纯本机，会员持仓本地加密后再同步</span>
          </div>
          <div class="pillar">
            <strong>0 广告 · 0 荐基</strong>
            <span>不建群、不弹窗、不导流开户的纯粹工具</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 核心亮点 Bento 矩阵 -->
    <section class="section section-alt" id="highlights">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">核心亮点</span>
          <h2>为什么基掌柜不一样</h2>
          <p>不拼花哨社区，把基金记账与盘中参考里最痛的 4 件事做到位</p>
        </div>

        <div class="bento-grid">
          <!-- 大卡 1：估值独立计算（曜石高亮，跨 2 列） -->
          <article class="bento-card bento-span-2 bento-obsidian">
            <div class="bento-tag">独立估值引擎 · 多源容灾</div>
            <h3>盘中参考估值，独立稳定计算</h3>
            <p>
              不依赖随时可能停服的第三方基金估值接口。基于权威公开市场数据与基金定期披露信息独立测算；交易时段定时更新，非交易时段自动切回官方收盘净值，服务长期稳定可用。
            </p>
            <div class="formula-box">
              <div class="formula-line">
                <span>核心机制</span>
                <code>权威公开市场数据 + 基金定期披露信息 → 盘中实时参考测算</code>
              </div>
              <div class="formula-meta">
                <span>权威公开数据源</span>
                <span>·</span>
                <span>多源容灾自动切换</span>
                <span>·</span>
                <span>收盘自动对齐官方净值</span>
              </div>
            </div>
            <p class="bento-footnote">* 估算值仅供参考，以基金管理人正式公布的官方净值为准，不构成投资建议。</p>
          </article>

          <!-- 大卡 2：隐私与加密 -->
          <article class="bento-card bento-privacy">
            <div class="bento-tag">隐私优先设计</div>
            <h3>把持仓隐私权，真正交还给你</h3>
            <p>无需手机号注册，不用绑定任何券商或基金账户。</p>
            <ul class="bento-list">
              <li><strong>免费版纯本地</strong>：自选、份额与成本只存在你的设备本地，零上传。</li>
              <li><strong>会员本地 AES-256 加密同步</strong>：开启持仓同步后，份额与成本先在本地加密成密文再中转，关闭开关即清除云端密文。</li>
              <li><strong>穿透体检零金额传输</strong>：仅在本地算好持仓占比后再汇总分析，绝不上传金额。</li>
            </ul>
          </article>

          <!-- 亮点卡 3：组合重仓穿透体检 -->
          <article class="bento-card">
            <div class="bento-tag">穿透查重 · 板块暴露</div>
            <h3>组合穿透体检，一眼看清真实仓位</h3>
            <p>买了五六只名字不同的基金，底层可能都在重仓同一批股票。一键合并穿透前十大重仓股，直观看清重复持仓与真实板块分布。</p>
            <div class="mini-xray" aria-hidden="true">
              <div class="xray-row">
                <div class="xray-top"><span>底层重合重仓股示例</span><strong>3 只共同重仓</strong></div>
                <div class="xray-track"><div class="xray-fill" style="width:76%"></div></div>
              </div>
              <div class="xray-row">
                <div class="xray-top"><span>真实板块暴露分布</span><strong>消费 · 科技 · 金融</strong></div>
                <div class="xray-track"><div class="xray-fill alt" style="width:58%"></div></div>
              </div>
            </div>
          </article>

          <!-- 亮点卡 4：多平台汇总记账 -->
          <article class="bento-card">
            <div class="bento-tag">跨渠道统一管理</div>
            <h3>多平台持仓，收进一张清爽总表</h3>
            <p>把分散在各处买的基金按渠道分组归类，自动汇总总市值、当日估算参考与累计盈亏，支持拖拽排序、批量改分组与 CSV 导入导出。</p>
            <div class="plat-badges">
              <span class="pb"><i style="background:#1677ff"></i>支付宝</span>
              <span class="pb"><i style="background:#e11d48"></i>天天基金</span>
              <span class="pb"><i style="background:#059669"></i>理财通</span>
              <span class="pb"><i style="background:#7c3aed"></i>银行渠道</span>
              <span class="pb"><i style="background:#64748b"></i>自定义分组</span>
            </div>
          </article>

          <!-- 亮点卡 5：克制与暗夜终端 -->
          <article class="bento-card">
            <div class="bento-tag">纯粹工具体验</div>
            <h3>零广告、不荐基，支持暗夜看盘终端</h3>
            <p>没有弹窗促销、没有社区噪音、不做涨跌榜诱导交易。支持一键切换深色暗夜终端，本地缓存秒开，断网也能保留上次数据。</p>
            <div class="mini-pills">
              <span>红涨绿跌</span>
              <span>一键暗夜</span>
              <span>离线缓存</span>
              <span>删除 5 秒撤销</span>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- 全端覆盖与下载入口 -->
    <section class="section" id="platforms">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">多端使用</span>
          <h2>电脑、手机、浏览器插件，随手打开都能用</h2>
          <p>同一激活码支持绑定 3 台设备，自选、分组与本地加密持仓自动同步</p>
        </div>

        <div class="client-grid">
          <article class="client-card">
            <div class="client-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="3" />
                <path d="M2 9h20M7 4v5" />
              </svg>
            </div>
            <div class="client-tag">Chrome / Edge 扩展</div>
            <h3>浏览器插件</h3>
            <p>任意网页按 <code>Alt+J</code> 随时看盘、记持仓，不用切换标签页；扩展图标实时显示今日均涨跌。</p>
            <div class="client-foot">
              <button type="button" class="btn btn-ghost btn-client" @click="handleDownload('extension')">
                下载浏览器插件 ↓
              </button>
              <span class="client-note">支持 Chrome / Edge</span>
            </div>
          </article>

          <article class="client-card">
            <div class="client-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="6" y="2" width="12" height="20" rx="2.5" />
                <path d="M11 18h2" />
              </svg>
            </div>
            <div class="client-tag">独立安装包 · 暂仅支持安卓</div>
            <h3>手机 App</h3>
            <p>装在手机里随时查自选与盈亏，原生滑动手感，无广告不打扰。iOS 用户可用 Safari 添加到主屏幕全屏使用。</p>
            <div class="client-foot">
              <button type="button" class="btn btn-ghost btn-client" @click="handleDownload('android')">
                下载安卓 App (APK) ↓
              </button>
              <span class="client-note">暂仅支持 Android</span>
            </div>
          </article>

          <article class="client-card">
            <div class="client-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="12" rx="2" />
                <path d="M8 20h8M12 16v4" />
              </svg>
            </div>
            <div class="client-tag">免下载 · 免注册</div>
            <h3>网页版</h3>
            <p>电脑与手机浏览器打开即用，适合批量导入自选、按渠道分组整理和查看组合穿透体检。</p>
            <div class="client-foot">
              <RouterLink to="/app" class="btn btn-primary btn-client">进入自选 →</RouterLink>
              <span class="client-note">无需安装</span>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- 界面一览 -->
    <section class="section section-alt" id="screens">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">界面一览</span>
          <h2>打开就是干净的数据，没有多余打扰</h2>
          <p>工具页真实界面：自选分组看盘与组合重仓穿透一目了然</p>
        </div>
        <div class="shot-stage">
          <div>
            <div class="shot-phone"><img src="/assets/shot-home.webp" loading="lazy" alt="基掌柜自选看盘与渠道分组界面"></div>
            <div class="shot-cap">① 自选看盘：大盘指数、估算涨跌、渠道分组与持仓汇总</div>
          </div>
          <div>
            <div class="shot-phone"><img src="/assets/shot-diagnose.webp" loading="lazy" alt="基掌柜组合穿透体检界面"></div>
            <div class="shot-cap">② 穿透体检：底层重仓股查重、板块暴露与集中度摘要</div>
          </div>
        </div>
      </div>
    </section>

    <!-- 痛点对比 -->
    <section class="section" id="compare">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">体验对比</span>
          <h2>告别在几个理财 App 之间来回切</h2>
          <p>把看盘、记账和重仓核查浓缩进一个轻量、克制的个人工具里</p>
        </div>

        <!-- 桌面端三列完整对比表 -->
        <div class="compare-wrap desktop-compare">
          <table class="compare-table">
            <thead>
              <tr>
                <th>日常场景</th>
                <th>多 App 分散查看 / 手工表格</th>
                <th class="col-jzg">基掌柜</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in compareRows" :key="row.scene">
                <td>{{ row.scene }}</td>
                <td>{{ row.other }}</td>
                <td class="col-jzg">✓ {{ row.jzg }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 移动端可切换对比卡（默认显示基掌柜优势，一键切换对比传统方式，0 横滑） -->
        <div class="mobile-compare">
          <div class="m-cmp-tabs" role="tablist" aria-label="切换对比视角">
            <button
              type="button"
              class="m-cmp-tab"
              :class="{ active: compareSide === 'jzg' }"
              @click="compareSide = 'jzg'"
            >
              基掌柜优势
            </button>
            <button
              type="button"
              class="m-cmp-tab"
              :class="{ active: compareSide === 'other' }"
              @click="compareSide = 'other'"
            >
              传统多 App / 表格
            </button>
          </div>
          <div class="m-cmp-list" :class="compareSide">
            <div v-for="row in compareRows" :key="row.scene" class="m-cmp-item">
              <div class="m-cmp-scene">{{ row.scene }}</div>
              <div class="m-cmp-val">
                <span class="m-cmp-ico">{{ compareSide === 'jzg' ? '✓' : '·' }}</span>
                <span>{{ compareSide === 'jzg' ? row.jzg : row.other }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 使用步骤 -->
    <section class="section section-alt" id="how">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">三步上手</span>
          <h2>10 秒建好你的个人基金账本</h2>
          <p>无需下载安装包，也不用注册账号，打开就能开始</p>
        </div>
        <div class="steps">
          <div class="step">
            <div class="step-num">1</div>
            <h3>打开即用</h3>
            <p>点击「立即开始使用」，免注册进入自选清单，默认零上传。</p>
          </div>
          <div class="step">
            <div class="step-num">2</div>
            <h3>搜代码或批量导入</h3>
            <p>输入 6 位代码或基金名称添加，也支持一次粘贴 CSV/文本批量录入。</p>
          </div>
          <div class="step">
            <div class="step-num">3</div>
            <h3>分组记账与穿透体检</h3>
            <p>记录份额、成本与所属渠道，随时查看盘中参考与底层重仓重合度。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 开始使用 CTA -->
    <section class="section" id="start">
      <div class="container">
        <div class="start-card">
          <div class="start-copy">
            <span class="eyebrow">立即开始</span>
            <h2>把你的基金，装进一个干净的工具</h2>
            <p>免费版支持 10 只自选、盘中自算估值、本地持仓记账与基础穿透体检。<br>无需注册、零广告，现在打开浏览器就能体验。</p>
            <p class="start-tip">需要 100 只自选、完整穿透报告、60 秒刷新与多端加密云同步，支持按月、半年或按年灵活开通会员。</p>
            <div class="start-actions">
              <RouterLink to="/app" class="btn btn-primary">进入自选 →</RouterLink>
              <a href="#platforms" class="btn btn-ghost start-ghost" @click.prevent="scrollToSec('platforms')">下载 App / 插件</a>
              <RouterLink to="/pricing" class="btn btn-ghost start-ghost">查看会员方案</RouterLink>
            </div>
          </div>
          <div class="qr-wrap">
            <div class="qr-placeholder">
              <img class="brand-logo" src="/assets/logo.png" alt="基掌柜" style="width:72px;height:72px;">
              <span class="qr-text">基掌柜</span>
            </div>
            <p class="qr-caption">免费使用 · 无需注册</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 常见问题 -->
    <section class="section section-alt" id="faq">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">常见问题</span>
          <h2>你可能想知道</h2>
        </div>
        <div class="faq-list">
          <details
            v-for="(item, idx) in faqs"
            :key="idx"
            class="faq-item"
            :open="openFaq === idx"
            @click.prevent="openFaq = openFaq === idx ? -1 : idx"
          >
            <summary>{{ item.q }}</summary>
            <p>
              {{ item.a }}
              <RouterLink v-if="item.linkTo" :to="item.linkTo" style="color:var(--brand);">{{ item.linkText }}</RouterLink>
            </p>
          </details>
        </div>
      </div>
    </section>

    <!-- 下载引导弹层（正式发布链接填入 downloads.js 前的友好说明） -->
    <div class="modal-mask" :class="{ show: dlModal.open }" @click.self="dlModal.open = false">
      <div class="modal">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="modal-head">
          <h2>{{ dlModal.title }}</h2>
          <button class="modal-close" type="button" @click="dlModal.open = false">×</button>
        </div>
        <div class="modal-body">
          <p style="font-size:13.5px;color:var(--ink-2);line-height:1.75;">{{ dlModal.desc }}</p>
          <p v-if="dlModal.tip" class="modal-hint" style="margin-top:10px;">{{ dlModal.tip }}</p>
        </div>
        <div class="modal-foot">
          <button class="btn-ghost" type="button" @click="dlModal.open = false">知道了</button>
          <RouterLink to="/app" class="btn-primary" @click="dlModal.open = false">先用网页版 →</RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { DOWNLOADS } from '../utils/downloads'
import { useFundStore } from '../stores/fund'

const store = useFundStore()

const dlModal = reactive({ open: false, title: '', desc: '', tip: '' })

function handleDownload(kind) {
  if (kind === 'android') {
    if (DOWNLOADS.androidApkUrl) {
      window.open(DOWNLOADS.androidApkUrl, '_blank', 'noopener')
      return
    }
    dlModal.title = '下载安卓 App（暂仅支持 Android）'
    dlModal.desc = '安卓安装包（APK）即将随正式版同步上架发布。下载后直接安装即可使用，无需应用市场。'
    dlModal.tip = '当前也可直接用手机浏览器进入网页版，点「添加到桌面 / 主屏幕」即可全屏体验；iOS 用户同样支持 Safari 添加到主屏幕。'
    dlModal.open = true
    return
  }
  if (DOWNLOADS.extensionZipUrl) {
    window.open(DOWNLOADS.extensionZipUrl, '_blank', 'noopener')
    return
  }
  dlModal.title = '下载浏览器插件（Chrome / Edge）'
  dlModal.desc = '浏览器扩展包即将随正式版同步提供下载。下载解压后，打开 chrome://extensions（或 edge://extensions）开启「开发者模式」，点「加载已解压的扩展程序」即可使用。'
  dlModal.tip = '安装后在任意网页按 Alt+J 即可一键唤起横版看盘终端。'
  dlModal.open = true
}

const sections = [
  { id: 'top', label: '概览' },
  { id: 'highlights', label: '核心亮点' },
  { id: 'platforms', label: '多端下载' },
  { id: 'screens', label: '界面一览' },
  { id: 'compare', label: '体验对比' },
  { id: 'faq', label: '常见问题' },
]

const faqs = [
  {
    q: '基掌柜是收费的吗？免费版够用吗？',
    a: '基础功能免费且无广告。免费版支持 10 只自选、盘中自算估值、多平台本地持仓记账、本地批量导入与基础穿透体检。会员提供 100 只自选、完整穿透体检报告、60 秒刷新与盘中实时盈亏、多设备加密云同步和 CSV 导出，支持 1 个月、半年、1 年三种周期，详见',
    linkTo: '/pricing',
    linkText: '会员权益页',
  },
  {
    q: '盘中估值是怎么算的？和官方净值会有偏差吗？',
    a: '我们基于权威公开市场数据与基金定期披露信息独立测算盘中参考估值，不依赖第三方基金估值接口。由于基金定期披露存在时间滞后、持仓动态变化等客观原因，估值与最终官方净值存在偏差是行业普遍现象，实际净值一律以基金公司正式公布为准。本工具不构成任何投资建议。',
  },
  {
    q: '需要注册账号吗？持仓份额和金额安全吗？',
    a: '无需注册账号。免费版自选与持仓只存在你自己的设备本地，不上传服务器。会员开启云同步后，默认同步基金代码、标签与平台分组，并可按需开关「持仓份额与成本本地 AES-256 加密同步」（在设备本地加密为密文后再中转，关闭开关即清除云端密文）；穿透体检也仅在本地算好占比后再汇总分析，绝不上传金额。详情见',
    linkTo: '/privacy',
    linkText: '隐私政策',
  },
  {
    q: '支持手机 App 和浏览器插件吗？多端怎么同步？',
    a: '网页版支持电脑与手机浏览器直接访问；手机独立 App 暂仅支持安卓（iOS 可通过 Safari 添加到主屏幕全屏使用）；电脑端另提供 Chrome/Edge 浏览器插件（按 Alt+J 快捷唤起）。会员在最多 3 台设备上输入同一个激活码，即可在电脑、手机和浏览器插件间自动同步自选、分组与本地加密持仓。',
  },
]

const heroSlides = [
  {
    key: 'watch',
    label: '自选看盘',
    src: '/assets/shot-home.webp',
    alt: '基掌柜自选看盘与渠道分组真实界面',
  },
  {
    key: 'diagnose',
    label: '穿透体检',
    src: '/assets/shot-diagnose.webp',
    alt: '基掌柜组合穿透体检真实界面',
  },
]

const compareSide = ref('jzg')
const compareRows = [
  { scene: '跨渠道看总持仓', other: '要在支付宝、天天、银行间逐个打开心算', jzg: '一张总表按平台分组，自动汇总总市值与盈亏' },
  { scene: '盘中估值参考', other: '多平台已下线展示，或依赖不稳定的第三方接口', jzg: '基于权威公开数据独立测算，多源容灾更稳定' },
  { scene: '查多只基金是否买重', other: '只能一只只点开季报手工对比前十大重仓股', jzg: '一键合并穿透多只基金，直观看清重合股与板块' },
  { scene: '电脑端快捷看一眼', other: '需要掏手机或打开臃肿的财经网页', jzg: '浏览器按 Alt+J 秒开横版终端，看完按 Esc 关' },
  { scene: '数据与隐私归属', other: '强制手机号登录、同步个人资产并推送营销', jzg: '免费纯本机零上传；会员可选本地 AES-256 加密同步' },
  { scene: '界面清爽度', other: '弹窗广告、荐基榜单、社群导流多', jzg: '零广告、零弹窗、不荐基、不导流开户' },
]
const heroSlideIdx = ref(0)
let carouselTimer = null

function startCarousel() {
  clearInterval(carouselTimer)
  carouselTimer = setInterval(() => {
    heroSlideIdx.value = (heroSlideIdx.value + 1) % heroSlides.length
  }, 4500)
}
function pauseCarousel() {
  clearInterval(carouselTimer)
}
function resumeCarousel() {
  startCarousel()
}
function selectSlide(idx) {
  heroSlideIdx.value = idx
  startCarousel()
}
function nextSlide() {
  heroSlideIdx.value = (heroSlideIdx.value + 1) % heroSlides.length
  startCarousel()
}
function prevSlide() {
  heroSlideIdx.value = (heroSlideIdx.value - 1 + heroSlides.length) % heroSlides.length
  startCarousel()
}

let touchStartX = 0
let touchStartY = 0
function onCarouselTouchStart(e) {
  const t = e.touches?.[0]
  if (!t) return
  touchStartX = t.clientX
  touchStartY = t.clientY
}
function onCarouselTouchEnd(e) {
  const t = e.changedTouches?.[0]
  if (!t) return
  const dx = t.clientX - touchStartX
  const dy = Math.abs(t.clientY - touchStartY)
  if (Math.abs(dx) >= 36 && Math.abs(dx) > dy * 1.2) {
    if (dx < 0) nextSlide()
    else prevSlide()
  }
}

const sectionNavRef = ref(null)
const activeSec = ref('top')
const openFaq = ref(0)
let lockedId = ''
let lockTimer = null
let ticking = false

function getVisibleSections() {
  const list = []
  for (const s of sections) {
    const el = document.getElementById(s.id)
    if (el && el.getClientRects().length > 0) {
      list.push({ id: s.id, el })
    }
  }
  return list
}

function syncNavScroll(id) {
  const nav = sectionNavRef.value
  if (!nav || nav.scrollWidth <= nav.clientWidth) return
  const link = nav.querySelector(`.sec-link[href="#${id}"]`)
  if (!link) return
  const targetLeft = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2
  nav.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' })
}

function setActiveSec(id) {
  if (activeSec.value === id) return
  activeSec.value = id
  syncNavScroll(id)
}

function releaseLock() {
  if (!lockedId) return
  lockedId = ''
  clearTimeout(lockTimer)
}

function scrollToSec(id) {
  const el = document.getElementById(id)
  if (!el || el.getClientRects().length === 0) return
  lockedId = id
  setActiveSec(id)
  clearTimeout(lockTimer)
  lockTimer = setTimeout(() => { lockedId = '' }, 900)
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function updateByScroll() {
  ticking = false
  if (lockedId) { setActiveSec(lockedId); return }
  const visible = getVisibleSections()
  if (!visible.length) return
  const docH = document.documentElement.scrollHeight
  if (window.innerHeight + window.scrollY >= docH - 28) {
    setActiveSec(visible[visible.length - 1].id)
    return
  }
  const focusLine = Math.max(130, Math.round(window.innerHeight * 0.32))
  let current = visible[0].id
  for (const item of visible) {
    if (item.el.getBoundingClientRect().top <= focusLine) current = item.id
  }
  setActiveSec(current)
}

function onScroll() {
  if (!ticking) {
    ticking = true
    requestAnimationFrame(updateByScroll)
  }
}

function onScrollEnd() {
  if (!lockedId) return
  releaseLock()
  updateByScroll()
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('scrollend', onScrollEnd, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  window.addEventListener('touchstart', releaseLock, { passive: true })
  window.addEventListener('wheel', releaseLock, { passive: true })
  updateByScroll()
  startCarousel()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('scrollend', onScrollEnd)
  window.removeEventListener('resize', onScroll)
  window.removeEventListener('touchstart', releaseLock)
  window.removeEventListener('wheel', releaseLock)
  clearTimeout(lockTimer)
  clearInterval(carouselTimer)
})
</script>
