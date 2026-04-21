<script setup>
import { ref, onMounted, watch } from 'vue'

// ── Composables ───────────────────────────────────────────────────
import { loadData, allYears }        from '../composables/useData.js'
import { useFilters }                from '../composables/useFilters.js'
import { usePositionAnalysis }       from '../composables/usePositionAnalysis.js'
import { useHeatmap }                from '../composables/useHeatmap.js'
import { usePopout }                 from '../composables/usePopout.js'

// ── Rendering ─────────────────────────────────────────────────────
import { renderChart }               from '../rendering/renderChart.js'

// ── Constants (needed in template) ───────────────────────────────
import { PIE_COLORS }                from '../constants/field.js'
import { ROUTE_DEFS }                from '../constants/routes.js'

// ── Utilities (needed in template) ───────────────────────────────
import {
  epaChartX, epaBarWidth, epaBarHeight,
  weekChartX, weekChartY, weekLinePath, weekAreaPath,
  pieSlices, debounce,
}                                    from '../utils/helpers.js'

import * as d3 from 'd3'

// ── Local state ───────────────────────────────────────────────────
const isProcessing = ref(false)
const loading      = ref(true)
const fieldRef     = ref(null)
const selectedRoute = ref(null)

// Info modal visibility flags
const showStrikeInfo   = ref(false)
const showVisualInfo   = ref(false)
const showEpaInfo      = ref(false)
const showRouteInfo    = ref(false)
const showPositionInfo = ref(false)
const showProjectInfo  = ref(false)

// ── Composables ───────────────────────────────────────────────────
const { filters, sortedTeams, scenarioData, stats } = useFilters()
const { positionAnalysis, rankedPositions, emptyPositions } = usePositionAnalysis(scenarioData)
const { heatmapTargets, hasStrikeCorridor } = useHeatmap(scenarioData)
const { popout, closePopout, buildPopoutData } = usePopout(fieldRef, selectedRoute)

// ── Render trigger ────────────────────────────────────────────────
function triggerRender() {
  if (!fieldRef.value || !filters.value.team) return

  // Reset popout on every render
  popout.value = null
  selectedRoute.value = null

  renderChart(
    fieldRef.value,
    positionAnalysis.value,
    heatmapTargets.value,
    {
      onRouteClick(posIdx, pos, r, routePlays, svg) {
        if (selectedRoute.value === posIdx) {
          closePopout()
          return
        }
        selectedRoute.value = posIdx

        // Dim all routes, highlight selected
        svg.selectAll('[class^="route-main"]').attr('opacity', 0.15)
        svg.selectAll('[class^="route-glow"]').attr('opacity', 0.05)
        svg.selectAll('[class^="route-dot"]').attr('opacity', 0.15)
        svg.selectAll('[class^="route-label"]').attr('opacity', 0.15)
        svg.select(`.route-main-${posIdx}`).attr('opacity', 1)
        svg.select(`.route-glow-${posIdx}`).attr('opacity', 0.35)
        svg.select(`.route-dot-${posIdx}`).attr('opacity', 1)
        svg.select(`.route-label-${posIdx}`).attr('opacity', 1)

        popout.value = buildPopoutData(pos, r, routePlays)
      },
      onClose() { closePopout() },
      setProcessing(val) { isProcessing.value = val },
    }
  )
}

const debouncedRender = debounce(() => {
  try { triggerRender() } finally { isProcessing.value = false }
}, 250)

// ── Lifecycle ─────────────────────────────────────────────────────
onMounted(async () => {
  await loadData()
  if (allYears.value.length > 0) filters.value.years = [...allYears.value]
  loading.value = false
  triggerRender()
})

watch(
  () => [
    filters.value.team,
    filters.value.down,
    filters.value.distMin,
    filters.value.qtr,
    filters.value.years.join(','),
  ],
  () => {
    if (!filters.value.team) return
    isProcessing.value = true
    debouncedRender()
  }
)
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
          <h3 class="m-0 fw-bold">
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
      <nav class="sidebar border-end p-3 d-flex flex-column overflow-auto" style="width: 300px; min-width: 300px;">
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
            class="pos-row" :class="`rank-tier-${idx + 1}`"
          >
            <div class="d-flex justify-content-between align-items-center">
              <div class="d-flex align-items-center gap-2">
                <span class="pos-rank" :class="`rank-badge-${idx + 1}`">{{ idx + 1 }}</span>
                <span class="pos-dot" :style="{ background: pos.color, opacity: 1 - idx * 0.15 }"></span>
                <span class="small fw-bold rank-label" :class="`rank-label-${idx + 1}`">{{ pos.label }}</span>
              </div>
              <span class="small fw-bold" :class="`rank-route-${idx + 1}`" :style="{ color: pos.color }">
                {{ pos.best.routeName }}
              </span>
            </div>
            <div class="d-flex justify-content-between small mt-1 ps-4 rank-meta" :class="`rank-meta-${idx + 1}`">
              <span>EPA {{ pos.best.avgEpa.toFixed(2) }}</span>
              <span>{{ pos.best.catchRate.toFixed(0) }}% catch</span>
              <span>{{ pos.best.count }} plays</span>
            </div>
            <div v-if="pos.best.count < 10 && idx === 0" class="small text-warning mt-1 ps-4">⚠ Low sample</div>
          </div>

          <div v-for="pos in emptyPositions" :key="pos.key" class="pos-row pos-row-empty">
            <div class="d-flex justify-content-between align-items-center">
              <div class="d-flex align-items-center gap-2">
                <span class="pos-rank">—</span>
                <span class="pos-dot" style="background:#333"></span>
                <span class="small text-secondary">{{ pos.label }}</span>
              </div>
              <span class="small text-secondary">insufficient data</span>
            </div>
          </div>
        </div>

        <div class="mb-3">
          <div class="d-flex align-items-center gap-2">
            <label class="section-label mb-0">Positions</label>
            <button class="info-btn-xs" @click="showPositionInfo = true">?</button>
          </div>
        </div>

        <div class="small text-secondary mt-auto pt-3 border-top" style="font-size:0.65rem;">
          Gray paths = historical routes. Colored = composite representative route per position.
        </div>
      </nav>

      <!-- FIELD -->
      <main class="position-relative flex-grow-1" style="background: #0f1419;">
        <div v-if="!filters.team" class="placeholder-overlay">
          <div class="text-center opacity-50"><h1 class="display-1">🏈</h1><h3>Select a team</h3></div>
        </div>
        <div v-if="filters.team && scenarioData.length === 0" class="placeholder-overlay">
          <div class="text-center opacity-50"><h3>No data for this scenario</h3><p class="small">Try selecting more seasons</p></div>
        </div>
        <div v-if="isProcessing" class="placeholder-overlay" style="background:rgba(255,255,255,0.7);z-index:20;">
          <div class="text-center">
            <div class="spinner-border mb-2"></div>
            <p class="fw-bold" style="color:#990000;font-size:0.85rem;">Updating...</p>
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

        <!-- ── Info modals ── -->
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
                <span class="info-popup-title USC-theme">Route Types</span>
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
                <span class="info-popup-title USC-theme">Receiver Positions (PFF)</span>
                <button @click="showPositionInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <p>Positions describe where the receiver lines up before the snap.</p>
              <div class="route-def-row"><strong>LWR / RWR</strong> — Wide Left / Wide Right. Split out near the sideline.</div>
              <div class="route-def-row"><strong>SLWR / SRWR</strong> — Slot Left / Slot Right. Between the line and the wide receiver.</div>
              <div class="route-def-row"><strong>SLiWR / SLoWR / SRiWR / SRoWR</strong> — Inner/Outer slot variants.</div>
              <div class="route-def-row"><strong>TE-L / TE-R</strong> — Tight End aligned left or right of the line.</div>
              <div class="route-def-row"><strong>HB / HB-L / HB-R</strong> — Halfback.</div>
              <div class="route-def-row"><strong>FB / FB-L / FB-R</strong> — Fullback.</div>
              <p class="mt-2 text-secondary" style="font-size:0.75rem;">Only positions with sufficient route data are shown.</p>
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
              <p>The Strike Corridor is an EPA-weighted spatial density map showing where the QB is most likely to throw — and succeed — in this game situation.</p>
              <p><strong>Two layers:</strong></p>
              <p><span class="strike-example low"></span> <strong>Gold corridor</strong> — route path density. Shows the spatial footprint of all routes being run.</p>
              <p><span class="strike-example high"></span> <strong>Red hotspot</strong> — actual throw locations with positive EPA. Where both overlap, the color intensifies.</p>
              <p class="text-secondary mb-0" style="font-size:0.75rem;">Only positive-EPA plays contribute. Includes all targeted routes in the scenario.</p>
            </div>
          </div>
        </transition>

        <!-- ── Popout ── -->
        <transition name="fade">
          <div v-if="popout" class="popout-overlay" @click.self="closePopout">
            <div class="popout-card">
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
              <div class="popout-stats-row">
                <div class="popout-stat"><span class="popout-stat-label">AVG EPA</span><span class="popout-stat-value" :style="{ color: popout.color }">{{ popout.avgEpa }}</span></div>
                <div class="popout-stat"><span class="popout-stat-label">CATCH%</span><span class="popout-stat-value">{{ popout.catchRate }}%</span></div>
                <div class="popout-stat"><span class="popout-stat-label">REC / TGT</span><span class="popout-stat-value">{{ popout.catches }} / {{ popout.targets }}</span></div>
                <div class="popout-stat"><span class="popout-stat-label">PLAYS</span><span class="popout-stat-value">{{ popout.count }}</span></div>
                <div class="popout-stat"><span class="popout-stat-label">AVG YAC</span><span class="popout-stat-value">{{ popout.avgYac }} yds</span></div>
                <div class="popout-stat"><span class="popout-stat-label">PASS DEPTH</span><span class="popout-stat-value">{{ popout.avgDepth }} yds</span></div>
                <div class="popout-stat"><span class="popout-stat-label">ROUTE DEPTH</span><span class="popout-stat-value">{{ popout.avgRouteDepth }} yds</span></div>
              </div>
              <div v-if="popout.topReceivers.length > 0" class="popout-receivers">
                <span class="popout-section-label">Top Receivers</span>
                <div class="popout-receiver-list">
                  <div v-for="[name, count] in popout.topReceivers" :key="name" class="popout-receiver-row">
                    <span>{{ name }}</span><span class="popout-rec-count">{{ count }} rec</span>
                  </div>
                </div>
              </div>
              <div class="popout-charts">
                <div class="popout-chart-panel">
                  <div class="popout-section-label">EPA Distribution</div>
                  <svg class="chart-svg" viewBox="0 0 280 160" preserveAspectRatio="xMidYMid meet">
                    <g v-if="popout.epaDistribution.length > 0">
                      <line :x1="epaChartX(0, popout.epaDistribution)" y1="10" :x2="epaChartX(0, popout.epaDistribution)" y2="130" stroke="#2a3a4a" stroke-width="1" stroke-dasharray="3,2"/>
                      <rect v-for="(bar, i) in popout.epaDistribution" :key="i"
                        :x="epaChartX(bar.bucket, popout.epaDistribution) - epaBarWidth(popout.epaDistribution) / 2"
                        :y="130 - epaBarHeight(bar.count, popout.epaDistribution)"
                        :width="Math.max(epaBarWidth(popout.epaDistribution) - 1, 1)"
                        :height="epaBarHeight(bar.count, popout.epaDistribution)"
                        :fill="bar.bucket >= 0 ? popout.color : '#475569'" opacity="0.85" rx="1"/>
                      <text v-for="(bar, i) in popout.epaDistribution.filter((_, i) => i % 2 === 0)" :key="'lx'+i"
                        :x="epaChartX(bar.bucket, popout.epaDistribution)" y="145" fill="#64748b" font-size="7" text-anchor="middle">{{ bar.bucket.toFixed(1) }}</text>
                      <text x="140" y="158" fill="#64748b" font-size="7" text-anchor="middle">EPA per Play</text>
                      <text x="4" y="10" fill="#64748b" font-size="7">Count</text>
                    </g>
                    <text v-else x="140" y="80" fill="#475569" font-size="9" text-anchor="middle">No data</text>
                  </svg>
                </div>
                <div class="popout-chart-col">
                  <div class="popout-chart-panel">
                    <div class="popout-section-label">EPA by Week</div>
                    <svg class="chart-svg" viewBox="0 0 280 110" preserveAspectRatio="xMidYMid meet">
                      <g v-if="popout.weeklyEpa.length > 1">
                        <line x1="20" :y1="weekChartY(0, popout.weeklyEpa)" x2="270" :y2="weekChartY(0, popout.weeklyEpa)" stroke="#2a3a4a" stroke-width="0.8" stroke-dasharray="3,2"/>
                        <path :d="weekAreaPath(popout.weeklyEpa)" :fill="popout.color" opacity="0.08"/>
                        <path :d="weekLinePath(popout.weeklyEpa)" fill="none" :stroke="popout.color" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
                        <circle v-for="pt in popout.weeklyEpa" :key="pt.week"
                          :cx="weekChartX(pt.week, popout.weeklyEpa)" :cy="weekChartY(pt.avgEpa, popout.weeklyEpa)"
                          r="2.5" :fill="pt.avgEpa >= 0 ? popout.color : '#475569'" stroke="#1a2030" stroke-width="0.8"/>
                        <text v-for="pt in popout.weeklyEpa" :key="'wl'+pt.week"
                          :x="weekChartX(pt.week, popout.weeklyEpa)" y="105" fill="#64748b" font-size="6.5" text-anchor="middle">Wk{{ pt.week }}</text>
                      </g>
                      <text v-else x="140" y="55" fill="#475569" font-size="9" text-anchor="middle">Insufficient week data</text>
                    </svg>
                  </div>
                  <div class="popout-chart-panel">
                    <div class="popout-section-label">Target Outcomes</div>
                    <div class="pie-row">
                      <svg class="pie-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
                        <g transform="translate(50,50)">
                          <path v-for="(slice, i) in pieSlices(popout.passResults)" :key="i"
                            :d="slice.d" :fill="slice.color" opacity="0.9" stroke="#1a2030" stroke-width="0.8"/>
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

        <!-- Project info modal -->
        <transition name="fade">
          <div v-if="showProjectInfo" class="info-popup-overlay" @click="showProjectInfo = false">
            <div class="info-popup-card project-info-card" @click.stop>
              <div class="info-popup-header">
                <span class="info-popup-title USC-theme">USC 'Lytics Wide Receiver Heatmap</span>
                <button @click="showProjectInfo = false" class="btn-close-custom">&times;</button>
              </div>
              <div class="p-4">
                <h5 class="USC-theme"><strong>Strategic Overview</strong></h5>
                <p>This visualization models situational route distributions for a selected offensive unit. Background 'ghost' paths represent raw historical frequency, while the highlighted composite routes synthesize the geometric average of routes at each alignment.</p>
                <div class="feature-grid">
                  <div class="feature-item"><strong>EPA Modeling</strong><p>Returns the point-value of every route run in specific game contexts.</p></div>
                  <div class="feature-item"><strong>Real-time Filtering</strong><p>Instantly adjusts recommendations based on Team, Down, Distance, and Quarter.</p></div>
                  <div class="feature-item"><strong>Strike Corridors</strong><p>Visualizes spatial success rates to identify high-probability throw zones.</p></div>
                </div>
                <div class="mt-4 p-3 bg-light rounded border">
                  <small class="text-muted">
                    <p><strong>Data Source:</strong> PFF Historical Dataset (2025 Season).</p>
                    <p><strong>Optimization:</strong> Progressive D3.js rendering with 250ms debouncing.</p>
                    <p><strong>Author:</strong> <a href="https://www.linkedin.com/in/benjamin-harris-myers-b31042232/" target="_blank" rel="noopener noreferrer">Benjamin Harris-Myers</a></p>
                  </small>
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
  position: absolute; top: 0; left: 0; width: 100%; height: 100%;
  background: rgba(255,255,255,0.85);
  display: flex; flex-direction: column; justify-content: center; align-items: center;
  z-index: 1000; backdrop-filter: blur(2px);
}
main { background-color: #ffffff !important; }
.header-bar {
  padding: 14px 24px; background: #fff; border-bottom: 1px solid #dee2e6;
  color: #212529; display: flex; justify-content: space-between;
  align-items: center; gap: 16px; flex-wrap: wrap;
}
.header-viz-title { font-size: 0.9rem; font-weight: 600; color: #94a3b8; letter-spacing: 0.3px; }
.header-divider { width: 1px; height: 28px; background: #2a3340; }
.header-filter-label { font-size: 0.65rem; font-weight: 700; color: #990000; text-transform: uppercase; letter-spacing: 1px; }
.header-select {
  width: 90px; font-size: 0.8rem; padding: 2px 8px;
  background-color: #ffffff !important; color: #212529 !important;
  border: 1px solid #dee2e6 !important; border-radius: 4px;
}
.header-select option { background-color: #ffffff; color: #212529; }
.header-select:focus { border-color: #FFCC00; box-shadow: 0 0 0 0.2rem rgba(153,0,0,0.25); }
.stat small { font-size: 0.6rem; color: #555; display: block; margin-bottom: -2px; }
.stat div { font-size: 1.35rem; font-weight: 900; line-height: 1; }
.sidebar { background-color: #f8f9fa !important; border-right: 1px solid #dee2e6 !important; }
.sidebar::-webkit-scrollbar { width: 5px; }
.sidebar::-webkit-scrollbar-thumb { background: #333; border-radius: 10px; }
.section-label { font-size: 0.65rem; font-weight: 800; color: #666; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; display: block; }
.field-wrapper { padding: 10px 20px; box-sizing: border-box; }

/* ── Rank tiers ── */
.pos-row { padding: 8px 0; border-bottom: 1px solid #e2e8f0; transition: background 0.15s; }
.rank-tier-1 { background: linear-gradient(90deg,rgba(255,204,0,0.10),transparent); border-left: 3px solid #FFCC00; padding-left: 8px; margin-left: -12px; margin-right: -12px; padding-right: 12px; border-radius: 2px; }
.rank-tier-2 { background: linear-gradient(90deg,rgba(100,160,255,0.07),transparent); border-left: 3px solid rgba(100,160,255,0.6); padding-left: 8px; margin-left: -12px; margin-right: -12px; padding-right: 12px; border-radius: 2px; }
.rank-tier-3 { background: linear-gradient(90deg,rgba(150,150,150,0.05),transparent); border-left: 3px solid rgba(150,150,150,0.35); padding-left: 8px; margin-left: -12px; margin-right: -12px; padding-right: 12px; border-radius: 2px; }
.rank-tier-4 { background: transparent; border-left: 3px solid rgba(100,100,100,0.2); padding-left: 8px; margin-left: -12px; margin-right: -12px; padding-right: 12px; border-radius: 2px; }
.pos-rank { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; font-size: 0.6rem; font-weight: 800; flex-shrink: 0; }
.rank-badge-1 { color: #FFCC00; background: rgba(255,204,0,0.18); border: 1px solid rgba(255,204,0,0.5); }
.rank-badge-2 { color: #93c5fd; background: rgba(100,160,255,0.12); border: 1px solid rgba(100,160,255,0.35); }
.rank-badge-3 { color: #94a3b8; background: rgba(150,150,150,0.10); border: 1px solid rgba(150,150,150,0.25); }
.rank-badge-4 { color: #64748b; background: rgba(100,100,100,0.06); border: 1px solid rgba(100,100,100,0.15); }
.rank-label-1 { color: #1e293b; }
.rank-label-2 { color: #334155; }
.rank-label-3 { color: #475569; }
.rank-label-4 { color: #64748b; }
.rank-route-1 { font-size: 0.8rem;  font-weight: 800; }
.rank-route-2 { font-size: 0.78rem; font-weight: 700; opacity: 0.85; }
.rank-route-3 { font-size: 0.75rem; font-weight: 600; opacity: 0.65; }
.rank-route-4 { font-size: 0.72rem; font-weight: 500; opacity: 0.45; }
.rank-meta { color: #64748b; }
.rank-meta-1 { opacity: 1.0; } .rank-meta-2 { opacity: 0.75; } .rank-meta-3 { opacity: 0.55; } .rank-meta-4 { opacity: 0.38; }
.pos-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.pos-row-empty { opacity: 0.35; padding: 6px 0; border-bottom: 1px solid #f1f5f9; }

/* ── Buttons ── */
.info-btn-xs { width: 14px; height: 14px; border-radius: 50%; border: 1px solid #4a5568; background: none; color: #4a5568; font-size: 0.55rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 0; vertical-align: middle; margin-left: 2px; }
.info-btn-xs:hover { color: #94a3b8; border-color: #94a3b8; }
.info-btn-main { background: #990000; color: white; border: none; border-radius: 4px; padding: 4px 12px; font-size: 0.75rem; font-weight: bold; transition: all 0.2s; }
.info-btn-main:hover { background: #FFCC00; color: #990000; }
.btn-close-custom { background: none; border: none; color: #64748b; font-size: 1.4rem; line-height: 1; cursor: pointer; padding: 0 4px; }
.btn-close-custom:hover { color: #e2e8f0; }

/* ── Info popups ── */
.info-popup-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 100; background: rgba(0,0,0,0.6); backdrop-filter: blur(2px); }
.info-popup-card { background: #FFCC00; border: 1px solid #2a3a4a; border-radius: 8px; padding: 20px 24px; max-width: 420px; color: #990000; font-size: 0.82rem; line-height: 1.5; box-shadow: 0 8px 32px rgba(0,0,0,0.5); max-height: 80vh; overflow-y: auto; }
.info-popup-card p { margin-bottom: 10px; }
.info-popup-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
.info-popup-title { font-size: 1.1rem; font-weight: 800; color: #e2e8f0; }
.route-def-row { margin-bottom: 8px; font-size: 0.8rem; }
.USC-theme { color: #990000 !important; font-size: 1.5rem; }

/* ── Strike corridor ── */
.strike-legend { position: absolute; top: 50%; right: 12px; transform: translateY(-50%); z-index: 5; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.strike-legend-header { display: flex; align-items: center; gap: 4px; }
.strike-legend-title { font-size: 0.6rem; font-weight: 700; color: #6b7685; letter-spacing: 0.5px; }
.strike-legend-bar { display: flex; gap: 3px; align-items: stretch; }
.strike-bar-gradient { width: 8px; height: 100px; border-radius: 3px; background: linear-gradient(to bottom,#990000,#FF8000,#FFCC00,#ffffff); border: 1px solid #2a3340; }
.strike-bar-ticks { display: flex; flex-direction: column; justify-content: space-between; padding: 1px 0; }
.strike-tick span { font-size: 0.5rem; color: #4a5568; line-height: 1; }
.strike-example { display: inline-block; width: 12px; height: 12px; border-radius: 2px; vertical-align: middle; margin-right: 4px; }
.strike-example.high { background: #990000; }
.strike-example.low  { background: rgba(255,204,0,0.5); border: 1px solid #aaa; }

/* ── Overlays ── */
.placeholder-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 10; background: rgba(0,0,0,0.6); }
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.spinner-border { color: #990000; }

/* ── Popout ── */
.popout-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 100; background: rgba(0,0,0,0.65); backdrop-filter: blur(3px); }
.popout-card { background: #1a2030; border: 1px solid #2a3a4a; border-radius: 12px; padding: 20px 24px; width: min(820px,92vw); max-height: 88vh; overflow-y: auto; color: #cbd5e1; font-size: 0.82rem; line-height: 1.5; box-shadow: 0 16px 48px rgba(0,0,0,0.7); }
.popout-header { display: flex; justify-content: space-between; align-items: flex-start; border-left: 4px solid; padding-left: 12px; margin-bottom: 16px; }
.popout-subtitle { font-size: 0.62rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2px; }
.popout-title { display: flex; align-items: baseline; gap: 10px; }
.popout-title span:first-child { font-size: 0.85rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
.popout-route-name { font-size: 1.5rem; font-weight: 900; color: #e2e8f0; }
.popout-stats-row { display: flex; flex-wrap: wrap; gap: 8px 16px; background: #111827; border-radius: 8px; padding: 12px 16px; margin-bottom: 12px; }
.popout-stat { display: flex; flex-direction: column; min-width: 70px; }
.popout-stat-label { font-size: 0.58rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
.popout-stat-value { font-size: 1rem; font-weight: 900; color: #e2e8f0; }
.popout-receivers { margin-bottom: 12px; }
.popout-section-label { font-size: 0.6rem; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; display: block; }
.popout-receiver-list { display: flex; gap: 16px; flex-wrap: wrap; }
.popout-receiver-row { display: flex; align-items: center; gap: 8px; background: #111827; border-radius: 6px; padding: 4px 10px; font-size: 0.78rem; }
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
.popout-hint { font-size: 0.62rem; color: #4a5568; text-align: center; padding-top: 8px; border-top: 1px solid #1e293b; }

/* ── Project info ── */
.feature-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 20px; }
.feature-item strong { display: block; color: #990000; margin-bottom: 5px; font-size: 1rem; }
.project-info-card { max-width: 600px; }
</style>