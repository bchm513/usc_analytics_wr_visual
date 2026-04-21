<script setup>
import { ref, onMounted, computed, watch } from 'vue'
import * as d3 from 'd3'

// =====================================================
// === UTILITIES
// =====================================================
const isProcessing = ref(false)
const loading = ref(true)

function debounce(fn, delay) {
  let timeout
  return (...args) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => fn(...args), delay)
  }
}

// =====================================================
// === TEAM MAP
// =====================================================
const TEAM_MAP = {
  'CASC': 'USC', 'CALA': 'UCLA', 'CAUN': 'California', 'CAST': 'Cal State',
  'CAFR': 'Fresno State', 'CASJ': 'San Jose State', 'CASS': 'Sacramento State',
  'CADA': 'UC Davis', 'CASA': 'San Diego', 'CASL': 'Cal Poly', 'CASU': 'San Diego State',
  'ALUN': 'Alabama', 'ALAU': 'Auburn', 'ALAM': 'Alabama A&M', 'ALST': 'Alabama State',
  'ALSO': 'South Alabama', 'ALBI': 'Birmingham-Southern', 'ALTR': 'Troy', 'ALJA': 'Jacksonville State',
  'TXUN': 'Texas', 'TXAM': 'Texas A&M', 'TXTC': 'TCU', 'TXBA': 'Baylor',
  'TXHO': 'Houston', 'TXRI': 'Rice', 'TXCU': 'TCU', 'TXST': 'Texas State',
  'TXPV': 'Prairie View A&M', 'TXSO': 'Texas Southern', 'TXTA': 'Tarleton State',
  'OHST': 'Ohio State', 'MIUN': 'Michigan', 'MIST': 'Michigan State', 'INND': 'Notre Dame',
  'FLUN': 'Florida', 'FLST': 'Florida State', 'FLMI': 'Miami', 'GAUN': 'Georgia',
  'GATC': 'Georgia Tech', 'ORUN': 'Oregon', 'ORST': 'Oregon State', 'WAUN': 'Washington',
  'WAST': 'Washington State', 'OKUN': 'Oklahoma', 'OKST': 'Oklahoma State',
  'KSST': 'Kansas State', 'KSUN': 'Kansas', 'KYUN': 'Kentucky', 'KYLO': 'Louisville',
  'LSU': 'Louisiana State', 'COAF': 'Air Force', 'MDNA': 'Navy', 'NYWP': 'West Point (Army)',
  'VAMI': 'VMI'
}

const getTeamDisplayName = (code) => TEAM_MAP[code] || code

// =====================================================
// === STATE
// =====================================================
const rawData = ref([])
const filters = ref({ team: 'CASC', years: [], qtr: 1, down: 1, distMin: 10 })
const teams = ref([])
const allYears = ref([])
const fieldRef = ref(null)
const showStrikeInfo = ref(false)
const showVisualInfo = ref(false)
const showEpaInfo = ref(false)
const showRouteInfo = ref(false)
const showPositionInfo = ref(false)
const popout = ref(null)
const selectedRoute = ref(null)
const showProjectInfo = ref(false)

const MIN_SAMPLE = 3

// =====================================================
// === FIELD LAYOUT
// =====================================================
const fieldWidth = 90
const fieldHeight = 65
const losScreenY = 56
const yardScale = 1.05

// =====================================================
// === POSITION CONFIG
// =====================================================
const POSITIONS = [
  { key: 'BOUNDARY_WR',   label: 'Boundary WR',  startX: 32,  color: '#f87171' },
  { key: 'BOUNDARY_SLOT', label: 'Boundary Slot', startX: 16,  color: '#fb923c' },
  { key: 'FIELD_SLOT',    label: 'Field Slot',    startX: -16, color: '#a78bfa' },
  { key: 'FIELD_WR',      label: 'Field WR',      startX: -32, color: '#60a5fa' },
]

const WR_KEYS   = new Set(['LWR', 'RWR', 'SRoWR', 'SLoWR'])
const SLOT_KEYS = new Set(['SLWR', 'SLiWR', 'SRWR', 'SRiWR'])

function classifyPosition(row) {
  const hash = row.hash
  const pos  = row.position
  if (hash === 'C') return null
  if (!WR_KEYS.has(pos) && !SLOT_KEYS.has(pos)) return null
  const isWR   = WR_KEYS.has(pos)
  const isLeft = pos.startsWith('L') || pos.startsWith('SL')
  const isBoundary = (hash === 'L' && isLeft) || (hash === 'R' && !isLeft)
  if (isBoundary) return isWR ? 'BOUNDARY_WR' : 'BOUNDARY_SLOT'
  else            return isWR ? 'FIELD_WR'    : 'FIELD_SLOT'
}

// =====================================================
// === ROUTE DEFINITIONS
// =====================================================
const ROUTE_DEFS = {
  Hitch:    'Short route (5-8 yds). Receiver runs straight, stops, turns back to the QB. High percentage, low risk.',
  Slant:    'Quick diagonal cut across the middle. Fast-developing, good vs zone coverage.',
  Out:      'Stem upfield then cut sharply toward the sideline. Timing route, moderate risk.',
  Post:     'Stem upfield then angle toward the goalpost. Deep threat, high reward.',
  Go:       'Pure vertical route straight downfield. Maximum depth, requires time and arm strength.',
  Cross:    'Stem upfield then cut laterally across the field. Good vs man coverage, finds soft spots in zones.',
  Curl:     'Like a hitch but the receiver curls back toward the QB. Adjusts to coverage.',
  Corner:   'Stem upfield then break toward the corner of the endzone. Attacks the boundary.',
  Wheel:    'HB/FB flares out then turns upfield along the sideline. Attacks linebackers in space.',
  Flat:     'Quick release to the flat, usually a check-down option. Very short, safe.',
  Angle:    'Short stem then an angled cut toward the middle. Common for backs and TEs.',
  Seam:     'Vertical route between the hashes and numbers. Attacks soft spots in zone coverage.',
  Dig:      'Deep in-cut (10-15 yds). Receiver breaks sharply toward the middle.',
  Comeback: 'Deep stem then breaks back toward the sideline and QB. Timing-dependent.',
}

// =====================================================
// === SEEDED RANDOM + CATMULL-ROM SPLINE
// =====================================================
function mulberry32(seed) {
  let s = seed | 0
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function catmullRomSpline(controlPts, pointsPerSegment) {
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
      const t2 = tt * tt, t3 = t2 * tt
      result.push({
        x: 0.5 * ((2*p1.x) + (-p0.x+p2.x)*tt + (2*p0.x-5*p1.x+4*p2.x-p3.x)*t2 + (-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
        y: 0.5 * ((2*p1.y) + (-p0.y+p2.y)*tt + (2*p0.y-5*p1.y+4*p2.y-p3.y)*t2 + (-p0.y+3*p1.y-3*p2.y+p3.y)*t3)
      })
    }
  }
  result.push(controlPts[n - 1])
  return result
}

// =====================================================
// === ROUTE SHAPES
// =====================================================
const ROUTE_SHAPES = {
  Post:     { stemRatio: 0.55, breakRadius: 0.35, jabMag: 0.5, driftMag: 0.25, microNoise: 0.12 },
  Go:       { stemRatio: 0.95, breakRadius: 0.50, jabMag: 0.1, driftMag: 0.05, microNoise: 0.04 },
  Slant:    { stemRatio: 0.12, breakRadius: 0.20, jabMag: 0.6, driftMag: 0.20, microNoise: 0.15 },
  Hitch:    { stemRatio: 0.70, breakRadius: 0.20, jabMag: 0.4, driftMag: 0.20, microNoise: 0.12 },
  Out:      { stemRatio: 0.55, breakRadius: 0.25, jabMag: 0.5, driftMag: 0.20, microNoise: 0.12 },
  Cross:    { stemRatio: 0.45, breakRadius: 0.35, jabMag: 0.4, driftMag: 0.20, microNoise: 0.12 },
  Curl:     { stemRatio: 0.72, breakRadius: 0.22, jabMag: 0.4, driftMag: 0.18, microNoise: 0.12 },
  Corner:   { stemRatio: 0.50, breakRadius: 0.30, jabMag: 0.5, driftMag: 0.22, microNoise: 0.13 },
  Wheel:    { stemRatio: 0.20, breakRadius: 0.40, jabMag: 0.3, driftMag: 0.30, microNoise: 0.11 },
  Flat:     { stemRatio: 0.05, breakRadius: 0.15, jabMag: 0.2, driftMag: 0.10, microNoise: 0.08 },
  Angle:    { stemRatio: 0.18, breakRadius: 0.20, jabMag: 0.4, driftMag: 0.18, microNoise: 0.12 },
  Seam:     { stemRatio: 0.85, breakRadius: 0.45, jabMag: 0.3, driftMag: 0.12, microNoise: 0.09 },
  Dig:      { stemRatio: 0.60, breakRadius: 0.28, jabMag: 0.5, driftMag: 0.20, microNoise: 0.12 },
  Comeback: { stemRatio: 0.75, breakRadius: 0.28, jabMag: 0.4, driftMag: 0.18, microNoise: 0.12 },
}
const DEFAULT_ROUTE_SHAPE = { stemRatio: 0.55, breakRadius: 0.30, jabMag: 0.4, driftMag: 0.20, microNoise: 0.12 }

// Route cut sharpness: how curved vs sharp the break is after the stem
const ROUTE_CUT_STYLE = {
  // Sharp cuts — receiver plants hard and breaks laterally
  Out:      'sharp',
  Hitch:    'sharp',
  Curl:     'sharp',
  Slant:    'sharp',
  Comeback: 'sharp',
  Dig:      'sharp',
  // Curved cuts — receiver rounds into the break
  Post:     'curved',
  Corner:   'curved',
  Cross:    'curved',
  Wheel:    'curved',
  Angle:    'curved',
  Flat:     'curved',
}

function generateRouteCurve(startX, routeDepth, passWidth, passDepth, routeName, seed) {
  const rng = mulberry32(seed)
  const jit = (mag) => (rng() - 0.5) * 2 * mag

  // Go and Seam have no route_depth — use the existing vertical logic
  const VERTICAL_ROUTES = new Set(['Go', 'Seam'])
  if (VERTICAL_ROUTES.has(routeName)) {
    const pd = Math.max(passDepth, 2)
    const effectiveEndX = startX + jit(0.8)
    const controls = [
      { x: startX, y: 0 },
      { x: startX + jit(0.3), y: pd * 0.25 },
      { x: startX + jit(0.2), y: pd * 0.55 },
      { x: startX + jit(0.15), y: pd * 0.80 },
      { x: effectiveEndX, y: pd },
    ]
    const raw = catmullRomSpline(controls, 6)
    return raw.map((p, i) => {
      if (i === 0 || i === raw.length - 1) return p
      return { x: p.x + jit(0.06), y: p.y + jit(0.02) }
    })
  }

  const rd = Math.max(routeDepth, 2)
  const pd = Math.max(passDepth, rd + 0.5)
  const cutStyle = ROUTE_CUT_STYLE[routeName] || 'curved'

  // --- PHASE 1: Stem — straight upfield to route_depth ---
  // Slight lateral drift allowed, but kept tight
  const stemDrift = 0.4  // max lateral drift during stem (yards)
  const stemControls = [
    { x: startX, y: 0 },
    // Jab step at the line
    { x: startX + jit(stemDrift * 0.6), y: 1.0 + jit(0.2) },
    { x: startX + jit(stemDrift * 0.5), y: rd * 0.35 + jit(0.2) },
    { x: startX + jit(stemDrift * 0.3), y: rd * 0.70 + jit(0.2) },
    // Break point — snap back toward startX before the cut
    { x: startX + jit(0.15), y: rd },
  ]

  // --- PHASE 2: Cut — from break point toward (passWidth, passDepth) ---
  const cutControls = []
  const lateralDist = passWidth - startX
  const depthAfterBreak = pd - rd

  if (cutStyle === 'sharp') {
    // Sharp: go nearly horizontal first, then converge toward endpoint
    // This creates the characteristic flat break of Out, Hitch, Dig routes
    cutControls.push(
      // Immediately move laterally — very little depth gain at first
      { x: startX + lateralDist * 0.5 + jit(0.2), y: rd + depthAfterBreak * 0.15 + jit(0.15) },
      { x: startX + lateralDist * 0.85 + jit(0.15), y: rd + depthAfterBreak * 0.4 + jit(0.15) },
      { x: passWidth + jit(0.1), y: pd }
    )
  } else {
    // Curved: smooth arc from break point to endpoint
    // Lateral and depth gain happen together, more gradually
    cutControls.push(
      { x: startX + lateralDist * 0.25 + jit(0.2), y: rd + depthAfterBreak * 0.3 + jit(0.2) },
      { x: startX + lateralDist * 0.60 + jit(0.15), y: rd + depthAfterBreak * 0.6 + jit(0.15) },
      { x: passWidth + jit(0.1), y: pd }
    )
  }

  // Combine stem + cut, ensure first and last are exact
  const allControls = [...stemControls, ...cutControls]
  allControls[0] = { x: startX, y: 0 }
  allControls[allControls.length - 1] = { x: passWidth, y: pd }

  const raw = catmullRomSpline(allControls, 5)

  // Micro-noise — applied only to middle points, fades near endpoints
  return raw.map((p, i) => {
    if (i === 0 || i === raw.length - 1) return p
    const edgeFade = Math.min(i, raw.length - 1 - i) / 8
    const noiseMag = 0.12 * Math.min(1, edgeFade)
    return {
      x: p.x + jit(noiseMag),
      y: p.y + jit(noiseMag * 0.3)
    }
  })
}

// =====================================================
// === COMPOSITE CURVE
// =====================================================
function normalizeCurve(points, n = 100) {
  if (points.length === 0) return []
  const dists = [0]
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i-1].x
    const dy = points[i].y - points[i-1].y
    dists.push(dists[i-1] + Math.sqrt(dx*dx + dy*dy))
  }
  const total = dists[dists.length - 1]
  if (total === 0) return Array(n).fill({ x: points[0].x, y: points[0].y })
  const result = []
  for (let i = 0; i < n; i++) {
    const target = (i / (n - 1)) * total
    let lo = 0, hi = dists.length - 1
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1
      dists[mid] <= target ? lo = mid : hi = mid
    }
    const t = dists[lo] === dists[hi] ? 0 : (target - dists[lo]) / (dists[hi] - dists[lo])
    result.push({
      x: points[lo].x + t * (points[hi].x - points[lo].x),
      y: points[lo].y + t * (points[hi].y - points[lo].y)
    })
  }
  return result
}

function generateCompositeCurve(routePlays, posStartX, routeName, side, avgRouteDepth, avgPassWidth, avgPassDepth) {
  // Single representative route using averaged data values
  // This is cleaner and more readable than averaging 20 individual curves
  const seed = hashCode(`composite_${routeName}_${posStartX}_${Math.round(avgPassWidth * 10)}`)
  return generateRouteCurve(posStartX, avgRouteDepth, avgPassWidth, avgPassDepth, routeName, seed)
}

// =====================================================
// === SVG HELPERS
// =====================================================
function toScreen(x, yField) {
  return { x, y: losScreenY - yField * yardScale }
}

function buildSvgPath(fieldPts) {
  const screen = fieldPts.map(p => toScreen(p.x, p.y))
  return d3.line().x(d => d.x).y(d => d.y).curve(d3.curveNatural)(screen)
}

function hashCode(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) { h = ((h << 5) - h + str.charCodeAt(i)) | 0 }
  return Math.abs(h)
}

// =====================================================
// === ANIMATE PATH (module-level so all callers can use it)
// =====================================================
function animatePath(pathEl, duration, delay) {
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

// =====================================================
// === SORTED TEAMS
// =====================================================
const sortedTeams = computed(() => {
  const uniqueCodes = [...new Set(rawData.value.map(d => d.posteam))].filter(Boolean)
  return uniqueCodes.map(code => ({ id: code, label: getTeamDisplayName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label))
})

// =====================================================
// === DATA LOADING
// =====================================================
onMounted(async () => {
  const data = await d3.csv('/passes_routes.csv')
  const processed = data.map(d => ({
    ...d,
    pass_width:        +d.pass_width,
    pass_depth:        +d.pass_depth,
    route_depth:       +d.route_depth,
    epa:               +d.expected_points_added,
    complete_pass:     d.pass_result === 'COMPLETE',
    target:            +d.target === 1,
    season:            d.season_x ? d.season_x.toString() : '',
    down:              +d.down,
    ydstogo:           +d.distance,
    qtr:               +d.quarter,
    posteam:           d.offense_x || '',
    position:          d.position || '',
    route_name:        d.route_name || '',
    play_id:           `${d.pff_game_id_x}_${d.pff_play_id}`,
    player_name:       d.player_name || '',
    week_x:            d.week_x ? +d.week_x : null,
    yards_after_catch: +d.yards_after_catch || 0,
  }))
  rawData.value = processed
  teams.value = [...new Set(processed.map(d => d.posteam).filter(Boolean))].sort()
  allYears.value = [...new Set(processed.map(d => d.season).filter(Boolean))].sort().reverse()
  if (allYears.value.length > 0) filters.value.years = [...allYears.value]
  if (teams.value.length > 0) filters.value.team = teams.value[0]
  loading.value = false
  renderChart()
})

// =====================================================
// === ANALYSIS COMPUTEDS
// =====================================================
const scenarioData = computed(() => {
  const t = filters.value.team
  if (!t) return []
  const q    = Number(filters.value.qtr)
  const dwn  = Number(filters.value.down)
  const dist = Number(filters.value.distMin)
  const selectedYears = filters.value.years
  return rawData.value.filter(d =>
    d.posteam === t &&
    d.qtr === q &&
    d.down === dwn &&
    d.ydstogo >= dist &&
    (selectedYears.length === 0 || selectedYears.includes(d.season))
  )
})

const positionAnalysis = computed(() => {
  const data = scenarioData.value
  if (data.length === 0) return []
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
      const side = pos.key.startsWith('FIELD') ? -1 : 1
      const avgPassWidth = side * Math.abs(d3.mean(plays, d => d.pass_width))
      routeStats.push({
        routeName,
        count:         plays.length,
        avgEpa:        d3.mean(plays, d => d.epa),
        catchRate:     targets.length > 0 ? (catches.length / targets.length) * 100 : 0,
        avgPassWidth,
        avgPassDepth:  d3.mean(plays, d => d.pass_depth),
        avgRouteDepth: d3.mean(plays, d => d.route_depth),
      })
    }
    routeStats.sort((a, b) => b.avgEpa - a.avgEpa)
    return { ...pos, routes: routeStats, best: routeStats[0] || null, allPlays: posPlays }
  })
})

const rankedPositions = computed(() =>
  positionAnalysis.value.filter(p => p.best).sort((a, b) => b.best.avgEpa - a.best.avgEpa)
)
const emptyPositions = computed(() =>
  positionAnalysis.value.filter(p => !p.best)
)

const stats = computed(() => {
  const data = scenarioData.value
  if (!data.length) return null
  const targets = data.filter(d => d.target)
  return {
    totalPlays: data.length,
    targets:    targets.length,
    catchRate:  targets.length > 0
      ? ((targets.filter(d => d.complete_pass).length / targets.length) * 100).toFixed(1)
      : '0.0',
    avgEpa: d3.mean(data, d => d.epa)?.toFixed(3) || '0.000',
  }
})

// =====================================================
// === STRIKE CORRIDOR
// =====================================================
const posStartX = Object.fromEntries(POSITIONS.map(p => [p.key, p.startX]))

const heatmapTargets = computed(() => {
  const analysis = positionAnalysis.value
  const recRoutes = new Set()
  analysis.forEach(pos => { if (pos.best) recRoutes.add(pos.best.routeName) })
  if (recRoutes.size === 0) return []
  return scenarioData.value.filter(d => d.target && recRoutes.has(d.route_name))
})

const hasStrikeCorridor = computed(() =>
  heatmapTargets.value.filter(d => d.epa > 0).length >= 3
)

function buildHeatmapPoints(targets) {
  const points = []
  for (const t of targets) {
    if (t.epa <= 0) continue
    const weight = t.epa
    const group = classifyPosition(t)
    const sx = group ? (posStartX[group] ?? 0) : 0
    const side = group && group.startsWith('FIELD') ? -1 : 1
    const correctedPassWidth = side * Math.abs(t.pass_width)
    const rd = t.route_depth, pd = t.pass_depth
    points.push({ x: correctedPassWidth, y: pd, weight })
    points.push({ x: sx, y: rd * 0.25, weight: weight * 0.08 })
    points.push({ x: sx, y: rd * 0.55, weight: weight * 0.10 })
    points.push({ x: sx, y: rd,        weight: weight * 0.15 })
    points.push({ x: sx + (correctedPassWidth - sx) * 0.50, y: rd + (pd - rd) * 0.50, weight: weight * 0.20 })
    points.push({ x: sx + (correctedPassWidth - sx) * 0.75, y: rd + (pd - rd) * 0.75, weight: weight * 0.25 })
  }
  return points
}

function computeThrowHeatmap(targets) {
  const weightedPts = buildHeatmapPoints(targets)
  if (weightedPts.length < 5) return null
  const gridW = 50, gridH = 44
  const xMin = -35, xMax = 35, yMin = -2, yMax = 45
  const dx = (xMax - xMin) / gridW, dy = (yMax - yMin) / gridH
  const bandwidth = 2.2, bw2inv = 1 / (2 * bandwidth * bandwidth)
  const totalWeight = weightedPts.reduce((s, p) => s + p.weight, 0)
  const grid = []
  let maxVal = 0
  for (let j = 0; j < gridH; j++) {
    for (let i = 0; i < gridW; i++) {
      const cx = xMin + (i + 0.5) * dx, cy = yMin + (j + 0.5) * dy
      let density = 0
      for (const p of weightedPts) {
        const ddx = p.x - cx, ddy = p.y - cy
        density += p.weight * Math.exp(-(ddx*ddx + ddy*ddy) * bw2inv)
      }
      density /= totalWeight
      if (density > maxVal) maxVal = density
      grid.push({ i, j, cx, cy, density })
    }
  }
  return { grid, gridW, gridH, xMin, yMin, dx, dy, maxVal }
}

// =====================================================
// === WATCHER
// =====================================================
const debouncedRender = debounce(() => {
  try { renderChart() } finally { isProcessing.value = false }
}, 250)

watch(
  () => [
    filters.value.team,
    filters.value.down,
    filters.value.distMin,
    filters.value.qtr,
    filters.value.years.join(',')
  ],
  () => {
    if (!filters.value.team) return
    isProcessing.value = true
    debouncedRender()
  }
)

function toggleFilter(arr, val) {
  const i = arr.indexOf(val)
  if (i > -1) arr.splice(i, 1)
  else arr.push(val)
}

// =====================================================
// === POPOUT HELPERS
// =====================================================
function closePopout() {
  popout.value = null
  selectedRoute.value = null
  if (fieldRef.value) {
    const svg = d3.select(fieldRef.value).select('svg')
    svg.selectAll('[class^="route-main"]').attr('opacity', 0.9)
    svg.selectAll('[class^="route-glow"]').attr('opacity', 0.2)
    svg.selectAll('[class^="route-dot"]').attr('opacity', 0.9)
    svg.selectAll('[class^="route-label"]').attr('opacity', 1)
  }
}

const PIE_COLORS = ['#22c55e', '#ef4444', '#f59e0b', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8']

function epaChartX(bucket, dist) {
  if (dist.length < 2) return 140
  const min = dist[0].bucket, max = dist[dist.length - 1].bucket
  const range = max - min || 1
  return 20 + ((bucket - min) / range) * 240
}
function epaBarWidth(dist) {
  if (dist.length < 2) return 20
  return Math.max((240 / dist.length) * 0.85, 2)
}
function epaBarHeight(count, dist) {
  const maxCount = Math.max(...dist.map(d => d.count), 1)
  return (count / maxCount) * 110
}
function weekChartX(week, weeks) {
  if (weeks.length < 2) return 140
  const min = weeks[0].week, max = weeks[weeks.length - 1].week
  const range = max - min || 1
  return 20 + ((week - min) / range) * 250
}
function weekChartY(epa, weeks) {
  const vals = weeks.map(w => w.avgEpa)
  const min = Math.min(...vals, 0), max = Math.max(...vals, 0)
  const range = max - min || 1
  return 15 + (1 - (epa - min) / range) * 75
}
function weekLinePath(weeks) {
  return weeks.map((pt, i) => {
    const x = weekChartX(pt.week, weeks)
    const y = weekChartY(pt.avgEpa, weeks)
    return `${i === 0 ? 'M' : 'L'}${x},${y}`
  }).join(' ')
}
function weekAreaPath(weeks) {
  if (weeks.length === 0) return ''
  const zeroY = weekChartY(0, weeks)
  const line = weekLinePath(weeks)
  const lastX = weekChartX(weeks[weeks.length - 1].week, weeks)
  const firstX = weekChartX(weeks[0].week, weeks)
  return `${line} L${lastX},${zeroY} L${firstX},${zeroY} Z`
}
function pieSlices(results) {
  const total = results.reduce((s, r) => s + r.count, 0)
  if (total === 0) return []
  let startAngle = -Math.PI / 2
  return results.map((r, i) => {
    const angle = (r.count / total) * 2 * Math.PI
    const endAngle = startAngle + angle
    const r1 = 42
    const x1 = Math.cos(startAngle) * r1, y1 = Math.sin(startAngle) * r1
    const x2 = Math.cos(endAngle) * r1,   y2 = Math.sin(endAngle) * r1
    const largeArc = angle > Math.PI ? 1 : 0
    const d = `M0,0 L${x1},${y1} A${r1},${r1} 0 ${largeArc} 1 ${x2},${y2} Z`
    const color = PIE_COLORS[i % PIE_COLORS.length]
    startAngle = endAngle
    return { d, color }
  })
}

function buildPopoutData(pos, r, routePlays) {
  const targets = routePlays.filter(d => d.target)
  const catches = targets.filter(d => d.complete_pass)
  const avgYac = catches.length > 0
    ? (catches.reduce((s, d) => s + (d.yards_after_catch || 0), 0) / catches.length).toFixed(1)
    : 'N/A'

  const receiverMap = {}
  catches.forEach(d => { receiverMap[d.player_name] = (receiverMap[d.player_name] || 0) + 1 })
  const topReceivers = Object.entries(receiverMap).sort((a, b) => b[1] - a[1]).slice(0, 3)

  const epaBuckets = {}
  routePlays.forEach(d => {
    const bucket = Math.round(d.epa * 2) / 2
    epaBuckets[bucket] = (epaBuckets[bucket] || 0) + 1
  })
  const epaDistribution = Object.entries(epaBuckets)
    .map(([k, v]) => ({ bucket: parseFloat(k), count: v }))
    .sort((a, b) => a.bucket - b.bucket)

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

// =====================================================
// === BACKGROUND ROUTES (chunked RAF — gray lines only)
// =====================================================
function renderBackgroundRoutesChunked(analysis, g, onComplete) {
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
      const seed = hashCode(`${d.play_id}_${d.player_name}_${i}`)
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

// =====================================================
// === RENDERING
// =====================================================
function renderChart() {
  if (!fieldRef.value) return
  popout.value = null
  selectedRoute.value = null

  const container = d3.select(fieldRef.value)
  container.selectAll('*').remove()

  const svg = container.append('svg')
    .attr('viewBox', `${-fieldWidth/2} 0 ${fieldWidth} ${fieldHeight}`)
    .attr('preserveAspectRatio', 'xMidYMid meet')
    .style('width', '100%')
    .style('height', '100%')
    .style('background', '#ffffff')

  const g = svg.append('g')

  // LOS line
  g.append('line')
    .attr('x1', -40).attr('x2', 40)
    .attr('y1', losScreenY).attr('y2', losScreenY)
    .attr('stroke', '#ffffff').attr('stroke-width', 0.35)
  g.append('text').attr('x', -42).attr('y', losScreenY + 0.3)
    .attr('fill', '#adb5bd').attr('font-size', '1.8').attr('font-weight', 'bold')
    .attr('dominant-baseline', 'middle').attr('text-anchor', 'end').text('LOS')
  g.append('text').attr('x', 42).attr('y', losScreenY + 0.3)
    .attr('fill', '#adb5bd').attr('font-size', '1.8').attr('font-weight', 'bold')
    .attr('dominant-baseline', 'middle').attr('text-anchor', 'start').text('LOS')

  // Yard lines + hash marks
  for (let yds = 5; yds <= 45; yds += 5) {
    const sy = losScreenY - yds * yardScale
    if (sy < 1) continue
    const isMajor = yds % 10 === 0
    g.append('line')
      .attr('x1', -38).attr('x2', 38)
      .attr('y1', sy).attr('y2', sy)
      .attr('stroke', isMajor ? '#e9ecef' : '#f8f9fa')
      .attr('stroke-width', isMajor ? 0.15 : 0.08)
    if (isMajor) {
      for (const hx of [-9, 9]) {
        g.append('line').attr('x1', hx - 0.4).attr('x2', hx + 0.4)
          .attr('y1', sy).attr('y2', sy).attr('stroke', '#ced4da').attr('stroke-width', 0.3)
      }
      g.append('text').attr('x', 39.5).attr('y', sy + 0.3)
        .attr('fill', '#ced4da').attr('font-size', '1.3')
        .attr('dominant-baseline', 'middle').attr('text-anchor', 'start').text(yds)
    }
  }

  // Heatmap — built now, revealed after background routes finish
  const heatTargets = heatmapTargets.value
  const heatmap = computeThrowHeatmap(heatTargets)
  let heatG = null
  if (heatmap) {
    const { grid, dx, dy, maxVal } = heatmap
    const uscHeatScale = d3.scaleLinear()
      .domain([0, maxVal * 0.5, maxVal])
      .range(['#FFCC00', '#FF8000', '#990000'])
    heatG = g.append('g').attr('class', 'heatmap').style('opacity', 0)
    grid.forEach(cell => {
      if (cell.density < maxVal * 0.1) return
      const norm = cell.density / maxVal
      heatG.append('rect')
        .attr('x', toScreen(cell.cx - dx/2, cell.cy + dy/2).x)
        .attr('y', toScreen(cell.cx - dx/2, cell.cy + dy/2).y)
        .attr('width', dx * yardScale)
        .attr('height', dy * yardScale)
        .attr('fill', uscHeatScale(cell.density))
        .attr('opacity', 0.4 * norm)
    })
  }

  // Position markers on LOS
  const analysis = positionAnalysis.value
  analysis.forEach(pos => {
    g.append('circle')
      .attr('cx', pos.startX).attr('cy', losScreenY).attr('r', 0.7)
      .attr('fill', pos.best ? pos.color : '#444')
      .attr('stroke', '#0a0d12').attr('stroke-width', 0.15)
    g.append('text')
      .attr('x', pos.startX).attr('y', losScreenY + 3.5)
      .attr('fill', '#6b7685').attr('font-size', '1.1').attr('text-anchor', 'middle')
      .text(pos.label)
  })

  // Composite highlighted routes (synchronous — visible immediately)
  analysis.forEach((pos, posIdx) => {
    if (!pos.best) return
    const r = pos.best
    const side = pos.key.startsWith('FIELD') ? -1 : 1
    const routePlays = pos.allPlays.filter(d => d.route_name === r.routeName)

    const compositeCurve = generateCompositeCurve(
      routePlays, pos.startX, r.routeName, side,
      r.avgRouteDepth, r.avgPassWidth, r.avgPassDepth
    )
    if (compositeCurve.length === 0) return

    const pathStr = buildSvgPath(compositeCurve)
    const endPt = compositeCurve[compositeCurve.length - 1]
    const curveEndScreen = toScreen(endPt.x, endPt.y)

    // Glow
    const glow = g.append('path').attr('d', pathStr).attr('fill', 'none')
      .attr('class', `route-glow route-glow-${posIdx}`)
      .attr('stroke', pos.color).attr('stroke-width', 1.4)
      .attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('opacity', 0.2)
    animatePath(glow, 1100, 300 + posIdx * 60)

    // Main
    const main = g.append('path').attr('d', pathStr).attr('fill', 'none')
      .attr('class', `route-main route-main-${posIdx}`)
      .attr('stroke', pos.color).attr('stroke-width', 0.6)
      .attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('opacity', 0.9)
    animatePath(main, 1100, 300 + posIdx * 60)

    // Transparent hit area
    g.append('path').attr('d', pathStr).attr('fill', 'none')
      .attr('stroke', 'transparent').attr('stroke-width', 4)
      .style('cursor', 'pointer')
      .on('click', function(event) {
        event.stopPropagation()
        if (selectedRoute.value === posIdx) {
          closePopout()
          return
        }
        selectedRoute.value = posIdx
        svg.selectAll('[class^="route-main"]').attr('opacity', 0.15)
        svg.selectAll('[class^="route-glow"]').attr('opacity', 0.05)
        svg.selectAll('[class^="route-dot"]').attr('opacity', 0.15)
        svg.selectAll('[class^="route-label"]').attr('opacity', 0.15)
        svg.select(`.route-main-${posIdx}`).attr('opacity', 1)
        svg.select(`.route-glow-${posIdx}`).attr('opacity', 0.35)
        svg.select(`.route-dot-${posIdx}`).attr('opacity', 1)
        svg.select(`.route-label-${posIdx}`).attr('opacity', 1)
        popout.value = buildPopoutData(pos, r, routePlays)
      })

    // End dot
    g.append('circle')
      .attr('cx', curveEndScreen.x).attr('cy', curveEndScreen.y).attr('r', 0.7)
      .attr('class', `route-dot route-dot-${posIdx}`)
      .attr('fill', pos.color).attr('stroke', '#0a0d12').attr('stroke-width', 0.12)
      .style('opacity', 0)
      .transition().delay(1300 + posIdx * 60).duration(300).style('opacity', 0.9)

    // Label
    const labelScreen = toScreen(endPt.x + (endPt.x >= 0 ? 2 : -2), endPt.y + 0.5)
    g.append('text')
      .attr('x', labelScreen.x).attr('y', labelScreen.y)
      .attr('class', `route-label route-label-${posIdx}`)
      .attr('fill', pos.color).attr('font-size', '1.6').attr('font-weight', 'bold')
      .attr('text-anchor', endPt.x >= 0 ? 'start' : 'end')
      .attr('dominant-baseline', 'middle').text(r.routeName)
      .style('opacity', 0)
      .transition().delay(1300 + posIdx * 60).duration(300).style('opacity', 1)
  })

  // Click background to deselect
  svg.on('click', () => { closePopout() })

  isProcessing.value = false

  // Position legend
  const legendX = fieldWidth / 2 - 20, legendY = 3
  const activePositions = analysis.filter(p => p.best)
  if (activePositions.length > 0) {
    const legG = svg.append('g')
    legG.append('text').attr('x', legendX).attr('y', legendY)
      .attr('fill', '#e2e8f0').attr('font-size', '1.5').attr('font-weight', 'bold').text('Positions')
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

  // Background routes stream in, then reveal heatmap
  renderBackgroundRoutesChunked(analysis, g, () => {
    if (heatG) {
      heatG.transition().duration(600).ease(d3.easeQuadIn).style('opacity', 1)
    }
  })
}
</script>

<template>
  <div v-if="loading" class="loading-overlay">
    <div class="spinner-border"></div>
    <p class="fw-bold mt-2" style="color: #990000;">FIGHT ON... LOADING DATA</p>
  </div>
  <div class="app-container bg-white text-dark vh-100 d-flex flex-column overflow-hidden">

    <!-- HEADER -->
    <header class="header-bar d-flex flex-column p-3 bg-white border-bottom">
      <div class="d-flex justify-content-between align-items-center w-100 mb-3">
        <div class="d-flex align-items-center gap-3">
          <h3 class="m-0 fw-bold tracking-tighter">
            <span style="color: #990000;">ROUTE</span><span style="color: #FFCC00;">'LYTICS</span>
          </h3>
          <span class="header-divider"></span>
          <span class="header-viz-title text-secondary">Projected Routes by Position</span>
          <button class="info-btn-main" @click="showProjectInfo = true">
            <i class="bi bi-info-circle"></i> PROJECT INFO
          </button>
        </div>
        <div v-if="stats" class="d-flex gap-4 align-items-center">
          <div class="stat text-center"><small class="text-muted fw-bold">PLAYS</small><div class="h4 m-0 fw-bold">{{ stats.totalPlays }}</div></div>
          <div class="stat text-center"><small class="text-muted fw-bold">TARGETS</small><div class="h4 m-0 fw-bold">{{ stats.targets }}</div></div>
          <div class="stat text-center"><small class="text-muted fw-bold">CATCH%</small><div class="h4 m-0 fw-bold" style="color: #990000;">{{ stats.catchRate }}%</div></div>
          <div class="stat text-center">
            <small class="text-muted fw-bold">AVG EPA <button class="info-btn-xs" @click="showEpaInfo = true">?</button></small>
            <div class="h4 m-0 fw-bold" style="color: #FFCC00;">{{ stats.avgEpa }}</div>
          </div>
        </div>
      </div>
      <div class="d-flex align-items-center gap-4 py-2 border-top w-100">
        <div class="d-flex align-items-center gap-2">
          <label class="header-filter-label">TEAM</label>
          <select v-model="filters.team" class="form-select form-select-sm header-select">
            <option v-for="team in sortedTeams" :key="team.id" :value="team.id">{{ team.label }}</option>
          </select>
        </div>
        <span class="header-divider"></span>
        <div class="d-flex align-items-center gap-2">
          <label class="header-filter-label">DOWN</label>
          <select v-model="filters.down" class="form-select form-select-sm header-select">
            <option v-for="d in [1,2,3,4]" :key="d" :value="d">{{ d }}</option>
          </select>
        </div>
        <div class="d-flex align-items-center gap-2">
          <label class="header-filter-label">DIST (MIN)</label>
          <input type="number" v-model="filters.distMin" class="form-control form-control-sm header-select" style="width: 70px;">
        </div>
        <div class="d-flex align-items-center gap-2">
          <label class="header-filter-label">QTR</label>
          <select v-model="filters.qtr" class="form-select form-select-sm header-select">
            <option v-for="q in [1,2,3,4]" :key="q" :value="q">{{ q }}</option>
          </select>
        </div>
      </div>
    </header>

    <div class="d-flex flex-grow-1 overflow-hidden">

      <!-- SIDEBAR -->
      <nav class="sidebar border-end border-secondary p-3 bg-black d-flex flex-column overflow-auto" style="width: 300px; min-width: 300px;">
        <div class="mb-4">
          <label class="section-label">Data Coverage</label>
          <div class="small text-secondary" style="font-size:0.75rem;">
            Seasons {{ allYears.slice().sort().join(', ') }} · All games included
          </div>
        </div>
        <div class="mb-3">
          <div class="d-flex align-items-center gap-2 mb-2">
            <label class="section-label mb-0">Route Rankings</label>
            <button class="info-btn-xs" @click="showRouteInfo = true">?</button>
          </div>
          <div class="small text-secondary mb-2" style="font-size:0.65rem;">Ranked by EPA · highest first</div>
          <div
            v-for="(pos, idx) in rankedPositions" :key="pos.key"
            class="pos-row" :class="{ 'pos-row-best': idx === 0 }"
          >
            <div class="d-flex justify-content-between align-items-center">
              <div class="d-flex align-items-center gap-2">
                <span class="pos-rank" :class="{ 'rank-first': idx === 0 }">{{ idx + 1 }}</span>
                <span class="pos-dot" :style="{ background: pos.color }"></span>
                <span class="small fw-bold">{{ pos.label }}</span>
              </div>
              <span class="small fw-bold" :style="{ color: pos.color }">{{ pos.best.routeName }}</span>
            </div>
            <div class="d-flex justify-content-between small text-secondary mt-1 ps-4">
              <span>EPA {{ pos.best.avgEpa.toFixed(2) }}</span>
              <span>{{ pos.best.catchRate.toFixed(0) }}% catch</span>
              <span>{{ pos.best.count }} plays</span>
            </div>
            <div v-if="pos.best.count < 10 && idx === 0" class="small text-warning mt-1 ps-4">⚠ Low sample</div>
          </div>
          <div v-for="pos in emptyPositions" :key="pos.key" class="pos-row pos-row-empty">
            <div class="d-flex justify-content: between align-items-center">
              <div class="d-flex align-items-center gap-2">
                <span class="pos-rank">—</span>
                <span class="pos-dot" style="background:#333"></span>
                <span class="small text-secondary">{{ pos.label }}</span>
              </div>
              <span class="small text-secondary"> insufficient data</span>
            </div>
          </div>
        </div>
        <div class="mb-3">
          <div class="d-flex align-items-center gap-2">
            <label class="section-label mb-0">Positions</label>
            <button class="info-btn-xs" @click="showPositionInfo = true">?</button>
          </div>
        </div>
        <div class="small text-secondary mt-auto pt-3 border-top border-secondary" style="font-size:0.65rem;">
          Gray paths = historical routes. Colored = composite representative route per position.
        </div>
      </nav>

      <!-- FIELD -->
      <main class="position-relative flex-grow-1" style="background: #0f1419;">
        <div v-if="!filters.team" class="placeholder-overlay">
          <div class="text-center opacity-50">
            <h1 class="display-1">🏈</h1>
            <h3>Select a team</h3>
          </div>
        </div>
        <div v-if="filters.team && scenarioData.length === 0" class="placeholder-overlay">
          <div class="text-center opacity-50">
            <h3>No data for this scenario</h3>
            <p class="small">Try selecting more seasons</p>
          </div>
        </div>
        <div v-if="isProcessing" class="placeholder-overlay" style="background: rgba(255,255,255,0.7); z-index: 20;">
          <div class="text-center">
            <div class="spinner-border mb-2"></div>
            <p class="fw-bold" style="color: #990000; font-size: 0.85rem;">Updating...</p>
          </div>
        </div>

        <div ref="fieldRef" class="field-wrapper w-100 h-100"></div>

        <!-- Strike Corridor legend -->
        <div v-if="hasStrikeCorridor" class="strike-legend">
          <div class="strike-legend-header">
            <span class="strike-legend-title">Strike Corridor</span>
            <button class="info-btn-xs" @click="showStrikeInfo = true">?</button>
          </div>
          <div class="strike-legend-bar">
            <div class="strike-bar-gradient"></div>
            <div class="strike-bar-ticks">
              <div class="strike-tick"><span>Higher</span></div>
              <div class="strike-tick mid"><span>Mid</span></div>
              <div class="strike-tick"><span>Lower</span></div>
            </div>
          </div>
        </div>

        <!-- INFO POPUPS -->
        <transition name="fade">
          <div v-if="showVisualInfo" class="info-popup-overlay" @click="showVisualInfo = false">
            <div class="info-popup-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title">Projected Routes by Position</span>
                <button @click="showVisualInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <p><strong>What this visual answers:</strong></p>
              <p>"Given a specific game situation, what does the composite route look like at each receiver position — based on all historical plays of that route type?"</p>
              <p><strong>How to read it:</strong></p>
              <p>Each position on the line of scrimmage shows a composite route — the geometric average of all historical plays of the highest-EPA route type at that position. Gray paths show individual historical routes for context.</p>
              <p>The heatmap (Strike Corridor) shows where successful throws cluster spatially.</p>
              <p class="text-secondary mb-0" style="font-size:0.75rem;">Click any colored route to open the full analysis popout.</p>
            </div>
          </div>
        </transition>

        <transition name="fade">
          <div v-if="showEpaInfo" class="info-popup-overlay" @click="showEpaInfo = false">
            <div class="info-popup-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title USC-theme">Expected Points Added</span>
                <button @click="showEpaInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <p>EPA measures how much a single play changed the offense's expected points on that drive.</p>
              <p><strong>Positive EPA</strong> = the play helped the offense (moved closer to scoring, converted a first down).</p>
              <p><strong>Negative EPA</strong> = the play hurt the offense (incompletion on a critical down, short gain that didn't convert).</p>
              <p><strong>Why it's better than yards:</strong> A 4-yard catch on 3rd-and-3 is a first down (+EPA). The same 4 yards on 3rd-and-8 ends the drive (−EPA). EPA captures context that raw yardage misses.</p>
            </div>
          </div>
        </transition>

        <transition name="fade">
          <div v-if="showRouteInfo" class="info-popup-overlay" @click="showRouteInfo = false">
            <div class="info-popup-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title">Route Types</span>
                <button @click="showRouteInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <p>Routes are ranked by average EPA in the current scenario. The #1 route is the statistically best play call for this game situation.</p>
              <div v-for="(desc, name) in ROUTE_DEFS" :key="name" class="route-def-row">
                <strong>{{ name }}</strong> — {{ desc }}
              </div>
            </div>
          </div>
        </transition>

        <transition name="fade">
          <div v-if="showPositionInfo" class="info-popup-overlay" @click="showPositionInfo = false">
            <div class="info-popup-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title">Receiver Positions (PFF)</span>
                <button @click="showPositionInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <p>Positions describe where the receiver lines up before the snap. PFF uses detailed alignment codes:</p>
              <div class="route-def-row"><strong>LWR / RWR</strong> — Wide Left / Wide Right. Split out near the sideline.</div>
              <div class="route-def-row"><strong>SLWR / SRWR</strong> — Slot Left / Slot Right. Between the line and the wide receiver.</div>
              <div class="route-def-row"><strong>SLiWR / SLoWR / SRiWR / SRoWR</strong> — Inner/Outer slot variants. More precise alignment within the slot.</div>
              <div class="route-def-row"><strong>TE-L / TE-R</strong> — Tight End aligned left or right of the line.</div>
              <div class="route-def-row"><strong>TE-iL / TE-oL / TE-iR / TE-oR</strong> — TE inner/outer variants based on proximity to the offensive line.</div>
              <div class="route-def-row"><strong>HB / HB-L / HB-R</strong> — Halfback. May be in the backfield or aligned wide/in the slot.</div>
              <div class="route-def-row"><strong>FB / FB-L / FB-R</strong> — Fullback. Usually in the backfield; may release as a route runner.</div>
              <div class="route-def-row"><strong>WB-L / WB-R</strong> — Wing Back. Aligned just outside the tight end.</div>
              <p class="mt-2 text-secondary" style="font-size:0.75rem;">Only positions with sufficient route data in the selected scenario are shown.</p>
            </div>
          </div>
        </transition>

        <transition name="fade">
          <div v-if="showStrikeInfo" class="info-popup-overlay" @click="showStrikeInfo = false">
            <div class="info-popup-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title USC-theme">Strike Corridor</span>
                <button @click="showStrikeInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <p>The Strike Corridor is an EPA-weighted spatial density map showing where the quarterback is most likely to throw — and succeed — when running the recommended routes.</p>
              <p><strong>How it's computed:</strong></p>
              <p>Only plays with positive EPA contribute. Each successful throw generates density at the target point and along the route corridor. Higher-EPA plays produce stronger density.</p>
              <p>
                <span class="strike-example high"></span> <strong>Darker red</strong> = high concentration of successful throws.<br>
                <span class="strike-example low"></span> <strong>Lighter gold</strong> = the route corridor or occasional successful throws.
              </p>
              <p class="text-secondary mb-0" style="font-size:0.5rem;">Negative-EPA plays produce no density and are excluded entirely.</p>
            </div>
          </div>
        </transition>

        <!-- COMPOSITE ROUTE ANALYSIS POPOUT -->
        <transition name="fade">
          <div v-if="popout" class="popout-overlay" @click.self="closePopout">
            <div class="popout-card">

              <!-- Header -->
              <div class="popout-header" :style="{ borderLeftColor: popout.color }">
                <div>
                  <div class="popout-subtitle">Composite Route Analysis</div>
                  <div class="popout-title">
                    <span :style="{ color: popout.color }">{{ popout.posLabel }}</span>
                    <span class="popout-route-name">{{ popout.routeName }}</span>
                  </div>
                </div>
                <button class="btn-close-custom" @click="closePopout">&times;</button>
              </div>

              <!-- Summary Stats -->
              <div class="popout-stats-row">
                <div class="popout-stat">
                  <span class="popout-stat-label">AVG EPA</span>
                  <span class="popout-stat-value" :style="{ color: popout.color }">{{ popout.avgEpa }}</span>
                </div>
                <div class="popout-stat">
                  <span class="popout-stat-label">CATCH%</span>
                  <span class="popout-stat-value">{{ popout.catchRate }}%</span>
                </div>
                <div class="popout-stat">
                  <span class="popout-stat-label">REC / TGT</span>
                  <span class="popout-stat-value">{{ popout.catches }} / {{ popout.targets }}</span>
                </div>
                <div class="popout-stat">
                  <span class="popout-stat-label">PLAYS</span>
                  <span class="popout-stat-value">{{ popout.count }}</span>
                </div>
                <div class="popout-stat">
                  <span class="popout-stat-label">AVG YAC</span>
                  <span class="popout-stat-value">{{ popout.avgYac }} yds</span>
                </div>
                <div class="popout-stat">
                  <span class="popout-stat-label">PASS DEPTH</span>
                  <span class="popout-stat-value">{{ popout.avgDepth }} yds</span>
                </div>
                <div class="popout-stat">
                  <span class="popout-stat-label">ROUTE DEPTH</span>
                  <span class="popout-stat-value">{{ popout.avgRouteDepth }} yds</span>
                </div>
              </div>

              <!-- Top Receivers -->
              <div v-if="popout.topReceivers.length > 0" class="popout-receivers">
                <span class="popout-section-label">Top Receivers</span>
                <div class="popout-receiver-list">
                  <div v-for="[name, count] in popout.topReceivers" :key="name" class="popout-receiver-row">
                    <span>{{ name }}</span>
                    <span class="popout-rec-count">{{ count }} rec</span>
                  </div>
                </div>
              </div>

              <!-- Charts -->
              <div class="popout-charts">

                <!-- LEFT: EPA Distribution histogram -->
                <div class="popout-chart-panel">
                  <div class="popout-section-label">EPA Distribution</div>
                  <svg class="chart-svg" viewBox="0 0 280 160" preserveAspectRatio="xMidYMid meet">
                    <g v-if="popout.epaDistribution.length > 0">
                      <line
                        :x1="epaChartX(0, popout.epaDistribution)" y1="10"
                        :x2="epaChartX(0, popout.epaDistribution)" y2="130"
                        stroke="#2a3a4a" stroke-width="1" stroke-dasharray="3,2"
                      />
                      <rect
                        v-for="(bar, i) in popout.epaDistribution" :key="i"
                        :x="epaChartX(bar.bucket, popout.epaDistribution) - epaBarWidth(popout.epaDistribution) / 2"
                        :y="130 - epaBarHeight(bar.count, popout.epaDistribution)"
                        :width="Math.max(epaBarWidth(popout.epaDistribution) - 1, 1)"
                        :height="epaBarHeight(bar.count, popout.epaDistribution)"
                        :fill="bar.bucket >= 0 ? popout.color : '#475569'"
                        opacity="0.85" rx="1"
                      />
                      <text
                        v-for="(bar, i) in popout.epaDistribution.filter((_, i) => i % 2 === 0)" :key="'lx'+i"
                        :x="epaChartX(bar.bucket, popout.epaDistribution)"
                        y="145" fill="#64748b" font-size="7" text-anchor="middle"
                      >{{ bar.bucket.toFixed(1) }}</text>
                      <text x="140" y="158" fill="#64748b" font-size="7" text-anchor="middle">EPA per Play</text>
                      <text x="4" y="10" fill="#64748b" font-size="7">Count</text>
                    </g>
                    <text v-else x="140" y="80" fill="#475569" font-size="9" text-anchor="middle">No data</text>
                  </svg>
                </div>

                <!-- RIGHT: Weekly EPA + Pie -->
                <div class="popout-chart-col">

                  <!-- Weekly EPA trend -->
                  <div class="popout-chart-panel">
                    <div class="popout-section-label">EPA by Week</div>
                    <svg class="chart-svg" viewBox="0 0 280 110" preserveAspectRatio="xMidYMid meet">
                      <g v-if="popout.weeklyEpa.length > 1">
                        <line
                          x1="20" :y1="weekChartY(0, popout.weeklyEpa)"
                          x2="270" :y2="weekChartY(0, popout.weeklyEpa)"
                          stroke="#2a3a4a" stroke-width="0.8" stroke-dasharray="3,2"
                        />
                        <path :d="weekAreaPath(popout.weeklyEpa)" :fill="popout.color" opacity="0.08" />
                        <path
                          :d="weekLinePath(popout.weeklyEpa)"
                          fill="none" :stroke="popout.color"
                          stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"
                        />
                        <circle
                          v-for="pt in popout.weeklyEpa" :key="pt.week"
                          :cx="weekChartX(pt.week, popout.weeklyEpa)"
                          :cy="weekChartY(pt.avgEpa, popout.weeklyEpa)"
                          r="2.5"
                          :fill="pt.avgEpa >= 0 ? popout.color : '#475569'"
                          stroke="#1a2030" stroke-width="0.8"
                        />
                        <text
                          v-for="pt in popout.weeklyEpa" :key="'wl'+pt.week"
                          :x="weekChartX(pt.week, popout.weeklyEpa)"
                          y="105" fill="#64748b" font-size="6.5" text-anchor="middle"
                        >Wk{{ pt.week }}</text>
                      </g>
                      <text v-else x="140" y="55" fill="#475569" font-size="9" text-anchor="middle">Insufficient week data</text>
                    </svg>
                  </div>

                  <!-- Pass result pie -->
                  <div class="popout-chart-panel">
                    <div class="popout-section-label">Target Outcomes</div>
                    <div class="pie-row">
                      <svg class="pie-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
                        <g transform="translate(50,50)">
                          <path
                            v-for="(slice, i) in pieSlices(popout.passResults)" :key="i"
                            :d="slice.d" :fill="slice.color"
                            opacity="0.9" stroke="#1a2030" stroke-width="0.8"
                          />
                        </g>
                      </svg>
                      <div class="pie-legend">
                        <div v-for="(item, i) in popout.passResults" :key="item.label" class="pie-legend-row">
                          <span class="pie-dot" :style="{ background: PIE_COLORS[i % PIE_COLORS.length] }"></span>
                          <span class="pie-legend-label">{{ item.label }}</span>
                          <span class="pie-legend-count">{{ item.count }}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              <div class="popout-hint">
                This composite route represents the geometric average of {{ popout.count }} historical plays of this route type at this position. Click outside or × to dismiss.
              </div>
            </div>
          </div>
        </transition>
        <transition name="fade">
          <div v-if="showProjectInfo" class="info-popup-overlay" @click="showProjectInfo = false">
            <div class="info-popup-card project-info-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title USC-theme">USC 'Lytics Wide Receiver Heatmap</span>
                <button @click="showProjectInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <div class="p-4">
                <h5 class="USC-theme"><strong>Strategic Overview</strong></h5>
                <p>This visualization models situational route distributions for a selected offensive unit. Background 'ghost' paths represent raw historical frequency, while the highlighted composite routes synthesize the geometric average of routes at each alignment. These composites are dynamically rendered only when meeting a minimum sample threshold, providing a statistically significant projection of primary positional tendencies.</p>
                
                <div class="feature-grid">
                  <div class="feature-item">
                    <strong>EPA Modeling</strong>
                    <p>Returns the point-value of every route run in specific game contexts.</p>
                  </div>
                  <div class="feature-item">
                    <strong>Real-time Filtering</strong>
                    <p>Instantly adjusts recommendations based on Team, Down, Distance, and Quarter.</p>
                  </div>
                  <div class="feature-item">
                    <strong>Strike Corridors</strong>
                    <p>Visualizes spatial success rates to identify high-probability throw zones.</p>
                  </div>
                </div>

                <div class="mt-4 p-3 bg-light rounded border">
                  <small class="text-muted"><p><strong>Data Source:</strong> PFF Historical Dataset (2025 Season).</p>
                  <p><strong>Optimization:</strong> Progressive D3.js rendering with 250ms debouncing.</p>
                  <p><strong>Author:</strong> <a href="https://www.linkedin.com/in/benjamin-harris-myers-b31042232/">Benjamin Harris-Myers</a></p></small>
                </div>
              </div>
            </div>
          </div>
        </transition>

      </main>
    </div>
  </div>
</template>

<style scoped>
.loading-overlay {
  position: absolute; top: 0; left: 0;
  width: 100%; height: 100%;
  background: rgba(255,255,255,0.85);
  display: flex; flex-direction: column;
  justify-content: center; align-items: center;
  z-index: 1000; backdrop-filter: blur(2px);
}
main { background-color: #ffffff !important; }
.header-bar {
  padding: 14px 24px;
  background: #fff; border-bottom: 1px solid #dee2e6;
  color: #212529; display: flex;
  justify-content: space-between; align-items: center;
  gap: 16px; flex-wrap: wrap;
}
.header-viz-title { font-size: 0.9rem; font-weight: 600; color: #94a3b8; letter-spacing: 0.3px; }
.header-divider { width: 1px; height: 28px; background: #2a3340; }
.header-filter-label {
  font-size: 0.65rem; font-weight: 700; color: #990000;
  text-transform: uppercase; letter-spacing: 1px;
}
.header-select {
  width: 90px; font-size: 0.8rem; padding: 2px 8px;
  background-color: #ffffff !important; color: #212529 !important;
  border: 1px solid #dee2e6 !important; border-radius: 4px;
}
.header-select option { background-color: #ffffff; color: #212529; }
.header-select:focus { border-color: #FFCC00; box-shadow: 0 0 0 0.2rem rgba(153,0,0,0.25); }
.stat small { font-size: 0.6rem; color: #555; display: block; margin-bottom: -2px; }
.stat div { font-size: 1.35rem; font-weight: 900; line-height: 1; }
.sidebar::-webkit-scrollbar { width: 5px; }
.sidebar::-webkit-scrollbar-thumb { background: #333; border-radius: 10px; }
.sidebar { background-color: #f8f9fa !important; border-right: 1px solid #dee2e6 !important; }
.section-label {
  font-size: 0.65rem; font-weight: 800; color: #666;
  text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; display: block;
}
.field-wrapper { padding: 10px 20px; box-sizing: border-box; }
.pos-row { padding: 8px 0; border-bottom: 1px solid #1a2332; }
.pos-row-best {
  background: linear-gradient(90deg, rgba(0,212,255,0.06), transparent);
  border-left: 3px solid #00d4ff;
  padding-left: 8px; margin-left: -12px; margin-right: -12px;
  padding-right: 12px; border-radius: 2px;
}
.pos-row-empty { opacity: 0.5; }
.pos-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.pos-rank {
  display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; border-radius: 50%;
  font-size: 0.6rem; font-weight: 800; color: #64748b;
  background: #1a2332; flex-shrink: 0;
}
.rank-first { color: #00d4ff; background: rgba(0,212,255,0.15); border: 1px solid rgba(0,212,255,0.3); }
.info-btn-xs {
  width: 14px; height: 14px; border-radius: 50%;
  border: 1px solid #4a5568; background: none;
  color: #4a5568; font-size: 0.55rem; font-weight: 700;
  cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
  padding: 0; vertical-align: middle; margin-left: 2px;
}
.info-btn-xs:hover { color: #94a3b8; border-color: #94a3b8; }
.info-popup-overlay {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  z-index: 100; background: rgba(0,0,0,0.6); backdrop-filter: blur(2px);
}
.info-popup-card {
  background: #FFCC00; border: 1px solid #2a3a4a;
  border-radius: 8px; padding: 20px 24px;
  max-width: 420px; color: #990000;
  font-size: 0.82rem; line-height: 1.5;
  box-shadow: 0 8px 32px rgba(0,0,0,0.5);
  max-height: 80vh; overflow-y: auto;
}
.info-popup-card p { margin-bottom: 10px; }
.info-popup-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
.info-popup-title { font-size: 1.1rem; font-weight: 800; color: #e2e8f0; }
.btn-close-custom {
  background: none; border: none; color: #64748b;
  font-size: 1.4rem; line-height: 1; cursor: pointer; padding: 0 4px;
}
.btn-close-custom:hover { color: #e2e8f0; }
.route-def-row { margin-bottom: 8px; font-size: 0.8rem; }
.strike-legend {
  position: absolute; top: 50%; right: 12px; transform: translateY(-50%);
  z-index: 5; display: flex; flex-direction: column; align-items: center; gap: 6px;
}
.strike-legend-header { display: flex; align-items: center; gap: 4px; }
.strike-legend-title { font-size: 0.6rem; font-weight: 700; color: #6b7685; letter-spacing: 0.5px; }
.strike-legend-bar { display: flex; gap: 3px; align-items: stretch; }
.strike-bar-gradient {
  width: 8px; height: 100px; border-radius: 3px;
  background: linear-gradient(to bottom, #990000, #FF8000, #FFCC00, #ffffff);
  border: 1px solid #2a3340;
}
.strike-bar-ticks { display: flex; flex-direction: column; justify-content: space-between; padding: 1px 0; }
.strike-tick span { font-size: 0.5rem; color: #4a5568; line-height: 1; }
.placeholder-overlay {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  z-index: 10; background: rgba(0,0,0,0.6);
}
.strike-example { display: inline-block; width: 12px; height: 12px; border-radius: 2px; vertical-align: middle; margin-right: 4px; }
.strike-example.high { background: #990000; }
.strike-example.low { 
  background: rgba(255, 204, 0, 0.5); 
  border: 1px solid #000000 !important; 
}
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.spinner-border { color: #990000; }

/* ── Popout ── */
.popout-overlay {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  z-index: 100; background: rgba(0,0,0,0.65); backdrop-filter: blur(3px);
}
.popout-card {
  background: #1a2030; border: 1px solid #2a3a4a;
  border-radius: 12px; padding: 20px 24px;
  width: min(820px, 92vw); max-height: 88vh;
  overflow-y: auto; color: #cbd5e1;
  font-size: 0.82rem; line-height: 1.5;
  box-shadow: 0 16px 48px rgba(0,0,0,0.7);
}
.popout-header {
  display: flex; justify-content: space-between; align-items: flex-start;
  border-left: 4px solid; padding-left: 12px; margin-bottom: 16px;
}
.popout-subtitle {
  font-size: 0.62rem; font-weight: 700; color: #64748b;
  text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2px;
}
.popout-title { display: flex; align-items: baseline; gap: 10px; }
.popout-title span:first-child { font-size: 0.85rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
.popout-route-name { font-size: 1.5rem; font-weight: 900; color: #e2e8f0; }
.popout-stats-row {
  display: flex; flex-wrap: wrap; gap: 8px 16px;
  background: #111827; border-radius: 8px;
  padding: 12px 16px; margin-bottom: 12px;
}
.popout-stat { display: flex; flex-direction: column; min-width: 70px; }
.popout-stat-label { font-size: 0.58rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
.popout-stat-value { font-size: 1rem; font-weight: 900; color: #e2e8f0; }
.popout-receivers { margin-bottom: 12px; }
.popout-section-label {
  font-size: 0.6rem; font-weight: 800; color: #64748b;
  text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; display: block;
}
.popout-receiver-list { display: flex; gap: 16px; flex-wrap: wrap; }
.popout-receiver-row {
  display: flex; align-items: center; gap: 8px;
  background: #111827; border-radius: 6px; padding: 4px 10px;
  font-size: 0.78rem;
}
.popout-rec-count { color: #64748b; font-size: 0.7rem; }
.popout-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 12px; }
.popout-chart-col { display: flex; flex-direction: column; gap: 16px; }
.popout-chart-panel { background: #111827; border-radius: 8px; padding: 12px; }
.chart-svg { width: 100%; display: block; }
.pie-svg { width: 100px; height: 100px; flex-shrink: 0; }
.pie-row { display: flex; align-items: center; gap: 12px; }
.pie-legend { display: flex; flex-direction: column; gap: 4px; flex: 1; }
.pie-legend-row { display: flex; align-items: center; gap: 6px; font-size: 0.7rem; }
.pie-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.pie-legend-label { flex: 1; color: #94a3b8; }
.pie-legend-count { color: #64748b; font-size: 0.65rem; }
.popout-hint {
  font-size: 0.62rem; color: #4a5568;
  text-align: center; padding-top: 8px; border-top: 1px solid #1e293b;
}
.info-btn-main {
  background: #990000;
  color: white;
  border: none;
  border-radius: 4px;
  padding: 4px 12px;
  font-size: 0.75rem;
  font-weight: bold;
  transition: all 0.2s;
}

.info-btn-main:hover {
  background: #FFCC00;
  color: #990000;
}

.USC-theme {
  color: #990000 !important;
  font-size: 1.5rem;
}

.feature-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
  margin-top: 20px;
}

.feature-item strong {
  display: block;
  color: #990000;
  margin-bottom: 5px;
  font-size: 1rem;
}

.project-info-card {
  max-width: 600px;
}
</style>