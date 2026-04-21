import { computed } from 'vue'
import * as d3 from 'd3'
import { POSITIONS, MIN_SAMPLE } from '../constants/field.js'
import { classifyPosition } from '../utils/classify.js'

/**
 * Derives per-position route statistics from the current scenario data.
 *
 * @param {import('vue').ComputedRef} scenarioData - filtered play rows
 */
export function usePositionAnalysis(scenarioData) {
  // Full analysis: one entry per POSITION, with all route stats and the best route
  const positionAnalysis = computed(() => {
    const data = scenarioData.value
    if (data.length === 0) return []

    // Bucket plays by position group
    const buckets = { BOUNDARY_WR: [], BOUNDARY_SLOT: [], FIELD_SLOT: [], FIELD_WR: [] }
    for (const row of data) {
      const group = classifyPosition(row)
      if (group) buckets[group].push(row)
    }

    return POSITIONS.map(pos => {
      const posPlays = buckets[pos.key]
      if (posPlays.length === 0) return { ...pos, routes: [], best: null, allPlays: [] }

      const groups = d3.group(posPlays, d => d.route_name)
      const routeStats = []

      for (const [routeName, plays] of groups) {
        if (plays.length < MIN_SAMPLE) continue

        const targets = plays.filter(d => d.target)
        const catches = targets.filter(d => d.complete_pass)
        const side    = pos.key.startsWith('FIELD') ? -1 : 1

        routeStats.push({
          routeName,
          count:         plays.length,
          avgEpa:        d3.mean(plays, d => d.epa),
          catchRate:     targets.length > 0 ? (catches.length / targets.length) * 100 : 0,
          avgPassWidth:  side * Math.abs(d3.mean(plays, d => d.pass_width)),
          avgPassDepth:  d3.mean(plays, d => d.pass_depth),
          avgRouteDepth: d3.mean(plays, d => d.route_depth),
        })
      }

      routeStats.sort((a, b) => b.avgEpa - a.avgEpa)

      return {
        ...pos,
        routes:   routeStats,
        best:     routeStats[0] || null,
        allPlays: posPlays,
      }
    })
  })

  // Positions that have a best route, sorted highest EPA first
  const rankedPositions = computed(() =>
    positionAnalysis.value
      .filter(p => p.best)
      .sort((a, b) => b.best.avgEpa - a.best.avgEpa)
  )

  // Positions with no data in the current scenario
  const emptyPositions = computed(() =>
    positionAnalysis.value.filter(p => !p.best)
  )

  return { positionAnalysis, rankedPositions, emptyPositions }
}