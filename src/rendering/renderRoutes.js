import * as d3 from 'd3'
import { generateRouteCurve, generateCompositeCurve } from '../utils/curves.js'
import { buildSvgPath, hashCode, toScreen, animatePath } from '../utils/geometry.js'

/**
 * Draws the LOS position markers (colored dots + position labels).
 *
 * @param {d3.Selection} g        - D3 group
 * @param {object[]}     analysis - positionAnalysis array
 * @param {number}       losY     - SVG Y coordinate of the line of scrimmage
 */
export function renderPositionMarkers(g, analysis, losY) {
  analysis.forEach(pos => {
    g.append('circle')
      .attr('cx', pos.startX).attr('cy', losY).attr('r', 0.7)
      .attr('fill', pos.best ? pos.color : '#444')
      .attr('stroke', '#0a0d12').attr('stroke-width', 0.15)

    g.append('text')
      .attr('x', pos.startX).attr('y', losY + 3.5)
      .attr('fill', '#6b7685').attr('font-size', '1.1').attr('text-anchor', 'middle')
      .text(pos.label)
  })
}

/**
 * Draws one composite (highlighted) route per position and wires up the
 * click handler that opens the popout.
 *
 * @param {d3.Selection} g             - D3 group
 * @param {d3.Selection} svg           - root SVG (for dim-others on click)
 * @param {object[]}     analysis      - positionAnalysis array
 * @param {object}       callbacks     - { onRouteClick(posIdx, pos, r, routePlays) }
 */
export function renderCompositeRoutes(g, svg, analysis, callbacks) {
  analysis.forEach((pos, posIdx) => {
    if (!pos.best) return

    const r    = pos.best
    const side = pos.key.startsWith('FIELD') ? -1 : 1
    const routePlays = pos.allPlays.filter(d => d.route_name === r.routeName)

    const compositeCurve = generateCompositeCurve(
      pos.startX, r.routeName, r.avgRouteDepth, r.avgPassWidth, r.avgPassDepth
    )
    if (compositeCurve.length === 0) return

    const pathStr      = buildSvgPath(compositeCurve)
    const endPt        = compositeCurve[compositeCurve.length - 1]
    const curveEndScreen = toScreen(endPt.x, endPt.y)

    // Glow layer
    const glow = g.append('path')
      .attr('d', pathStr).attr('fill', 'none')
      .attr('class', `route-glow route-glow-${posIdx}`)
      .attr('stroke', pos.color).attr('stroke-width', 1.4)
      .attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('opacity', 0.2)
    animatePath(glow, 1100, 300 + posIdx * 60)

    // Main visible line
    const main = g.append('path')
      .attr('d', pathStr).attr('fill', 'none')
      .attr('class', `route-main route-main-${posIdx}`)
      .attr('stroke', pos.color).attr('stroke-width', 0.6)
      .attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('opacity', 0.9)
    animatePath(main, 1100, 300 + posIdx * 60)

    // Invisible wide hit area for easier clicking
    g.append('path')
      .attr('d', pathStr).attr('fill', 'none')
      .attr('stroke', 'transparent').attr('stroke-width', 4)
      .style('cursor', 'pointer')
      .on('click', function (event) {
        event.stopPropagation()
        callbacks.onRouteClick(posIdx, pos, r, routePlays, svg)
      })

    // End dot (fades in after the path draws)
    g.append('circle')
      .attr('cx', curveEndScreen.x).attr('cy', curveEndScreen.y).attr('r', 0.7)
      .attr('class', `route-dot route-dot-${posIdx}`)
      .attr('fill', pos.color).attr('stroke', '#0a0d12').attr('stroke-width', 0.12)
      .style('opacity', 0)
      .transition().delay(1300 + posIdx * 60).duration(300).style('opacity', 0.9)

    // Route name label
    const labelScreen = toScreen(endPt.x + (endPt.x >= 0 ? 2 : -2), endPt.y + 0.5)
    g.append('text')
      .attr('x', labelScreen.x).attr('y', labelScreen.y)
      .attr('class', `route-label route-label-${posIdx}`)
      .attr('fill', pos.color).attr('font-size', '1.6').attr('font-weight', 'bold')
      .attr('text-anchor', endPt.x >= 0 ? 'start' : 'end')
      .attr('dominant-baseline', 'middle')
      .text(r.routeName)
      .style('opacity', 0)
      .transition().delay(1300 + posIdx * 60).duration(300).style('opacity', 1)
  })
}

/**
 * Streams historical (gray ghost) routes onto the SVG in chunks using
 * requestAnimationFrame so the main thread stays responsive.
 * Calls onComplete() when all chunks are done (used to trigger heatmap fade-in).
 *
 * @param {object[]}   analysis   - positionAnalysis array
 * @param {d3.Selection} g        - D3 group to append into
 * @param {Function}   onComplete - called when all background routes are drawn
 */
export function renderBackgroundRoutesChunked(analysis, g, onComplete) {
  const allWork = []

  analysis.forEach(pos => {
    if (pos.allPlays.length === 0) return
    const side = pos.key.startsWith('FIELD') ? -1 : 1
    pos.allPlays.slice(0, 15).forEach((d, i) => {
      allWork.push({ pos, d, i, side })
    })
  })

  let idx = 0
  const CHUNK_SIZE = 8

  function drawChunk() {
    const end = Math.min(idx + CHUNK_SIZE, allWork.length)
    for (; idx < end; idx++) {
      const { pos, d, i, side } = allWork[idx]
      const seed               = hashCode(`${d.play_id}_${d.player_name}_${i}`)
      const correctedPassWidth = side * Math.abs(d.pass_width)

      const curve = generateRouteCurve(
        pos.startX, d.route_depth, correctedPassWidth,
        d.pass_depth, d.route_name, seed
      )

      g.append('path')
        .attr('d', buildSvgPath(curve))
        .attr('fill', 'none')
        .attr('stroke', '#64748b')
        .attr('stroke-width', 0.2)
        .attr('opacity', 0.25)
    }

    if (idx < allWork.length) {
      requestAnimationFrame(drawChunk)
    } else {
      onComplete()
    }
  }

  requestAnimationFrame(drawChunk)
}