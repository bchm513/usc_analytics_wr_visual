import { PIE_COLORS } from '../constants/field.js'

// ── Debounce ──────────────────────────────────────────────────────
export function debounce(fn, delay) {
  let timeout
  return (...args) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => fn(...args), delay)
  }
}

// ── EPA Distribution histogram helpers ───────────────────────────
export function epaChartX(bucket, dist) {
  if (dist.length < 2) return 140
  const min = dist[0].bucket, max = dist[dist.length - 1].bucket
  const range = max - min || 1
  return 20 + ((bucket - min) / range) * 240
}

export function epaBarWidth(dist) {
  if (dist.length < 2) return 20
  return Math.max((240 / dist.length) * 0.85, 2)
}

export function epaBarHeight(count, dist) {
  const maxCount = Math.max(...dist.map(d => d.count), 1)
  return (count / maxCount) * 110
}

// ── Weekly EPA line chart helpers ─────────────────────────────────
export function weekChartX(week, weeks) {
  if (weeks.length < 2) return 140
  const min = weeks[0].week, max = weeks[weeks.length - 1].week
  const range = max - min || 1
  return 20 + ((week - min) / range) * 250
}

export function weekChartY(epa, weeks) {
  const vals = weeks.map(w => w.avgEpa)
  const min = Math.min(...vals, 0), max = Math.max(...vals, 0)
  const range = max - min || 1
  return 15 + (1 - (epa - min) / range) * 75
}

export function weekLinePath(weeks) {
  return weeks.map((pt, i) => {
    const x = weekChartX(pt.week, weeks)
    const y = weekChartY(pt.avgEpa, weeks)
    return `${i === 0 ? 'M' : 'L'}${x},${y}`
  }).join(' ')
}

export function weekAreaPath(weeks) {
  if (weeks.length === 0) return ''
  const zeroY   = weekChartY(0, weeks)
  const line    = weekLinePath(weeks)
  const lastX   = weekChartX(weeks[weeks.length - 1].week, weeks)
  const firstX  = weekChartX(weeks[0].week, weeks)
  return `${line} L${lastX},${zeroY} L${firstX},${zeroY} Z`
}

// ── Pie chart slice geometry ──────────────────────────────────────
export function pieSlices(results) {
  const total = results.reduce((s, r) => s + r.count, 0)
  if (total === 0) return []
  let startAngle = -Math.PI / 2
  return results.map((r, i) => {
    const angle    = (r.count / total) * 2 * Math.PI
    const endAngle = startAngle + angle
    const r1 = 42
    const x1 = Math.cos(startAngle) * r1, y1 = Math.sin(startAngle) * r1
    const x2 = Math.cos(endAngle)   * r1, y2 = Math.sin(endAngle)   * r1
    const largeArc = angle > Math.PI ? 1 : 0
    const d = `M0,0 L${x1},${y1} A${r1},${r1} 0 ${largeArc} 1 ${x2},${y2} Z`
    startAngle = endAngle
    return { d, color: PIE_COLORS[i % PIE_COLORS.length] }
  })
}