// ── Field SVG layout ──────────────────────────────────────────────
export const FIELD_WIDTH  = 90
export const FIELD_HEIGHT = 65
export const LOS_SCREEN_Y = 56
export const YARD_SCALE   = 1.05

// ── Receiver alignment groups ─────────────────────────────────────
export const POSITIONS = [
  { key: 'BOUNDARY_WR',   label: 'Boundary WR',  startX:  32, color: '#f87171' },
  { key: 'BOUNDARY_SLOT', label: 'Boundary Slot', startX:  16, color: '#fb923c' },
  { key: 'FIELD_SLOT',    label: 'Field Slot',    startX: -16, color: '#a78bfa' },
  { key: 'FIELD_WR',      label: 'Field WR',      startX: -32, color: '#60a5fa' },
]

// Lookup: position key → startX (used by heatmap corridor points)
export const POS_START_X = Object.fromEntries(POSITIONS.map(p => [p.key, p.startX]))

// PFF alignment code sets used by classifyPosition()
export const WR_KEYS   = new Set(['LWR', 'RWR', 'SRoWR', 'SLoWR'])
export const SLOT_KEYS = new Set(['SLWR', 'SLiWR', 'SRWR', 'SRiWR'])

// Minimum play count for a route to appear in analysis
export const MIN_SAMPLE = 3

// Pie chart color palette (popout target outcomes)
export const PIE_COLORS = ['#22c55e', '#ef4444', '#f59e0b', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8']