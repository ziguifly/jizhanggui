/**
 * 基掌柜 · 共享平台定义与基金项归一化（Web / 扩展 / 测试共源，零依赖）
 */

export const PLATFORMS = [
  { key: 'alipay', name: '支付宝', short: '支', clr: '#1677ff' },
  { key: 'eastmoney', name: '天天基金', short: '天', clr: '#e11d48' },
  { key: 'licaitong', name: '理财通', short: '理', clr: '#059669' },
  { key: 'bank', name: '银行', short: '银', clr: '#7c3aed' },
  { key: 'other', name: '其他', short: '他', clr: '#64748b' },
]

export const PLATFORM_MAP = Object.fromEntries(PLATFORMS.map((p) => [p.key, p]))

export const PLATFORM_NAME_TO_KEY = {
  alipay: 'alipay', '支付宝': 'alipay', '蚂蚁': 'alipay', '蚂蚁财富': 'alipay',
  eastmoney: 'eastmoney', '天天基金': 'eastmoney', '天天': 'eastmoney', '东财': 'eastmoney',
  licaitong: 'licaitong', '理财通': 'licaitong', '微信': 'licaitong', '腾讯理财通': 'licaitong',
  bank: 'bank', '银行': 'bank', '招行': 'bank', '招商银行': 'bank',
  other: 'other', '其他': 'other',
}

export function normalizeItem(it) {
  if (typeof it === 'string') {
    return { code: it.trim(), tag: '', shares: 0, cost: 0, platform: '', updatedAt: 0 }
  }
  return {
    code: String(it?.code || '').trim(),
    tag: String(it?.tag || '').slice(0, 20),
    shares: Number(it?.shares) > 0 ? Number(it.shares) : 0,
    cost: Number(it?.cost) > 0 ? Number(it.cost) : 0,
    platform: PLATFORM_MAP[it?.platform] ? it.platform : '',
    updatedAt: Number(it?.updatedAt) > 0 ? Number(it.updatedAt) : 0,
  }
}
