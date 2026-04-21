import { ref } from 'vue'
import * as d3 from 'd3'

// Shared reactive state — imported by other composables that need rawData
export const rawData  = ref([])
export const teams    = ref([])
export const allYears = ref([])

/**
 * Loads and processes the CSV, populating rawData, teams, and allYears.
 * Returns the processed array so the caller can initialise filters.
 */
export async function loadData() {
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
    position:          d.position  || '',
    route_name:        d.route_name || '',
    play_id:           `${d.pff_game_id_x}_${d.pff_play_id}`,
    player_name:       d.player_name || '',
    week_x:            d.week_x ? +d.week_x : null,
    yards_after_catch: +d.yards_after_catch || 0,
  }))

  rawData.value  = processed
  teams.value    = [...new Set(processed.map(d => d.posteam).filter(Boolean))].sort()
  allYears.value = [...new Set(processed.map(d => d.season).filter(Boolean))].sort().reverse()

  return processed
}