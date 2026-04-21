import { FIELD_WIDTH, FIELD_HEIGHT, LOS_SCREEN_Y, YARD_SCALE } from '../constants/field.js'
import { toScreen } from '../utils/geometry.js'

/**
 * Creates the SVG element and draws the static field elements:
 * LOS line, yard lines, hash marks, and yard-number labels.
 *
 * @param {HTMLElement} container - the DOM element to render into (fieldRef.value)
 * @param {import('d3')} d3
 * @returns {{ svg: d3.Selection, g: d3.Selection }} the root SVG and main group
 */
export function renderField(container, d3) {
  const svg = d3.select(container)
    .append('svg')
    .attr('viewBox', `${-FIELD_WIDTH / 2} 0 ${FIELD_WIDTH} ${FIELD_HEIGHT}`)
    .attr('preserveAspectRatio', 'xMidYMid meet')
    .style('width', '100%')
    .style('height', '100%')
    .style('background', '#ffffff')

  const g = svg.append('g')

  // ── Line of Scrimmage ─────────────────────────────────────────
  g.append('line')
    .attr('x1', -40).attr('x2', 40)
    .attr('y1', LOS_SCREEN_Y).attr('y2', LOS_SCREEN_Y)
    .attr('stroke', '#ffffff').attr('stroke-width', 0.35)

  for (const [anchor, label] of [[-42, 'end'], [42, 'start']]) {
    g.append('text')
      .attr('x', anchor).attr('y', LOS_SCREEN_Y + 0.3)
      .attr('fill', '#adb5bd').attr('font-size', '1.8').attr('font-weight', 'bold')
      .attr('dominant-baseline', 'middle').attr('text-anchor', label)
      .text('LOS')
  }

  // ── Yard lines and hash marks ─────────────────────────────────
  for (let yds = 5; yds <= 45; yds += 5) {
    const sy = LOS_SCREEN_Y - yds * YARD_SCALE
    if (sy < 1) continue

    const isMajor = yds % 10 === 0

    g.append('line')
      .attr('x1', -38).attr('x2', 38)
      .attr('y1', sy).attr('y2', sy)
      .attr('stroke', isMajor ? '#e9ecef' : '#f8f9fa')
      .attr('stroke-width', isMajor ? 0.15 : 0.08)

    if (isMajor) {
      for (const hx of [-9, 9]) {
        g.append('line')
          .attr('x1', hx - 0.4).attr('x2', hx + 0.4)
          .attr('y1', sy).attr('y2', sy)
          .attr('stroke', '#ced4da').attr('stroke-width', 0.3)
      }
      g.append('text')
        .attr('x', 39.5).attr('y', sy + 0.3)
        .attr('fill', '#ced4da').attr('font-size', '1.3')
        .attr('dominant-baseline', 'middle').attr('text-anchor', 'start')
        .text(yds)
    }
  }

  return { svg, g }
}

/**
 * Draws the position legend in the top-right corner of the SVG.
 *
 * @param {d3.Selection} svg
 * @param {object[]} activePositions - positions that have a best route
 */
export function renderLegend(svg, activePositions) {
  if (activePositions.length === 0) return

  const legendX = FIELD_WIDTH / 2 - 20
  const legendY = 3
  const legG = svg.append('g')

  legG.append('text')
    .attr('x', legendX).attr('y', legendY)
    .attr('fill', '#990000').attr('font-size', '1.5').attr('font-weight', 'bold').attr('class', 'USC-theme')
    .text('Positions')

  activePositions.forEach((pos, i) => {
    const ly = legendY + 3 + i * 2.5
    legG.append('line')
      .attr('x1', legendX).attr('x2', legendX + 3)
      .attr('y1', ly).attr('y2', ly)
      .attr('stroke', pos.color).attr('stroke-width', 0.7)
    legG.append('text')
      .attr('x', legendX + 4.5).attr('y', ly + 0.3)
      .attr('fill', '#94a3b8').attr('font-size', '1.15')
      .attr('dominant-baseline', 'middle')
      .text(`${pos.label} · ${pos.best.routeName}`)
  })
}