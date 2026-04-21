import { ref } from 'vue'
import * as d3 from 'd3'

/**
 * Manages the route click popout: open/close state and data construction.
 *
 * @param {import('vue').Ref} fieldRef     - ref to the field DOM element
 * @param {import('vue').Ref} selectedRoute - ref tracking which route index is active
 */
export function usePopout(fieldRef, selectedRoute) {
  const popout = ref(null)

  function closePopout() {
    popout.value = null
    selectedRoute.value = null

    if (!fieldRef.value) return
    const svg = d3.select(fieldRef.value).select('svg')
    svg.selectAll('[class^="route-main"]').attr('opacity', 0.9)
    svg.selectAll('[class^="route-glow"]').attr('opacity', 0.2)
    svg.selectAll('[class^="route-dot"]').attr('opacity', 0.9)
    svg.selectAll('[class^="route-label"]').attr('opacity', 1)
  }

  /**
   * Constructs all data needed by the popout panel from a position, its
   * best route stats, and the raw plays for that route.
   */
  function buildPopoutData(pos, r, routePlays) {
    const targets = routePlays.filter(d => d.target)
    const catches = targets.filter(d => d.complete_pass)

    const avgYac = catches.length > 0
      ? (catches.reduce((s, d) => s + (d.yards_after_catch || 0), 0) / catches.length).toFixed(1)
      : 'N/A'

    // Top receivers by catch count
    const receiverMap = {}
    catches.forEach(d => {
      receiverMap[d.player_name] = (receiverMap[d.player_name] || 0) + 1
    })
    const topReceivers = Object.entries(receiverMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)

    // EPA histogram (bucketed to 0.5)
    const epaBuckets = {}
    routePlays.forEach(d => {
      const bucket = Math.round(d.epa * 2) / 2
      epaBuckets[bucket] = (epaBuckets[bucket] || 0) + 1
    })
    const epaDistribution = Object.entries(epaBuckets)
      .map(([k, v]) => ({ bucket: parseFloat(k), count: v }))
      .sort((a, b) => a.bucket - b.bucket)

    // Weekly EPA trend
    const weekMap = {}, weekCountMap = {}
    routePlays.forEach(d => {
      const w = d.week_x
      if (w == null) return
      if (!weekMap[w]) { weekMap[w] = 0; weekCountMap[w] = 0 }
      weekMap[w] += d.epa
      weekCountMap[w]++
    })
    const weeklyEpa = Object.keys(weekMap)
      .map(w => ({ week: parseInt(w), avgEpa: weekMap[w] / weekCountMap[w] }))
      .sort((a, b) => a.week - b.week)

    // Pass result breakdown (pie chart)
    const resultMap = {}
    targets.forEach(d => {
      const res = d.pass_result || 'UNKNOWN'
      resultMap[res] = (resultMap[res] || 0) + 1
    })
    const passResults = Object.entries(resultMap)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)

    return {
      posLabel:      pos.label,
      routeName:     r.routeName,
      color:         pos.color,
      avgEpa:        r.avgEpa.toFixed(3),
      catchRate:     r.catchRate.toFixed(0),
      count:         routePlays.length,
      targets:       targets.length,
      catches:       catches.length,
      avgYac,
      avgDepth:      r.avgPassDepth.toFixed(1),
      avgRouteDepth: r.avgRouteDepth.toFixed(1),
      topReceivers,
      epaDistribution,
      weeklyEpa,
      passResults,
    }
  }

  return { popout, closePopout, buildPopoutData }
}