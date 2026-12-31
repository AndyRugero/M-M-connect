/**
 * Curated color library for M&M Connect shift boxes (12 themes) & worker chips (16 colors).
 * Shared across the Admin KW Matrix UI and the Landscape A4 Admin & Staff PDF exports
 * so screen colors and downloaded PDFs match 1:1.
 */

export type ShiftThemeId =
  | 'cobalt'
  | 'terracotta'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'teal'
  | 'violet'
  | 'sky'
  | 'indigo'
  | 'plum'
  | 'olive'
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
  'cobalt',
  'terracotta',
  'emerald',
  'violet',
  'amber',
  'rose',
  'teal',
  'indigo',
  'plum',
  'sky',
  'coral',
  'olive',
];

export const SHIFT_BOX_THEMES: Record<ShiftThemeId, ShiftBoxTheme> = {
  cobalt: { id: 'cobalt', pdfFill: [236, 243, 254], pdfBorder: [37, 99, 235], pdfAccentText: [30, 64, 175] },
  terracotta: { id: 'terracotta', pdfFill: [255, 241, 232], pdfBorder: [234, 88, 12], pdfAccentText: [154, 52, 18] },
  amber: { id: 'amber', pdfFill: [254, 248, 224], pdfBorder: [217, 119, 6], pdfAccentText: [146, 64, 14] },
  emerald: { id: 'emerald', pdfFill: [234, 248, 240], pdfBorder: [22, 101, 52], pdfAccentText: [20, 83, 45] },
  rose: { id: 'rose', pdfFill: [255, 238, 242], pdfBorder: [225, 29, 72], pdfAccentText: [159, 18, 57] },
  teal: { id: 'teal', pdfFill: [232, 250, 248], pdfBorder: [13, 148, 136], pdfAccentText: [17, 94, 89] },
  violet: { id: 'violet', pdfFill: [244, 238, 255], pdfBorder: [124, 58, 237], pdfAccentText: [91, 33, 182] },
  sky: { id: 'sky', pdfFill: [233, 246, 255], pdfBorder: [2, 132, 199], pdfAccentText: [7, 89, 133] },
  indigo: { id: 'indigo', pdfFill: [238, 240, 255], pdfBorder: [79, 70, 229], pdfAccentText: [55, 48, 163] },
  plum: { id: 'plum', pdfFill: [252, 236, 252], pdfBorder: [162, 28, 175], pdfAccentText: [112, 26, 117] },
  olive: { id: 'olive', pdfFill: [244, 249, 232], pdfBorder: [101, 163, 13], pdfAccentText: [63, 98, 18] },
  coral: { id: 'coral', pdfFill: [255, 239, 235], pdfBorder: [184, 85, 58], pdfAccentText: [142, 55, 34] },
};

/** Base department -> cool distinct theme mapping */
export function getBaseDepartmentTheme(department: string): ShiftThemeId {
  const d = department.toLowerCase();
  if (d.includes('halal')) return 'emerald';
  if (d.includes('patisserie') || d.includes('bäckerei') || d.includes('pat')) return 'rose';
  if (d.includes('pre-cut') || d.includes('vorbereitung')) return 'teal';
  if (d.includes('küchenhilfe')) return 'amber';
  if (d.includes('koch') || d.includes('warme küche') || d.includes('küche') || d.includes('produktion') || d.includes('kantine')) {
    return 'terracotta';
  }
  if (d.includes('bar') || d.includes('lounge') || d.includes('vip') || d.includes('café') || d.includes('salon')) {
    return 'plum';
  }
  if (d.includes('catering') || d.includes('event')) return 'coral';
  if (d.includes('service')) return 'cobalt';
  if (d.includes('abwasch') || d.includes('spüle')) return 'sky';
  if (d.includes('logistik') || d.includes('fahrer') || d.includes('aufbau') || d.includes('lager') || d.includes('dispatch')) {
    return 'violet';
  }
  if (d.includes('garderobe')) return 'olive';
  if (d.includes('rezeption') || d.includes('büro') || d.includes('fma')) return 'indigo';
  return 'indigo';
}

/**
 * Pick a distinct ShiftThemeId for each shift box in a day/venue cell.
 * - Different departments get their dedicated distinct color (e.g. Service=cobalt, Koch=terracotta, Halal=emerald).
 * - Multiple shifts in the SAME day/venue with the SAME department at DIFFERENT hours
 *   automatically get a different unused complementary color from the 12-color palette!
 */
export function assignDistinctThemesForCell<T extends { department: string }>(
  cellShifts: T[]
): ShiftThemeId[] {
  const used = new Set<ShiftThemeId>();
  return cellShifts.map((shift, idx) => {
    const preferred = getBaseDepartmentTheme(shift.department);
    if (!used.has(preferred)) {
      used.add(preferred);
      return preferred;
    }
    const startOffset = (SHIFT_THEME_ORDER.indexOf(preferred) + 1 + idx) % SHIFT_THEME_ORDER.length;
    for (let step = 0; step < SHIFT_THEME_ORDER.length; step += 1) {
      const candidate = SHIFT_THEME_ORDER[(startOffset + step) % SHIFT_THEME_ORDER.length];
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
    return SHIFT_THEME_ORDER[idx % SHIFT_THEME_ORDER.length];
  });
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
