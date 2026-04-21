import { ref, computed } from 'vue'
import * as d3 from 'd3'
import { rawData } from './useData.js'
import { getTeamDisplayName } from '../constants/teams.js'

export function useFilters() {
  const filters = ref({
    team:    'CASC',
    years:   [],
    qtr:     1,
    down:    1,
    distMin: 10,
  })

  // All teams present in the dataset, sorted alphabetically by display name
  const sortedTeams = computed(() => {
    const uniqueCodes = [...new Set(rawData.value.map(d => d.posteam))].filter(Boolean)
    return uniqueCodes
      .map(code => ({ id: code, label: getTeamDisplayName(code) }))
      .sort((a, b) => a.label.localeCompare(b.label))
  })

  // Plays matching the current filter selection
  const scenarioData = computed(() => {
    const { team, qtr, down, distMin, years } = filters.value
    if (!team) return []
    const q   = Number(qtr)
    const dwn = Number(down)
    const dist = Number(distMin)
    return rawData.value.filter(d =>
      d.posteam === team &&
      d.qtr     === q   &&
      d.down    === dwn &&
      d.ydstogo >= dist &&
      (years.length === 0 || years.includes(d.season))
    )
  })

  // Top-level summary stats shown in the header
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

  return { filters, sortedTeams, scenarioData, stats }
}