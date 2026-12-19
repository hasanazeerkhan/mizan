// Default vaccination schedule, following the IAP (Indian Academy of Pediatrics)
// immunisation timetable. It is a starting point only: every dose can be
// re-dated, skipped or deleted, and extra doses added, to match the paediatrician.
// at: { d | w | m | y } after the date of birth.
export const IAP_SCHEDULE = [
  { label: 'Birth', at: { d: 0 }, names: ['BCG', 'OPV-0', 'Hepatitis B-1'] },
  { label: '6 weeks', at: { w: 6 }, names: ['DTwP/DTaP-1', 'IPV-1', 'Hib-1', 'Hepatitis B-2', 'Rotavirus-1', 'PCV-1'] },
  { label: '10 weeks', at: { w: 10 }, names: ['DTwP/DTaP-2', 'IPV-2', 'Hib-2', 'Hepatitis B-3', 'Rotavirus-2', 'PCV-2'] },
  { label: '14 weeks', at: { w: 14 }, names: ['DTwP/DTaP-3', 'IPV-3', 'Hib-3', 'Hepatitis B-4', 'Rotavirus-3', 'PCV-3'] },
  { label: '6 months', at: { m: 6 }, names: ['Influenza-1', 'OPV-1'] },
  { label: '7 months', at: { m: 7 }, names: ['Influenza-2'] },
  { label: '9 months', at: { m: 9 }, names: ['MMR-1', 'OPV-2', 'Typhoid conjugate'] },
  { label: '12 months', at: { m: 12 }, names: ['Hepatitis A-1'] },
  { label: '15 months', at: { m: 15 }, names: ['MMR-2', 'Varicella-1', 'PCV booster'] },
  { label: '16 months', at: { m: 16 }, names: ['DTwP/DTaP booster-1', 'IPV booster-1', 'Hib booster-1'] },
  { label: '18 months', at: { m: 18 }, names: ['Hepatitis A-2', 'Varicella-2'] },
  { label: '2 years', at: { y: 2 }, names: ['Influenza (yearly)'] },
  { label: '3 years', at: { y: 3 }, names: ['Influenza (yearly)'] },
  { label: '4 years', at: { y: 4 }, names: ['Influenza (yearly)'] },
  { label: '5 years', at: { y: 5 }, names: ['DTwP/DTaP booster-2', 'IPV booster-2', 'MMR-3', 'Influenza (yearly)'] },
  { label: '9 years', at: { y: 9 }, names: ['HPV-1'] },
  { label: '9½ years', at: { m: 114 }, names: ['HPV-2'] },
  { label: '10 years', at: { y: 10 }, names: ['Tdap'] },
];
