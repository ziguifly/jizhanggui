/**
 * 基掌柜 · 共享金融计算核心（持仓盈亏 / 金额反算 / 补仓试算 / 交易流水重算）
 * 纯函数、零依赖，供 Web 前端、浏览器扩展与单元测试共同引用。
 */

/** 计算单只基金的本地持仓市值与盈亏 */
export function calcHoldingMetrics(it, fund, isMember = false) {
  if (!it || !(Number(it.shares) > 0) || !fund || fund.error) return null
  const shares = Number(it.shares)
  const nav = Number(fund.nav)
  if (!(nav > 0)) return null
  const est = Number(fund.estimate)
  const price = isMember && Number.isFinite(est) && est > 0 ? est : nav
  const marketValue = price * shares
  const baseCost = Number(it.cost) > 0 ? Number(it.cost) : nav
  const totalProfit = (price - baseCost) * shares
  const totalCost = baseCost * shares
  const totalRate = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0
  const estRate = Number.isFinite(Number(fund.estimateRate)) ? Number(fund.estimateRate) : 0

  let dayProfit = 0
  if (fund.realtime) {
    dayProfit = nav * (estRate / 100) * shares
  } else {
    const denom = 1 + estRate / 100
    const prevNav = denom > 0 ? nav / denom : nav
    dayProfit = (nav - prevNav) * shares
  }
  return { price, marketValue, totalCost, totalProfit, totalRate, dayProfit }
}

/**
 * 按「当前持有金额 + 累计持有收益」反算份额与成本价
 * @param {number} amount 当前持有金额（元）
 * @param {number} profit 累计持有收益（元，可正可负可为 0）
 * @param {number} refNav 当前参考净值/估值
 * @returns {{ ok: boolean, shares?: number, cost?: number, msg?: string }}
 */
export function reverseHoldingFromAmount(amount, profit, refNav) {
  const amt = Number(amount)
  const pnl = Number.isFinite(Number(profit)) ? Number(profit) : 0
  const nav = Number(refNav)
  if (!(amt > 0)) return { ok: false, msg: '请输入大于 0 的持有金额' }
  if (!(nav > 0)) return { ok: false, msg: '缺少有效参考净值，请稍后重试' }
  const principal = amt - pnl
  if (!(principal > 0)) return { ok: false, msg: '累计收益不能大于等于持有金额' }
  const shares = Number((amt / nav).toFixed(2))
  const cost = Number((principal / shares).toFixed(4))
  return { ok: true, shares, cost }
}

/**
 * 本地补仓 / 回本试算器（支持按补仓金额或目标成本价试算）
 * @param {{ shares: number, cost: number, currentNav: number, addAmount?: number, targetCost?: number }} params
 */
export function simulateAddPosition({ shares, cost, currentNav, addAmount = 0, targetCost = 0 }) {
  const curShares = Number(shares)
  const curCost = Number(cost)
  const nav = Number(currentNav)
  if (!(curShares > 0) || !(curCost > 0) || !(nav > 0)) {
    return { ok: false, msg: '需先填写有效持仓份额与成本价' }
  }

  const curPrincipal = curShares * curCost
  let buyAmount = Number(addAmount) || 0

  // 若指定了目标成本价且未指定补仓金额，反推所需补仓金额
  if (!(buyAmount > 0) && Number(targetCost) > 0) {
    const tc = Number(targetCost)
    if (curCost <= nav) {
      return { ok: false, msg: '当前已处于浮盈状态，无需摊薄成本' }
    }
    if (tc <= nav || tc >= curCost) {
      return { ok: false, msg: `目标成本需介于现价(${nav.toFixed(4)})与原成本(${curCost.toFixed(4)})之间` }
    }
    // (curShares * curCost + buyShares * nav) / (curShares + buyShares) = tc
    const buyShares = (curShares * (curCost - tc)) / (tc - nav)
    buyAmount = buyShares * nav
  }

  if (!(buyAmount > 0)) return { ok: false, msg: '请输入计划补仓金额或目标成本价' }

  const addedShares = buyAmount / nav
  const newShares = curShares + addedShares
  const newPrincipal = curPrincipal + buyAmount
  const newCost = newPrincipal / newShares
  const needRisePct = newCost > nav ? ((newCost - nav) / nav) * 100 : 0

  return {
    ok: true,
    buyAmount: Number(buyAmount.toFixed(2)),
    addedShares: Number(addedShares.toFixed(2)),
    newShares: Number(newShares.toFixed(2)),
    newPrincipal: Number(newPrincipal.toFixed(2)),
    newCost: Number(newCost.toFixed(4)),
    costDropPct: Number((((curCost - newCost) / curCost) * 100).toFixed(2)),
    needRisePct: Number(needRisePct.toFixed(2)),
  }
}

/**
 * 基于轻交易流水重算单只基金的当前份额、加权成本与累计已落袋收益
 * 支持类型：buy（买入/定投）、sell（卖出）、div_cash（现金分红）、div_reinvest（红利再投）
 * @param {Array<{ date: string, type: string, amount?: number, nav?: number, shares?: number, fee?: number }>} txns
 */
export function recalcHoldingFromTxns(txns) {
  if (!Array.isArray(txns) || txns.length === 0) {
    return { shares: 0, cost: 0, realizedPnl: 0, totalBuy: 0, totalSell: 0, totalDivCash: 0 }
  }
  const sorted = txns.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))

  let shares = 0
  let totalCostAmt = 0
  let realizedPnl = 0
  let totalBuy = 0
  let totalSell = 0
  let totalDivCash = 0

  for (const t of sorted) {
    const type = String(t.type || 'buy')
    const nav = Number(t.nav) || 0
    const fee = Math.max(0, Number(t.fee) || 0)
    const rawAmt = Math.max(0, Number(t.amount) || 0)
    let sh = Math.max(0, Number(t.shares) || 0)

    if (type === 'buy') {
      if (!(sh > 0) && rawAmt > 0 && nav > 0) {
        sh = Math.max(0, rawAmt - fee) / nav
      }
      const spent = rawAmt > 0 ? rawAmt : (sh * nav + fee)
      if (sh > 0) {
        shares += sh
        totalCostAmt += spent
        totalBuy += spent
      }
    } else if (type === 'sell') {
      if (!(sh > 0) && rawAmt > 0 && nav > 0) sh = rawAmt / nav
      const sellShares = Math.min(shares, sh)
      if (sellShares > 0) {
        const avgCost = shares > 0 ? totalCostAmt / shares : 0
        const gross = rawAmt > 0 ? rawAmt : sellShares * nav
        const net = Math.max(0, gross - fee)
        realizedPnl += net - avgCost * sellShares
        totalCostAmt = Math.max(0, totalCostAmt - avgCost * sellShares)
        shares = Math.max(0, shares - sellShares)
        totalSell += net
      }
    } else if (type === 'div_cash') {
      const cash = rawAmt > 0 ? rawAmt : 0
      realizedPnl += cash
      totalDivCash += cash
    } else if (type === 'div_reinvest') {
      if (!(sh > 0) && rawAmt > 0 && nav > 0) sh = rawAmt / nav
      if (sh > 0) {
        // 红利再投增加份额但不增加投入本金，自然摊低持仓成本
        shares += sh
      }
    }
  }

  const finalShares = shares > 0.0001 ? Number(shares.toFixed(2)) : 0
  const finalCost = finalShares > 0 ? Number((totalCostAmt / finalShares).toFixed(4)) : 0
  return {
    shares: finalShares,
    cost: finalCost,
    realizedPnl: Number(realizedPnl.toFixed(2)),
    totalBuy: Number(totalBuy.toFixed(2)),
    totalSell: Number(totalSell.toFixed(2)),
    totalDivCash: Number(totalDivCash.toFixed(2)),
  }
}
