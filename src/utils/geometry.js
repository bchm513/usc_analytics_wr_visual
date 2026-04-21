import * as d3 from 'd3'
import { LOS_SCREEN_Y, YARD_SCALE } from '../constants/field.js'

/**
 * Converts field coordinates (x in yards from center, yField in yards upfield from LOS)
 * into SVG screen coordinates. X passes through unchanged; Y is flipped.
 */
export function toScreen(x, yField) {
  return { x, y: LOS_SCREEN_Y - yField * YARD_SCALE }
}

/**
 * Converts an array of field-space points into a D3 SVG path string.
 */
export function buildSvgPath(fieldPts) {
  const screen = fieldPts.map(p => toScreen(p.x, p.y))
  return d3.line().x(d => d.x).y(d => d.y).curve(d3.curveNatural)(screen)
}

/**
 * Simple deterministic string hash. Used to seed per-play RNG so routes
 * look the same across renders for the same play.
 */
export function hashCode(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

/**
 * Animates a D3 path element using stroke-dashoffset draw-on effect.
 * @param {d3.Selection} pathEl - D3 selection of a <path>
 * @param {number} duration - animation duration in ms
 * @param {number} delay    - animation delay in ms
 */
export function animatePath(pathEl, duration, delay) {
  const length = pathEl.node().getTotalLength()
  pathEl
    .attr('stroke-dasharray', length)
    .attr('stroke-dashoffset', length)
    .transition()
    .delay(delay)
    .duration(duration)
    .ease(d3.easeQuadOut)
    .attr('stroke-dashoffset', 0)
}