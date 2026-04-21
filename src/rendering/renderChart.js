import * as d3 from 'd3'
import { LOS_SCREEN_Y } from '../constants/field.js'
import { renderField, renderLegend } from './renderField.js'
import { renderHeatmap } from './renderHeatmap.js'
import { renderPositionMarkers, renderCompositeRoutes, renderBackgroundRoutesChunked } from './renderRoutes.js'

/**
 * Main render orchestrator. Called on mount and whenever filters change.
 * Tears down the previous SVG, rebuilds it in the correct layer order:
 *   1. Field scaffold (yard lines, LOS)
 *   2. Heatmap (hidden, fades in after background routes finish)
 *   3. Position LOS markers
 *   4. Composite highlighted routes (animated draw-on)
 *   5. Background ghost routes (streamed via RAF)
 *   6. Legend
 *
 * @param {HTMLElement}   fieldEl          - fieldRef.value
 * @param {object[]}      positionAnalysis - from usePositionAnalysis
 * @param {object[]}      heatmapTargets   - from useHeatmap
 * @param {object}        callbacks        - { onRouteClick, onClose, setProcessing }
 */
export function renderChart(fieldEl, positionAnalysis, heatmapTargets, callbacks) {
  if (!fieldEl) return

  // ── Tear down previous render ─────────────────────────────────
  d3.select(fieldEl).selectAll('*').remove()

  // ── 1. Field scaffold ─────────────────────────────────────────
  const { svg, g } = renderField(fieldEl, d3)

  // ── 2. Heatmap (rendered now but invisible — fades in later) ──
  const heatG = renderHeatmap(g, heatmapTargets)

  // ── 3. Position markers on LOS ───────────────────────────────
  renderPositionMarkers(g, positionAnalysis, LOS_SCREEN_Y)

  // ── 4. Composite highlighted routes ──────────────────────────
  renderCompositeRoutes(g, svg, positionAnalysis, {
    onRouteClick: callbacks.onRouteClick,
  })

  // ── 5. Click-background-to-close ─────────────────────────────
  svg.on('click', () => callbacks.onClose())

  // ── 6. Legend ────────────────────────────────────────────────
  renderLegend(svg, positionAnalysis.filter(p => p.best))

  // ── 7. Stream background routes, then fade in heatmap ────────
  renderBackgroundRoutesChunked(positionAnalysis, g, () => {
    if (heatG) {
      heatG.transition().duration(600).ease(d3.easeQuadIn).style('opacity', 1)
    }
    callbacks.setProcessing(false)
  })
}