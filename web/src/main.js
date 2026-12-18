import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'

import './styles/style.css'
import './styles/app.css'
import './styles/mockups.css'
import './styles/legal.css'
import './styles/vue-transitions.css'

// 禁止浏览器刷新时自动恢复旧滚动位置，避免异步内容渲染导致“随机跳屏”
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual'
}
window.scrollTo(0, 0)

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
