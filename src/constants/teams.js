export const TEAM_MAP = {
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
  'VAMI': 'VMI',
}

export const getTeamDisplayName = (code) => TEAM_MAP[code] || code