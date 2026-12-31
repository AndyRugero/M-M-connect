/**
 * Curated color library for M&M Connect shift boxes (16 vibrant themes) & worker chips (16 colors).
 * Shared across the Admin KW Matrix UI and the Landscape A4 Admin & Staff PDF exports
 * so screen colors and downloaded PDFs match 1:1.
 */

export type ShiftThemeId =
  | 'emerald'
  | 'yellow'
  | 'indigo'
  | 'teal'
  | 'cobalt'
  | 'violet'
  | 'amber'
  | 'sky'
  | 'olive'
  | 'plum'
  | 'cyan'
  | 'mint'
  | 'fuchsia'
  | 'terracotta'
  | 'rose'
  | 'coral';

export interface ShiftBoxTheme {
  id: ShiftThemeId;
  /** Light-mode RGB for PDF fill */
  pdfFill: [number, number, number];
  /** Crisp border / left accent RGB for PDF */
  pdfBorder: [number, number, number];
  /** Department badge text RGB for PDF */
  pdfAccentText: [number, number, number];
}

export const SHIFT_THEME_ORDER: ShiftThemeId[] = [
  'emerald',
  'yellow',
  'indigo',
  'teal',
  'cobalt',
  'violet',
  'amber',
  'sky',
  'olive',
  'plum',
  'cyan',
  'mint',
  'fuchsia',
  'terracotta',
  'rose',
  'coral',
];

export const SHIFT_BOX_THEMES: Record<ShiftThemeId, ShiftBoxTheme> = {
  emerald:    { id: 'emerald',    pdfFill: [232, 249, 238], pdfBorder: [22, 163, 74],  pdfAccentText: [20, 83, 45] },
  yellow:     { id: 'yellow',     pdfFill: [254, 250, 221], pdfBorder: [202, 138, 4],  pdfAccentText: [133, 77, 14] },
  indigo:     { id: 'indigo',     pdfFill: [238, 240, 255], pdfBorder: [79, 70, 229],  pdfAccentText: [55, 48, 163] },
  teal:       { id: 'teal',       pdfFill: [230, 250, 248], pdfBorder: [13, 148, 136], pdfAccentText: [17, 94, 89] },
  cobalt:     { id: 'cobalt',     pdfFill: [235, 243, 255], pdfBorder: [37, 99, 235],  pdfAccentText: [30, 64, 175] },
  violet:     { id: 'violet',     pdfFill: [244, 238, 255], pdfBorder: [124, 58, 237], pdfAccentText: [91, 33, 182] },
  amber:      { id: 'amber',      pdfFill: [254, 245, 222], pdfBorder: [217, 119, 6],  pdfAccentText: [146, 64, 14] },
  sky:        { id: 'sky',        pdfFill: [232, 246, 255], pdfBorder: [2, 132, 199],  pdfAccentText: [7, 89, 133] },
  olive:      { id: 'olive',      pdfFill: [242, 249, 228], pdfBorder: [101, 163, 13], pdfAccentText: [63, 98, 18] },
  plum:       { id: 'plum',       pdfFill: [251, 236, 253], pdfBorder: [162, 28, 175], pdfAccentText: [112, 26, 117] },
  cyan:       { id: 'cyan',       pdfFill: [230, 250, 254], pdfBorder: [8, 145, 178],  pdfAccentText: [21, 94, 117] },
  mint:       { id: 'mint',       pdfFill: [232, 250, 243], pdfBorder: [5, 150, 105],  pdfAccentText: [6, 95, 70] },
  fuchsia:    { id: 'fuchsia',    pdfFill: [253, 238, 252], pdfBorder: [192, 38, 211], pdfAccentText: [134, 25, 143] },
  terracotta: { id: 'terracotta', pdfFill: [255, 242, 232], pdfBorder: [234, 88, 12],  pdfAccentText: [154, 52, 18] },
  rose:       { id: 'rose',       pdfFill: [253, 238, 246], pdfBorder: [219, 39, 119], pdfAccentText: [157, 23, 77] },
  coral:      { id: 'coral',      pdfFill: [255, 240, 234], pdfBorder: [232, 91, 42],  pdfAccentText: [154, 52, 18] },
};

export interface ShiftThemeSeed {
  id?: string;
  date?: string;
  startTime?: string;
  endTimeApprox?: string;
  client?: string;
  department: string;
}

/** High-avalanche deterministic hash so every shift gets a varied, random-looking color across all 16 themes. */
function avalancheHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Murmur3 fmix32 avalanche so adjacent dates/IDs jump to completely different colors
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Pick a varied, random-looking theme from the full 16-color palette for any shift (green, yellow, indigo, teal, violet, sky, etc.). */
export function pickRandomShiftTheme(shift: ShiftThemeSeed): ShiftThemeId {
  const key = [
    shift.id || '',
    shift.date || '',
    shift.startTime || '',
    shift.endTimeApprox || '',
    shift.department.trim().toLowerCase(),
    (shift.client || '').trim().toLowerCase(),
  ].join('|');
  const idx = avalancheHash(key) % SHIFT_THEME_ORDER.length;
  return SHIFT_THEME_ORDER[idx];
}

/** Backwards-compatible helper for department badges when only a department name is available. */
export function getBaseDepartmentTheme(department: string): ShiftThemeId {
  return pickRandomShiftTheme({ department });
}

/**
 * Pick a distinct, varied ShiftThemeId for each shift box in a day/venue cell.
 * - Uses all 16 colors (emerald green, yellow, indigo, teal, cobalt, violet, amber, sky, lime, plum, cyan, mint, etc.)
 *   with random-looking distribution per shift rather than locking Warme Küche to red/orange.
 * - Guarantees multiple shifts in the same day/venue NEVER share the same color.
 * - Optional avoidTheme prevents repeating the immediately preceding day's color on the same row.
 */
export function assignDistinctThemesForCell<T extends ShiftThemeSeed>(
  cellShifts: T[],
  avoidTheme?: ShiftThemeId
): ShiftThemeId[] {
  const used = new Set<ShiftThemeId>();
  return cellShifts.map((shift, idx) => {
    const preferred = pickRandomShiftTheme(shift);
    if (!used.has(preferred) && (idx > 0 || preferred !== avoidTheme)) {
      used.add(preferred);
      return preferred;
    }
    const baseIdx = SHIFT_THEME_ORDER.indexOf(preferred);
    // Jump by a coprime stride (5 mod 16) so fallback picks a fresh contrasting hue
    for (let step = 1; step <= SHIFT_THEME_ORDER.length; step += 1) {
      const candidate = SHIFT_THEME_ORDER[(baseIdx + step * 5) % SHIFT_THEME_ORDER.length];
      if (!used.has(candidate) && (idx > 0 || candidate !== avoidTheme)) {
        used.add(candidate);
        return candidate;
      }
    }
    return SHIFT_THEME_ORDER[idx % SHIFT_THEME_ORDER.length];
  });
}

/** Assign varied distinct themes across an entire 7-day venue row so adjacent days never clash either. */
export function assignDistinctThemesForRow<T extends ShiftThemeSeed>(
  byDate: Record<string, T[]>,
  dates: string[]
): Record<string, ShiftThemeId[]> {
  const result: Record<string, ShiftThemeId[]> = {};
  let prevLastTheme: ShiftThemeId | undefined;
  for (const iso of dates) {
    const list = byDate[iso] ?? [];
    if (list.length === 0) {
      result[iso] = [];
      continue;
    }
    const themes = assignDistinctThemesForCell(list, prevLastTheme);
    result[iso] = themes;
    prevLastTheme = themes[themes.length - 1];
  }
  return result;
}

export interface WorkerBadgePdfColors {
  fill: [number, number, number];
  border: [number, number, number];
  text: [number, number, number];
}

/** 16 curated distinct worker pill colors (matches .mm-et-person--c0 .. --c15) */
export const WORKER_COLOR_COUNT = 16;

export const WORKER_BADGE_PDF_COLORS: WorkerBadgePdfColors[] = [
  { fill: [220, 252, 231], border: [134, 239, 172], text: [20, 83, 45] },     // c0 emerald
  { fill: [219, 234, 254], border: [147, 197, 253], text: [30, 58, 138] },    // c1 cobalt
  { fill: [255, 237, 213], border: [253, 186, 116], text: [154, 52, 18] },    // c2 orange
  { fill: [243, 232, 255], border: [216, 180, 254], text: [88, 28, 135] },    // c3 purple
  { fill: [204, 251, 241], border: [94, 234, 212], text: [17, 94, 89] },      // c4 teal
  { fill: [254, 243, 199], border: [252, 211, 77], text: [120, 53, 15] },     // c5 amber
  { fill: [255, 228, 230], border: [253, 164, 175], text: [136, 19, 55] },    // c6 rose
  { fill: [224, 231, 255], border: [165, 180, 252], text: [49, 46, 129] },    // c7 indigo
  { fill: [224, 242, 254], border: [125, 211, 252], text: [12, 74, 110] },    // c8 sky
  { fill: [250, 232, 255], border: [240, 171, 252], text: [112, 26, 117] },   // c9 fuchsia
  { fill: [236, 252, 203], border: [190, 242, 100], text: [54, 83, 20] },     // c10 lime
  { fill: [255, 228, 214], border: [251, 176, 143], text: [140, 45, 25] },    // c11 coral
  { fill: [207, 250, 254], border: [103, 232, 249], text: [22, 78, 99] },     // c12 cyan
  { fill: [252, 231, 243], border: [249, 168, 212], text: [131, 24, 67] },    // c13 pink
  { fill: [254, 249, 195], border: [253, 224, 71], text: [113, 63, 18] },     // c14 yellow
  { fill: [226, 232, 240], border: [148, 163, 184], text: [30, 41, 59] },     // c15 slate
];

export function hashWorkerColorSlot(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % WORKER_COLOR_COUNT;
}
