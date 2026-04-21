import { ROUTE_CUT_STYLE } from '../constants/routes.js'
import { hashCode } from './geometry.js'

// ── Seeded RNG ────────────────────────────────────────────────────
/**
 * Mulberry32 seeded PRNG. Returns a function that produces [0, 1) floats.
 * Using a seed means the same play always produces the same jitter, so
 * routes don't jump around on re-render.
 */
export function mulberry32(seed) {
  let s = seed | 0
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Catmull-Rom spline ────────────────────────────────────────────
/**
 * Generates a smooth curve through the given control points using
 * Catmull-Rom interpolation.
 * @param {{ x: number, y: number }[]} controlPts
 * @param {number} pointsPerSegment - interpolation density
 */
export function catmullRomSpline(controlPts, pointsPerSegment) {
  const result = []
  const n = controlPts.length

  for (let i = 0; i < n - 1; i++) {
    const p0 = controlPts[Math.max(0, i - 1)]
    const p1 = controlPts[i]
    const p2 = controlPts[i + 1]
    const p3 = controlPts[Math.min(n - 1, i + 2)]
    const segs = i === 0 ? pointsPerSegment + 1 : pointsPerSegment

    for (let t = 0; t < segs; t++) {
      const tt = t / segs
      const t2 = tt * tt
      const t3 = t2 * tt
      result.push({
        x: 0.5 * ((2*p1.x) + (-p0.x+p2.x)*tt + (2*p0.x-5*p1.x+4*p2.x-p3.x)*t2 + (-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
        y: 0.5 * ((2*p1.y) + (-p0.y+p2.y)*tt + (2*p0.y-5*p1.y+4*p2.y-p3.y)*t2 + (-p0.y+3*p1.y-3*p2.y+p3.y)*t3),
      })
    }
  }

  result.push(controlPts[n - 1])
  return result
}

// ── Route curve generation ────────────────────────────────────────
const VERTICAL_ROUTES = new Set(['Go', 'Seam'])

/**
 * Generates a single route curve in field space.
 * Vertical routes (Go/Seam) get a straight-up treatment.
 * All others split into a stem phase + a cut phase, with cut style
 * (sharp vs curved) determined by ROUTE_CUT_STYLE.
 *
 * @param {number} startX       - receiver's X alignment (yards from center)
 * @param {number} routeDepth   - depth of the break point
 * @param {number} passWidth    - target X of the throw
 * @param {number} passDepth    - target Y of the throw
 * @param {string} routeName    - e.g. 'Out', 'Post', 'Go'
 * @param {number} seed         - RNG seed for deterministic jitter
 * @returns {{ x: number, y: number }[]}
 */
export function generateRouteCurve(startX, routeDepth, passWidth, passDepth, routeName, seed) {
  const rng = mulberry32(seed)
  const jit = (mag) => (rng() - 0.5) * 2 * mag

  // ── Vertical routes: no break, just go deep ───────────────────
  if (VERTICAL_ROUTES.has(routeName)) {
    const pd = Math.max(passDepth, 2)
    const effectiveEndX = startX + jit(0.8)
    const controls = [
      { x: startX,                    y: 0 },
      { x: startX + jit(0.3),         y: pd * 0.25 },
      { x: startX + jit(0.2),         y: pd * 0.55 },
      { x: startX + jit(0.15),        y: pd * 0.80 },
      { x: effectiveEndX,              y: pd },
    ]
    const raw = catmullRomSpline(controls, 6)
    return raw.map((p, i) => {
      if (i === 0 || i === raw.length - 1) return p
      return { x: p.x + jit(0.06), y: p.y + jit(0.02) }
    })
  }

  // ── Breaking routes: stem → cut ───────────────────────────────
  const rd = Math.max(routeDepth, 2)
  const pd = Math.max(passDepth, rd + 0.5)
  const cutStyle = ROUTE_CUT_STYLE[routeName] || 'curved'

  // Phase 1: straight stem to break depth
  const stemDrift = 0.4
  const stemControls = [
    { x: startX,                         y: 0 },
    { x: startX + jit(stemDrift * 0.6),  y: 1.0 + jit(0.2) },
    { x: startX + jit(stemDrift * 0.5),  y: rd * 0.35 + jit(0.2) },
    { x: startX + jit(stemDrift * 0.3),  y: rd * 0.70 + jit(0.2) },
    { x: startX + jit(0.15),             y: rd },
  ]

  // Phase 2: cut from break point toward throw destination
  const cutControls = []
  const lateralDist    = passWidth - startX
  const depthAfterBreak = pd - rd

  if (cutStyle === 'sharp') {
    // Nearly horizontal first — characteristic flat break of Out, Hitch, Dig
    cutControls.push(
      { x: startX + lateralDist * 0.50  + jit(0.2),  y: rd + depthAfterBreak * 0.15 + jit(0.15) },
      { x: startX + lateralDist * 0.85  + jit(0.15), y: rd + depthAfterBreak * 0.40 + jit(0.15) },
      { x: passWidth + jit(0.1),                      y: pd },
    )
  } else {
    // Smooth arc — lateral and depth gain happen together
    cutControls.push(
      { x: startX + lateralDist * 0.25  + jit(0.2),  y: rd + depthAfterBreak * 0.30 + jit(0.2) },
      { x: startX + lateralDist * 0.60  + jit(0.15), y: rd + depthAfterBreak * 0.60 + jit(0.15) },
      { x: passWidth + jit(0.1),                      y: pd },
    )
  }

  const allControls = [...stemControls, ...cutControls]
  allControls[0] = { x: startX,    y: 0 }
  allControls[allControls.length - 1] = { x: passWidth, y: pd }

  const raw = catmullRomSpline(allControls, 5)

  // Micro-noise fades near endpoints so the path stays anchored
  return raw.map((p, i) => {
    if (i === 0 || i === raw.length - 1) return p
    const edgeFade = Math.min(i, raw.length - 1 - i) / 8
    const noiseMag = 0.12 * Math.min(1, edgeFade)
    return {
      x: p.x + jit(noiseMag),
      y: p.y + jit(noiseMag * 0.3),
    }
  })
}

/**
 * Generates the single representative (composite) route for a position+route
 * combination, using averaged data values and a deterministic seed.
 */
export function generateCompositeCurve(posStartX, routeName, avgRouteDepth, avgPassWidth, avgPassDepth) {
  const seed = hashCode(`composite_${routeName}_${posStartX}_${Math.round(avgPassWidth * 10)}`)
  return generateRouteCurve(posStartX, avgRouteDepth, avgPassWidth, avgPassDepth, routeName, seed)
}