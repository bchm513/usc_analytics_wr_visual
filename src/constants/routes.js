export const ROUTE_DEFS = {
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

export const ROUTE_SHAPES = {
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

// Sharp = plant-and-break (Out, Hitch, Dig). Curved = rounded arc (Post, Corner, Cross).
export const ROUTE_CUT_STYLE = {
  Out:      'sharp',
  Hitch:    'sharp',
  Curl:     'sharp',
  Slant:    'sharp',
  Comeback: 'sharp',
  Dig:      'sharp',
  Post:     'curved',
  Corner:   'curved',
  Cross:    'curved',
  Wheel:    'curved',
  Angle:    'curved',
  Flat:     'curved',
}