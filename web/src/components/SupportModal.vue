<template>
  <div class="modal-mask" :class="{ show: store.supportModalOpen }" @click.self="close">
    <div class="modal" style="max-width:400px;">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>联系基掌柜客服</h2>
        <button class="modal-close" type="button" @click="close">×</button>
      </div>
      <div class="modal-body" style="text-align:center;">
        <div class="support-qr-box">
          <img
            src="/assets/wechat-support.webp"
            alt="基掌柜微信客服二维码"
            loading="lazy"
            class="support-qr-img"
          >
        </div>
        <p class="support-qr-tip">微信扫码或长按识别，添加「基掌柜客服」</p>
        <ul class="support-qr-list">
          <li><strong>内测福利：</strong>内测期间可免费领取 Pro 会员体验码</li>
          <li><strong>会员与退款：</strong>会员开通、设备解绑及 7 天内无理由退款</li>
          <li><strong>问题反馈：</strong>基金数据异常排查、功能建议与使用咨询</li>
        </ul>
      </div>
      <div class="modal-foot">
        <button class="btn-primary" type="button" style="width:100%;" @click="close">我知道了</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useFundStore } from '../stores/fund'

const store = useFundStore()
function close() {
  store.supportModalOpen = false
}
</script>

<style scoped>
.support-qr-box {
  width: 220px;
  margin: 4px auto 12px;
  padding: 10px;
  background: #ffffff;
  border-radius: 14px;
  border: 1px solid var(--line);
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
}
.support-qr-img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 8px;
}
.support-qr-tip {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 12px;
}
.support-qr-list {
  list-style: none;
  padding: 10px 12px;
  margin: 0;
  text-align: left;
  background: var(--surface-2);
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.75;
  color: var(--ink-2);
}
.support-qr-list li + li {
  margin-top: 2px;
}
.support-qr-list strong {
  color: var(--ink);
}
</style>
