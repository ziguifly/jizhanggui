/* 平滑卸载版 Service Worker（不拦截任何请求）
 * 用于替曾访问过旧版本的浏览器自动清理缓存并注销 SW
 */
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        clients.forEach((client) => {
          if (client.url && 'navigate' in client) client.navigate(client.url)
        })
      })
  )
})
