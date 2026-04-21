import { computed } from 'vue'
import { POS_START_X } from '../constants/field.js'
import { classifyPosition } from '../utils/classify.js'

/**
 * Provides the heatmap data layer: target points, corridor points, and the
 * two-pass KDE result consumed by renderHeatmap().
 *
 * @param {import('vue').ComputedRef} scenarioData - filtered play rows
 */
export function useHeatmap(scenarioData) {
  // All positive-EPA targeted plays in the scenario — no route filter needed.
  // Decoupled from recommended routes so the heatmap appears on any down
  // that has enough positive-EPA data, not just when positions hit MIN_SAMPLE.
  const heatmapTargets = computed(() =>
    scenarioData.value.filter(d => d.target && d.epa > 0)
  )

  const hasStrikeCorridor = computed(() => heatmapTargets.value.length >= 3)

  return { heatmapTargets, hasStrikeCorridor, computeThrowHeatmap }
}

// ── Internal: point building ──────────────────────────────────────
/**
 * Splits targets into two point sets:
 *   corridorPts — ghost points sampled along the route path (low weight)
 *   targetPts   — actual throw destinations (full weight)
 */
function buildHeatmapPoints(targets) {
  const corridorPts = []
  const targetPts   = []

  for (const t of targets) {
    const weight = Math.max(t.epa, 0)
    if (weight === 0) continue

    const group = classifyPosition(t)
    const sx    = group ? (POS_START_X[group] ?? 0) : 0
    const side  = group && group.startsWith('FIELD') ? -1 : 1
    const correctedPassWidth = side * Math.abs(t.pass_width)
    const rd = t.route_depth
    const pd = t.pass_depth

    // Layer B: throw destination — highest weight
    targetPts.push({ x: correctedPassWidth, y: pd, weight: weight * 1.0 })

    // Layer A: corridor ghost points along the route trajectory
    corridorPts.push({ x: sx,                                               y: rd * 0.25,             weight: weight * 0.08 })
    corridorPts.push({ x: sx,                                               y: rd * 0.55,             weight: weight * 0.10 })
    corridorPts.push({ x: sx,                                               y: rd,                    weight: weight * 0.15 })
    corridorPts.push({ x: sx + (correctedPassWidth - sx) * 0.50,            y: rd + (pd - rd) * 0.50, weight: weight * 0.18 })
    corridorPts.push({ x: sx + (correctedPassWidth - sx) * 0.75,            y: rd + (pd - rd) * 0.75, weight: weight * 0.22 })
  }

  return { corridorPts, targetPts }
}

// ── Internal: kernel density estimation ──────────────────────────
function kernelDensity(pts, gridW, gridH, xMin, yMin, dx, dy, bandwidth) {
  const bw2inv      = 1 / (2 * bandwidth * bandwidth)
  const totalWeight = pts.reduce((s, p) => s + p.weight, 0)
  if (totalWeight === 0) return { grid: [], maxVal: 0 }

  const grid = []
  let maxVal = 0

  for (let j = 0; j < gridH; j++) {
    for (let i = 0; i < gridW; i++) {
      const cx = xMin + (i + 0.5) * dx
      const cy = yMin + (j + 0.5) * dy
      let density = 0
      for (const p of pts) {
        const ddx = p.x - cx, ddy = p.y - cy
        density += p.weight * Math.exp(-(ddx*ddx + ddy*ddy) * bw2inv)
      }
      density /= totalWeight
      if (density > maxVal) maxVal = density
      grid.push({ i, j, cx, cy, density })
    }
  }

  return { grid, maxVal }
}

// ── Exported: full heatmap computation ───────────────────────────
/**
 * Runs two KDE passes (corridor at bandwidth 3.0, targets at 1.8) and
 * returns grids + max values for the renderer.
 * Returns null if there isn't enough data.
 *
 * @param {object[]} targets - positive-EPA targeted plays
 */
export function computeThrowHeatmap(targets) {
  if (targets.length < 3) return null

  const { corridorPts, targetPts } = buildHeatmapPoints(targets)
  if (corridorPts.length + targetPts.length < 5) return null

  const gridW = 50, gridH = 44
  const xMin = -35, xMax = 35, yMin = -2, yMax = 45
  const dx = (xMax - xMin) / gridW
  const dy = (yMax - yMin) / gridH

  const corridorResult = kernelDensity(corridorPts, gridW, gridH, xMin, yMin, dx, dy, 3.0)
  const targetResult   = kernelDensity(targetPts,   gridW, gridH, xMin, yMin, dx, dy, 1.8)

  return {
    corridorGrid: corridorResult.grid,
    targetGrid:   targetResult.grid,
    corridorMax:  corridorResult.maxVal,
    targetMax:    targetResult.maxVal,
    gridW, gridH, xMin, yMin, dx, dy,
  }
}