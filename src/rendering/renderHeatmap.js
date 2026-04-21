import * as d3 from 'd3'
import { computeThrowHeatmap } from '../composables/useHeatmap.js'
import { toScreen } from '../utils/geometry.js'

/**
 * Draws the two-layer strike corridor heatmap onto a D3 group.
 * Layer A (corridor): broad gold gradient along the route path.
 * Layer B (target):   tight red hotspot at actual throw locations.
 *
 * The SVG rect Y positions are computed correctly by calling toScreen()
 * separately for the top and bottom of each cell, since toScreen() flips
 * the Y axis (field Y increases upfield; SVG Y increases downward).
 *
 * @param {d3.Selection} g         - D3 group to append into
 * @param {object[]}     targets   - positive-EPA targeted plays
 * @returns {d3.Selection | null}  - the heatmap group (for fade-in animation), or null
 */
export function renderHeatmap(g, targets) {
  const heatmap = computeThrowHeatmap(targets)
  if (!heatmap) return null

  const { corridorGrid, targetGrid, corridorMax, targetMax, dx, dy } = heatmap

  const corridorScale = d3.scaleLinear()
    .domain([0, corridorMax * 0.4, corridorMax])
    .range(['transparent', 'rgba(255,204,0,0.15)', 'rgba(255,140,0,0.35)'])

  const targetScale = d3.scaleLinear()
    .domain([0, targetMax * 0.3, targetMax * 0.7, targetMax])
    .range(['transparent', 'rgba(255,100,0,0.35)', 'rgba(200,0,0,0.6)', 'rgba(153,0,0,0.85)'])

  const heatG = g.append('g').attr('class', 'heatmap').style('opacity', 0)

  // ── Layer A: corridor (broad, soft gold) ──────────────────────
  corridorGrid.forEach(cell => {
    if (cell.density < corridorMax * 0.08) return

    const screenTop    = toScreen(cell.cx, cell.cy + dy / 2).y
    const screenBottom = toScreen(cell.cx, cell.cy - dy / 2).y
    const screenLeft   = cell.cx - dx / 2

    heatG.append('rect')
      .attr('x', screenLeft)
      .attr('y', screenTop)
      .attr('width', dx)
      .attr('height', Math.max(screenBottom - screenTop, 0))
      .attr('fill', corridorScale(cell.density))
  })

  // ── Layer B: throw destination (tight, vivid red on top) ──────
  targetGrid.forEach(cell => {
    if (cell.density < targetMax * 0.12) return

    const screenTop    = toScreen(cell.cx, cell.cy + dy / 2).y
    const screenBottom = toScreen(cell.cx, cell.cy - dy / 2).y
    const screenLeft   = cell.cx - dx / 2

    heatG.append('rect')
      .attr('x', screenLeft)
      .attr('y', screenTop)
      .attr('width', dx)
      .attr('height', Math.max(screenBottom - screenTop, 0))
      .attr('fill', targetScale(cell.density))
  })

  return heatG
}