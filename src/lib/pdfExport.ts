import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  type AppLanguage,
} from '@mm/shared';
import {
  MM_COMPANIES,
  fullName,
  type CompanySettings,
  type HoursEntry,
  type MandatoryNotice,
  type MmCompanyId,
  type ShiftItem,
  type StaffUser,
} from '../types/mmTypes';
import { localizeDepartment } from './i18n';
import { buildKwWeek, getIsoWeek, getIsoWeekFromIso } from './kwUtils';
import {
  SHIFT_BOX_THEMES,
  WORKER_BADGE_PDF_COLORS,
  WORKER_COLOR_COUNT,
  assignDistinctThemesForCell,
  hashWorkerColorSlot,
} from './colorPalette';

/**
 * Strip non-WinAnsi characters (like emojis) so jsPDF built-in Helvetica
 * renders German umlauts (ä ö ü Ä Ö Ü ß) and punctuation cleanly without garbled glyphs.
 */
function pdfText(value: string | undefined | null): string {
  if (!value) return '';
  return String(value)
    .replace(/⚠️|⚠/g, '')
    .replace(/✓|✔/g, 'OK')
    .replace(/→/g, '->')
    .replace(/[„“”]/g, '"')
    .replace(/[‚‘’]/g, "'")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function safeFilename(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function createBrandedDoc({
  title,
  subtitle,
  lang,
}: {
  title: string;
  subtitle: string;
  lang: AppLanguage;
}): { doc: jsPDF; cursorY: number } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Official M&M 4-color group bar
  const segW = pageWidth / 4;
  doc.setFillColor(47, 93, 107); // M&M Management
  doc.rect(0, 0, segW, 3.2, 'F');
  doc.setFillColor(184, 85, 58); // M&M Catering
  doc.rect(segW, 0, segW, 3.2, 'F');
  doc.setFillColor(252, 106, 34); // M&M Foodworks
  doc.rect(segW * 2, 0, segW, 3.2, 'F');
  doc.setFillColor(40, 123, 112); // M&M Vitalis
  doc.rect(segW * 3, 0, segW, 3.2, 'F');

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(32, 35, 40);
  doc.text(pdfText(title), margin, 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(92, 98, 109);
  const dateStr = new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB');
  doc.text(pdfText(subtitle), margin, 19);
  doc.text(dateStr, pageWidth - margin, 13.5, { align: 'right' });

  doc.setDrawColor(32, 35, 40);
  doc.setLineWidth(0.5);
  doc.line(margin, 22, margin + contentWidth, 22);

  return { doc, cursorY: 27 };
}

function drawKpiRow(
  doc: jsPDF,
  startY: number,
  items: Array<{ label: string; value: string }>
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 4;
  const boxW = (pageWidth - margin * 2 - gap * (items.length - 1)) / items.length;
  const boxH = 14.5;

  items.forEach((item, idx) => {
    const x = margin + idx * (boxW + gap);
    doc.setFillColor(244, 244, 242);
    doc.setDrawColor(226, 226, 220);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, boxW, boxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(32, 35, 40);
    const valLines = doc.splitTextToSize(pdfText(item.value), boxW - 5);
    doc.text(valLines[0] || '—', x + 3, startY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(92, 98, 109);
    doc.text(pdfText(item.label).toUpperCase(), x + 3, startY + 11.8);
  });

  return startY + boxH + 5;
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return (withTable.lastAutoTable?.finalY ?? fallbackY) + 5;
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 16) {
    doc.addPage();
    return 16;
  }
  return currentY;
}

function downloadPdfDoc(doc: jsPDF, filename: string): Uint8Array {
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      doc.save(filename);
    }
  }
  return bytes;
}

function drawFooterOnAllPages(doc: jsPDF, settings: CompanySettings, lang: AppLanguage): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 226, 220);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(102, 108, 117);
    doc.text(
      pdfText(`${settings.companyName} · M&M Unternehmensgruppe · ${settings.hoursReportEmail}`),
      margin,
      pageHeight - 7.5
    );
    doc.text(
      `${lang === 'de' ? 'Seite' : 'Page'} ${i} / ${pageCount}`,
      pageWidth - margin,
      pageHeight - 7.5,
      { align: 'right' }
    );
  }
}

export function extractShiftTaskAndWarning(
  shift: Pick<ShiftItem, 'specialTask' | 'warningNote' | 'notes'>
): {
  specialTask: string;
  warningNote: string;
  cleanNotes: string;
} {
  let specialTask = (shift.specialTask || '').trim();
  let warningNote = (shift.warningNote || '').trim();
  const rawNotes = (shift.notes || '').trim();

  if (rawNotes) {
    const parts = rawNotes
      .split(' · ')
      .map((p) => p.trim())
      .filter(Boolean);
    const remaining: string[] = [];
    for (const part of parts) {
      if (!specialTask && /^Aufgabe:\s*/i.test(part)) {
        specialTask = part.replace(/^Aufgabe:\s*/i, '').trim();
      } else if (!warningNote && (part.startsWith('⚠️') || part.startsWith('⚠'))) {
        warningNote = part.replace(/^⚠️?\s*/, '').trim();
      } else {
        remaining.push(part);
      }
    }
    return { specialTask, warningNote, cleanNotes: remaining.join(' · ') };
  }

  return { specialTask, warningNote, cleanNotes: '' };
}

export interface SpecialTaskPdfItem {
  task: string;
  workers: string[];
  detail?: string;
}

export interface WorkerDaySchedulePdfRow {
  date: string;
  company: keyof typeof MM_COMPANIES;
  department: string;
  startTime: string;
  endTimeApprox: string;
  client: string;
  location: string;
  contactPerson: string;
  dressCode: string;
  specialTask?: string;
  notes: string;
}

function appendSpecialTasksAndWarningToDoc(
  doc: jsPDF,
  startY: number,
  {
    specialTasks,
    warningNote,
    adminNotices,
    lang,
  }: {
    specialTasks?: SpecialTaskPdfItem[];
    warningNote?: string;
    adminNotices?: MandatoryNotice[];
    lang: AppLanguage;
  }
): number {
  let y = startY;
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const tasksList = (specialTasks || []).filter((t) => t.task.trim().length > 0);
  if (tasksList.length > 0) {
    y = ensureSpace(doc, y, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(32, 35, 40);
    doc.text(
      pdfText(
        lang === 'de'
          ? 'SPEZIFISCHE AUFGABEN (FAHRER / AUFBAU / ABBAU)'
          : 'SPECIFIC TASKS (DRIVER / SETUP / TEARDOWN)'
      ),
      margin,
      y + 3
    );

    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [32, 35, 40] },
      headStyles: { fillColor: [32, 35, 40], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 250, 248] },
      head: [
        [
          lang === 'de' ? 'Aufgabe' : 'Task',
          lang === 'de' ? 'Zuständig' : 'Assigned To',
          lang === 'de' ? 'Details' : 'Details',
        ],
      ],
      body: tasksList.map((item) => [
        pdfText(item.task),
        pdfText(item.workers.length ? item.workers.join(', ') : '—'),
        pdfText(item.detail || '—'),
      ]),
    });
    y = getLastTableY(doc, y + 20);
  }

  const trimmedWarning = pdfText(warningNote);
  if (trimmedWarning) {
    const wrappedLines = doc.splitTextToSize(trimmedWarning, contentWidth - 18);
    const boxHeight = Math.max(18, 10 + wrappedLines.length * 4.4);
    y = ensureSpace(doc, y, boxHeight + 4);

    // Highlighted warning card with crisp vector warning triangle
    doc.setFillColor(255, 244, 236);
    doc.setDrawColor(184, 85, 58);
    doc.setLineWidth(0.7);
    doc.roundedRect(margin, y, contentWidth, boxHeight, 2.5, 2.5, 'FD');

    // Draw vector warning triangle
    const tx = margin + 7.5;
    const ty = y + 5;
    doc.setFillColor(252, 106, 34);
    doc.setDrawColor(133, 44, 32);
    doc.setLineWidth(0.45);
    doc.triangle(tx, ty, tx - 4.2, ty + 7.5, tx + 4.2, ty + 7.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(32, 35, 40);
    doc.text('!', tx, ty + 6.3, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(133, 44, 32);
    doc.text(
      pdfText(lang === 'de' ? 'WICHTIGE NOTIZ / WARNUNG' : 'IMPORTANT NOTICE / WARNING'),
      margin + 15,
      y + 6.2
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(32, 35, 40);
    doc.text(wrappedLines, margin + 15, y + 11.2);

    y += boxHeight + 5;
  }

  const relevantNotices = (adminNotices || []).slice(0, 6);
  if (relevantNotices.length > 0) {
    y = ensureSpace(doc, y, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(32, 35, 40);
    doc.text(
      pdfText(
        lang === 'de'
          ? 'MITTEILUNGEN & HINWEISE VOM BÜRO'
          : 'NOTICES & UPDATES FROM THE OFFICE'
      ),
      margin,
      y + 3
    );

    autoTable(doc, {
      startY: y + 5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8.2, cellPadding: 2.5, textColor: [32, 35, 40] },
      headStyles: { fillColor: [47, 93, 107], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 250, 248] },
      head: [
        [
          lang === 'de' ? 'Typ' : 'Type',
          lang === 'de' ? 'Betreff' : 'Subject',
          lang === 'de' ? 'Nachricht' : 'Message',
        ],
      ],
      body: relevantNotices.map((n) => [
        n.type === 'warning'
          ? lang === 'de'
            ? 'WARNUNG'
            : 'WARNING'
          : n.type === 'shift_change'
            ? lang === 'de'
              ? 'Dienstplan'
              : 'Schedule'
            : n.type === 'reminder'
              ? lang === 'de'
                ? 'Erinnerung'
                : 'Reminder'
              : 'Info',
        pdfText(n.title),
        pdfText(n.body),
      ]),
    });
    y = getLastTableY(doc, y + 20);
  }

  return y;
}

export function openHoursPdfReport({
  hours,
  settings,
  lang,
  periodLabel,
}: {
  hours: HoursEntry[];
  settings: CompanySettings;
  lang: AppLanguage;
  periodLabel: string;
}): void {
  const totalMinutes = hours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );

  const { doc, cursorY } = createBrandedDoc({
    title: `${settings.companyName} · ${lang === 'de' ? 'Stundenbericht' : 'Hours Report'}`,
    subtitle: `${periodLabel} · ${settings.hoursReportEmail}`,
    lang,
  });

  const y = drawKpiRow(doc, cursorY, [
    { label: lang === 'de' ? 'Gesamtstunden' : 'Total Hours', value: formatWorkedHours(totalMinutes) },
    { label: lang === 'de' ? 'Dezimalstunden' : 'Decimal Hours', value: `${minutesToDecimalHours(totalMinutes)} h` },
    { label: lang === 'de' ? 'Einträge' : 'Entries', value: String(hours.length) },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8.2, cellPadding: 2.4, textColor: [32, 35, 40] },
    headStyles: { fillColor: [32, 35, 40], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 248] },
    head: [
      [
        lang === 'de' ? 'Mitarbeiter' : 'Employee',
        lang === 'de' ? 'Firma' : 'Company',
        lang === 'de' ? 'Datum' : 'Date',
        lang === 'de' ? 'Zeit (Pause)' : 'Time (Break)',
        lang === 'de' ? 'Stunden' : 'Hours',
        lang === 'de' ? 'Bereich' : 'Dept.',
        'Status',
      ],
    ],
    body:
      hours.length > 0
        ? hours.map((h) => {
            const mins = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
            const companyName = h.companyName || (h.company ? MM_COMPANIES[h.company].shortName : '—');
            const statusText =
              h.status === 'approved'
                ? lang === 'de'
                  ? 'Freigegeben'
                  : 'Approved'
                : h.sentToCompany
                  ? lang === 'de'
                    ? 'Gesendet'
                    : 'Submitted'
                  : lang === 'de'
                    ? 'Offen'
                    : 'Draft';
            return [
              pdfText(h.staffName),
              pdfText(companyName),
              pdfText(formatShortDate(h.date, lang)),
              `${h.startTime}-${h.endTime} Uhr (${h.breakMinutes}m)`,
              `${formatWorkedHours(mins)} (${minutesToDecimalHours(mins)} h)`,
              pdfText(h.department),
              statusText,
            ];
          })
        : [[lang === 'de' ? 'Keine Einträge' : 'No entries', '', '', '', '', '', '']],
  });

  drawFooterOnAllPages(doc, settings, lang);
  downloadPdfDoc(doc, `MM_Connect_Stundenbericht_${safeFilename(periodLabel) || 'Export'}.pdf`);
}

export function openStaffRosterPdf({
  staff,
  settings,
  lang,
}: {
  staff: StaffUser[];
  settings: CompanySettings;
  lang: AppLanguage;
}): Uint8Array {
  const { doc, cursorY } = createBrandedDoc({
    title: `${settings.companyName} · ${lang === 'de' ? 'Mitarbeiterverzeichnis' : 'Staff Directory'}`,
    subtitle: `${staff.length} ${lang === 'de' ? 'Konten' : 'accounts'}`,
    lang,
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8.3, cellPadding: 2.5, textColor: [32, 35, 40] },
    headStyles: { fillColor: [32, 35, 40], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 248] },
    head: [
      [
        'Name',
        lang === 'de' ? 'Benutzer' : 'Username',
        'E-Mail',
        lang === 'de' ? 'Telefon' : 'Phone',
        lang === 'de' ? 'Rolle' : 'Role',
        lang === 'de' ? 'Bereiche' : 'Departments',
        'Status',
      ],
    ],
    body: staff.map((u) => [
      pdfText(fullName(u)),
      `@${pdfText(u.username)}`,
      pdfText(u.email),
      pdfText(u.phone || '—'),
      u.title ? pdfText(u.title) : u.role === 'admin' ? 'Admin' : 'Mitarbeiter',
      pdfText(u.departments.join(', ')),
      u.isActive ? (lang === 'de' ? 'Aktiv' : 'Active') : lang === 'de' ? 'Inaktiv' : 'Inactive',
    ]),
  });

  drawFooterOnAllPages(doc, settings, lang);
  return downloadPdfDoc(doc, `MM_Connect_Teamliste_${new Date().toISOString().slice(0, 10)}.pdf`);
}

function getPdfDeptPalette(dept: string): {
  fill: [number, number, number];
  border: [number, number, number];
} {
  const d = dept.toLowerCase();
  if (
    d.includes('halal') ||
    d.includes('patisserie') ||
    d.includes('bäckerei') ||
    d.includes('pre-cut') ||
    d.includes('pat')
  ) {
    return { fill: [234, 248, 240], border: [22, 101, 52] };
  }
  if (d.includes('küche') || d.includes('koch') || d.includes('produktion') || d.includes('kantine')) {
    return { fill: [254, 241, 231], border: [234, 88, 12] };
  }
  if (
    d.includes('service') ||
    d.includes('catering') ||
    d.includes('bar') ||
    d.includes('lounge') ||
    d.includes('café') ||
    d.includes('salon') ||
    d.includes('vip') ||
    d.includes('event')
  ) {
    return { fill: [236, 243, 254], border: [37, 99, 235] };
  }
  if (
    d.includes('logistik') ||
    d.includes('fahrer') ||
    d.includes('abwasch') ||
    d.includes('lager') ||
    d.includes('aufbau') ||
    d.includes('dispatch')
  ) {
    return { fill: [244, 238, 255], border: [124, 58, 237] };
  }
  return { fill: [238, 244, 246], border: [47, 93, 107] };
}

function getPdfCompanyRgb(company: MmCompanyId): [number, number, number] {
  if (company === 'management') return [47, 93, 107];
  if (company === 'foodworks') return [232, 91, 42];
  return [184, 85, 58];
}

function formatPdfDayMonth(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.`;
}

export function openWorkerSchedulePdf({
  worker,
  entries,
  warningNote,
  adminNotices,
  settings,
  lang,
  weekLabel,
}: {
  worker: StaffUser;
  entries: WorkerDaySchedulePdfRow[];
  warningNote?: string;
  adminNotices?: MandatoryNotice[];
  settings: CompanySettings;
  lang: AppLanguage;
  weekLabel: string;
}): Uint8Array {
  const sorted = [...entries].sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  const workerName = fullName(worker);

  // Landscape A4 (297 x 210 mm) so the full 7-day green KW Calendar Matrix fits exactly like the app!
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 269 (matches footer & autoTable margins)

  const drawLandscapeBrandHeader = (isContinuation = false): number => {
    // Official M&M 4-color top bar
    const segW = pageWidth / 4;
    doc.setFillColor(47, 93, 107);
    doc.rect(0, 0, segW, 3.2, 'F');
    doc.setFillColor(184, 85, 58);
    doc.rect(segW, 0, segW, 3.2, 'F');
    doc.setFillColor(252, 106, 34);
    doc.rect(segW * 2, 0, segW, 3.2, 'F');
    doc.setFillColor(40, 123, 112);
    doc.rect(segW * 3, 0, segW, 3.2, 'F');

    if (isContinuation) {
      return 11;
    }

    // Green badge + title matching "My Dienstplan" header
    const badgeLabel = lang === 'de' ? 'MEIN DIENSTPLAN' : 'MY DIENSTPLAN';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const badgeW = doc.getTextWidth(badgeLabel) + 6;
    doc.setFillColor(22, 101, 52);
    doc.roundedRect(margin, 7.2, badgeW, 5.4, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(badgeLabel, margin + 3, 11);

    // Worker name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(20, 22, 25);
    doc.text(pdfText(workerName), margin + badgeW + 3.5, 11.4);

    // Count pill
    const shiftCountLabel = `${sorted.length} ${
      lang === 'de' ? (sorted.length === 1 ? 'Dienst' : 'Dienste') : sorted.length === 1 ? 'Shift' : 'Shifts'
    }`;
    const nameWidth = doc.getTextWidth(pdfText(workerName));
    const pillX = margin + badgeW + 3.5 + nameWidth + 3.5;
    doc.setFontSize(7.5);
    const pillW = doc.getTextWidth(shiftCountLabel) + 6;
    doc.setFillColor(232, 245, 237);
    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.3);
    doc.roundedRect(pillX, 7.4, pillW, 5, 2.2, 2.2, 'FD');
    doc.setTextColor(22, 101, 52);
    doc.text(shiftCountLabel, pillX + 3, 10.9);

    // Subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(92, 98, 109);
    const deptsLabel = worker.departments.map((d) => localizeDepartment(d, lang)).join(', ');
    doc.text(pdfText(`@${worker.username}${deptsLabel ? ` · ${deptsLabel}` : ''}`), margin, 16.8);

    // Right side: period + print date
    const dateStr = new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(22, 101, 52);
    doc.text(pdfText(weekLabel), pageWidth - margin, 11.2, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(102, 108, 117);
    doc.text(pdfText(`${lang === 'de' ? 'Stand' : 'Generated'}: ${dateStr}`), pageWidth - margin, 16.5, {
      align: 'right',
    });

    // Crisp green top divider
    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.6);
    doc.line(margin, 19.6, margin + contentWidth, 19.6);

    return 23.5;
  };

  let y = drawLandscapeBrandHeader(false);

  // Group shifts by ISO Kalenderwoche (KW) chronologically
  const kwGroupMap = new Map<
    string,
    { year: number; kw: number; sortKey: string; items: WorkerDaySchedulePdfRow[] }
  >();
  for (const item of sorted) {
    const info = getIsoWeekFromIso(item.date);
    const key = `${info.year}-${info.kw}`;
    const existing = kwGroupMap.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      kwGroupMap.set(key, {
        year: info.year,
        kw: info.kw,
        sortKey: `${info.year}-${String(info.kw).padStart(2, '0')}`,
        items: [item],
      });
    }
  }

  const kwGroups = Array.from(kwGroupMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  // If no shifts exist, still render a clean empty current-week calendar frame
  if (kwGroups.length === 0) {
    const cur = getIsoWeek(new Date());
    kwGroups.push({
      year: cur.year,
      kw: cur.kw,
      sortKey: `${cur.year}-${String(cur.kw).padStart(2, '0')}`,
      items: [],
    });
  }

  const venueColW = 59; // 59 + 7*30 = 269mm exact
  const dayColW = (contentWidth - venueColW) / 7; // 30mm each
  const headerH = 9.2;
  const wdLabels = lang === 'de' ? ['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'] : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

  const drawKwTableHeader = (
    topY: number,
    kwInfo: ReturnType<typeof buildKwWeek>,
    kwItems: WorkerDaySchedulePdfRow[]
  ): number => {
    // Subtle dark-green header bar matching PersonalKwScheduleTable thead
    doc.setFillColor(22, 101, 52);
    doc.rect(margin, topY, contentWidth, headerH, 'F');

    // Venue column header: [KW XX] Kunde / Ort
    doc.setFillColor(52, 128, 82);
    doc.roundedRect(margin + 2.5, topY + 2, 13.2, 5.2, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    doc.text(kwInfo.label, margin + 9.1, topY + 5.6, { align: 'center' });

    doc.setFontSize(8.2);
    doc.text(pdfText(lang === 'de' ? 'Kunde / Ort' : 'Client / Place'), margin + 17.5, topY + 5.8);

    // 7 Day column headers
    kwInfo.dates.forEach((iso, idx) => {
      const colX = margin + venueColW + idx * dayColW;
      doc.setDrawColor(56, 130, 84);
      doc.setLineWidth(0.25);
      doc.line(colX, topY, colX, topY + headerH);

      const dayCount = kwItems.filter((it) => it.date === iso).length;
      const dayLabel = `${wdLabels[idx]} ${formatPdfDayMonth(iso)}`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.7);
      doc.setTextColor(255, 255, 255);

      if (dayCount > 0) {
        const textW = doc.getTextWidth(dayLabel);
        const totalW = textW + 5.2;
        const startX = colX + (dayColW - totalW) / 2;
        doc.text(dayLabel, startX, topY + 5.8);

        // Count circle badge just like .mm-pkw-th-cnt
        const cx = startX + textW + 3;
        const cy = topY + 4.7;
        doc.setFillColor(56, 136, 88);
        doc.circle(cx, cy, 2.05, 'F');
        doc.setFontSize(6.5);
        doc.text(String(dayCount), cx, cy + 0.9, { align: 'center' });
      } else {
        doc.text(dayLabel, colX + dayColW / 2, topY + 5.8, { align: 'center' });
      }
    });

    return topY + headerH;
  };

  for (const group of kwGroups) {
    const kwInfo = buildKwWeek(group.year, group.kw);

    // Group shifts in this KW by venue (client + location), sorted A-Z
    const venueMap = new Map<
      string,
      {
        client: string;
        location: string;
        company: MmCompanyId;
        byDate: Record<string, WorkerDaySchedulePdfRow[]>;
      }
    >();

    for (const item of group.items) {
      const vKey = `${item.client.trim().toLowerCase()}|${item.location.trim().toLowerCase()}`;
      let row = venueMap.get(vKey);
      if (!row) {
        row = {
          client: item.client,
          location: item.location,
          company: item.company ?? 'catering',
          byDate: {},
        };
        venueMap.set(vKey, row);
      }
      if (!row.byDate[item.date]) row.byDate[item.date] = [];
      row.byDate[item.date].push(item);
    }

    const venueRows = Array.from(venueMap.values()).sort((a, b) => a.client.localeCompare(b.client, 'de'));

    // Need space for KW strip + header + at least 1 row
    if (y + 36 > doc.internal.pageSize.getHeight() - 16) {
      doc.addPage();
      y = drawLandscapeBrandHeader(true);
    }

    // Subtle green KW sub-banner strip (matches .mm-pkw-nav-row)
    const blockStartY = y;
    doc.setFillColor(242, 248, 244);
    doc.rect(margin, y, contentWidth, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(20, 83, 45);
    doc.text(
      pdfText(
        `${kwInfo.label} (${formatPdfDayMonth(kwInfo.startIso)}-${formatPdfDayMonth(kwInfo.endIso)})`
      ),
      margin + 3,
      y + 4.6
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(70, 96, 80);
    doc.text(
      pdfText(
        `${group.items.length} ${
          lang === 'de'
            ? group.items.length === 1
              ? 'Dienst'
              : 'Dienste'
            : group.items.length === 1
              ? 'Shift'
              : 'Shifts'
        }`
      ),
      margin + contentWidth - 3,
      y + 4.6,
      { align: 'right' }
    );
    y += 6.8;

    y = drawKwTableHeader(y, kwInfo, group.items);
    let currentFrameTop = blockStartY;

    if (venueRows.length === 0) {
      const emptyH = 16;
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, y, contentWidth, emptyH, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(110, 116, 125);
      doc.text(
        pdfText(
          lang === 'de'
            ? `Keine Dienste in ${kwInfo.label} geplant.`
            : `No shifts scheduled in ${kwInfo.label}.`
        ),
        margin + contentWidth / 2,
        y + 9.5,
        { align: 'center' }
      );
      y += emptyH;
    } else {
      venueRows.forEach((row, rowIdx) => {
        // Measure client & address lines
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        const clientLines = doc.splitTextToSize(pdfText(row.client), venueColW - 8).slice(0, 2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        const locLines = doc.splitTextToSize(pdfText(row.location), venueColW - 8).slice(0, 2);

        const venueContentH = 4 + clientLines.length * 3.7 + 5.2 + locLines.length * 3.1 + 3;

        // Measure tallest day cell in this row
        let maxDayH = 0;
        const measuredByDate: Record<
          string,
          Array<{
            item: WorkerDaySchedulePdfRow;
            deptLines: string[];
            boxH: number;
          }>
        > = {};

        for (const iso of kwInfo.dates) {
          const dayItems = row.byDate[iso] ?? [];
          let cellH = 3.2;
          const entriesMeasured: Array<{
            item: WorkerDaySchedulePdfRow;
            deptLines: string[];
            boxH: number;
          }> = [];

          for (const it of dayItems) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            const deptLabel = pdfText(localizeDepartment(it.department, lang));
            const deptLines = doc.splitTextToSize(deptLabel, dayColW - 6.4).slice(0, 2);
            const hasTask = Boolean(it.specialTask && it.specialTask.trim());
            const boxH = 5.6 + deptLines.length * 3.1 + (hasTask ? 3.5 : 0) + 1.8;
            entriesMeasured.push({ item: it, deptLines, boxH });
            cellH += boxH + 1.8;
          }
          measuredByDate[iso] = entriesMeasured;
          if (dayItems.length > 0 && cellH + 1.4 > maxDayH) {
            maxDayH = cellH + 1.4;
          }
        }

        const rowH = Math.max(21, venueContentH, maxDayH);

        // Handle page overflow cleanly with closing frame + repeated green header
        if (y + rowH > doc.internal.pageSize.getHeight() - 16) {
          doc.setDrawColor(22, 101, 52);
          doc.setLineWidth(0.6);
          doc.rect(margin, currentFrameTop, contentWidth, y - currentFrameTop, 'S');

          doc.addPage();
          y = drawLandscapeBrandHeader(true);
          currentFrameTop = y;
          y = drawKwTableHeader(y, kwInfo, group.items);
        }

        // Row background (subtle alternating row tint)
        if (rowIdx % 2 === 1) {
          doc.setFillColor(250, 251, 250);
          doc.rect(margin, y, contentWidth, rowH, 'F');
        } else {
          doc.setFillColor(255, 255, 255);
          doc.rect(margin, y, contentWidth, rowH, 'F');
        }

        // Venue cell left company color bar (matches .mm-pkw-row--catering/management/foodworks)
        const compRgb = getPdfCompanyRgb(row.company);
        doc.setFillColor(compRgb[0], compRgb[1], compRgb[2]);
        doc.rect(margin, y, 2.1, rowH, 'F');

        // Client name
        let vy = y + 5.2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        doc.setTextColor(20, 22, 25);
        doc.text(clientLines, margin + 4.2, vy);
        vy += clientLines.length * 3.7 + 0.6;

        // Company tag pill
        const compLabel =
          row.company === 'management'
            ? 'MANAGEMENT'
            : row.company === 'foodworks'
              ? 'FOODWORKS'
              : 'CATERING';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.8);
        const tagW = doc.getTextWidth(compLabel) + 3.4;
        doc.setFillColor(compRgb[0], compRgb[1], compRgb[2]);
        doc.roundedRect(margin + 4.2, vy - 2.3, tagW, 3.6, 0.8, 0.8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.text(compLabel, margin + 5.9, vy + 0.3);
        vy += 4.2;

        // Location / Address
        if (locLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.8);
          doc.setTextColor(96, 102, 112);
          doc.text(locLines, margin + 4.2, vy);
        }

        // Grid borders for venue cell + 7 day cells
        doc.setDrawColor(220, 226, 222);
        doc.setLineWidth(0.25);
        doc.line(margin, y + rowH, margin + contentWidth, y + rowH);
        doc.line(margin + venueColW, y, margin + venueColW, y + rowH);

        // Draw each day cell
        kwInfo.dates.forEach((iso, dayIdx) => {
          const colX = margin + venueColW + dayIdx * dayColW;
          if (dayIdx > 0) {
            doc.setDrawColor(228, 232, 229);
            doc.setLineWidth(0.2);
            doc.line(colX, y, colX, y + rowH);
          }

          const slots = measuredByDate[iso] ?? [];
          if (slots.length === 0) {
            // Subtle centered dash just like .mm-pkw-dash
            doc.setDrawColor(200, 206, 202);
            doc.setLineWidth(0.3);
            const midX = colX + dayColW / 2;
            const midY = y + rowH / 2;
            doc.line(midX - 1.8, midY, midX + 1.8, midY);
            return;
          }

          let slotY = y + 2.2;
          for (const slot of slots) {
            const { item, deptLines, boxH } = slot;
            const pal = getPdfDeptPalette(item.department);
            const bx = colX + 1.5;
            const bw = dayColW - 3;

            // Colored department shift box
            doc.setFillColor(pal.fill[0], pal.fill[1], pal.fill[2]);
            doc.setDrawColor(pal.border[0], pal.border[1], pal.border[2]);
            doc.setLineWidth(0.38);
            doc.roundedRect(bx, slotY, bw, boxH, 1.5, 1.5, 'FD');

            // Single-line bold hours (e.g. "06:00-16:00" or "17:00-02:00 +1")
            const nextDayTag = item.endTimeApprox <= item.startTime ? ' +1' : '';
            const timeStr = `${item.startTime}-${item.endTimeApprox}${nextDayTag}`;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.8);
            doc.setTextColor(20, 22, 25);
            doc.text(timeStr, bx + 2, slotY + 4.3);

            // Department label
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.9);
            doc.setTextColor(72, 78, 88);
            doc.text(deptLines, bx + 2, slotY + 7.8);

            // Optional special task tag
            if (item.specialTask && item.specialTask.trim()) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.2);
              doc.setTextColor(184, 85, 58);
              const taskY = slotY + 7.8 + deptLines.length * 3.1;
              const taskLine = doc.splitTextToSize(`[${pdfText(item.specialTask)}]`, bw - 4)[0] || '';
              doc.text(taskLine, bx + 2, taskY);
            }

            slotY += boxH + 1.8;
          }
        });

        y += rowH;
      });
    }

    // Crisp outer dark-green frame around the entire KW calendar card (matching .mm-pkw-card)
    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.65);
    doc.rect(margin, currentFrameTop, contentWidth, y - currentFrameTop, 'S');
    // Thick green top bar on the card
    doc.setFillColor(22, 101, 52);
    doc.rect(margin, currentFrameTop, contentWidth, 1.2, 'F');

    y += 6;
  }

  // Compact Details & Dress Code / Contact Reference below the Calendar Grid
  if (sorted.length > 0) {
    y = ensureSpace(doc, y, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(22, 101, 52);
    doc.text(
      pdfText(
        lang === 'de'
          ? 'DETAILS, ARBEITSKLEIDUNG & ANSPRECHPARTNER'
          : 'SHIFT DETAILS, DRESS CODE & CONTACTS'
      ),
      margin,
      y + 2.5
    );

    autoTable(doc, {
      startY: y + 4.5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [32, 35, 40], overflow: 'linebreak' },
      headStyles: { fillColor: [22, 101, 52], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 249] },
      head: [
        [
          lang === 'de' ? 'KW / Datum' : 'KW / Date',
          lang === 'de' ? 'Zeit' : 'Time',
          lang === 'de' ? 'Kunde & Adresse' : 'Client & Address',
          lang === 'de' ? 'Bereich' : 'Department',
          lang === 'de' ? 'Arbeitskleidung' : 'Dress Code',
          lang === 'de' ? 'Kontakt & Hinweis' : 'Contact & Notes',
        ],
      ],
      body: sorted.map((e) => {
        const kw = getIsoWeekFromIso(e.date).label;
        const nextDay = e.endTimeApprox <= e.startTime ? ` (+1)` : '';
        const deptCell = e.specialTask
          ? `${pdfText(localizeDepartment(e.department, lang))} [${pdfText(e.specialTask)}]`
          : pdfText(localizeDepartment(e.department, lang));
        const contactParts = [e.contactPerson, e.notes].map(pdfText).filter(Boolean);
        return [
          `${kw} · ${pdfText(formatShortDate(e.date, lang))}`,
          `${e.startTime}-${e.endTimeApprox}${nextDay}`,
          `${pdfText(e.client)}\n${pdfText(e.location)}`,
          deptCell,
          pdfText(e.dressCode) || '-',
          contactParts.join('\n') || '-',
        ];
      }),
    });
    y = getLastTableY(doc, y + 24);
  }

  const specialTasks: SpecialTaskPdfItem[] = sorted
    .filter((e) => Boolean(e.specialTask && e.specialTask.trim()))
    .map((e) => ({
      task: e.specialTask!.trim(),
      workers: [workerName],
      detail: `${formatShortDate(e.date, lang)} (${e.startTime}-${e.endTimeApprox} Uhr) · ${e.client}`,
    }));

  appendSpecialTasksAndWarningToDoc(doc, y, {
    specialTasks,
    warningNote,
    adminNotices,
    lang,
  });

  drawFooterOnAllPages(doc, settings, lang);
  return downloadPdfDoc(
    doc,
    `MM_Connect_Dienstplan_${safeFilename(workerName)}_${new Date().toISOString().slice(0, 10)}.pdf`
  );
}

export interface CateringDayRosterPdfRow {
  staffName: string;
  username: string;
  department: string;
  specialTask?: string;
  startTime: string;
  endTimeApprox: string;
  available: boolean;
}

export function openCateringDayPdf({
  date,
  company,
  client,
  location,
  contactPerson,
  contactPhone,
  dressCode,
  notes,
  rows,
  specialTasks,
  warningNote,
  settings,
  lang,
}: {
  date: string;
  company: keyof typeof MM_COMPANIES;
  client: string;
  location: string;
  contactPerson: string;
  contactPhone: string;
  dressCode: string;
  notes: string;
  rows: CateringDayRosterPdfRow[];
  specialTasks?: SpecialTaskPdfItem[];
  warningNote?: string;
  settings: CompanySettings;
  lang: AppLanguage;
}): Uint8Array {
  const { doc, cursorY } = createBrandedDoc({
    title: `${client || MM_COMPANIES[company].name} · ${formatShortDate(date, lang)}`,
    subtitle: `${MM_COMPANIES[company].name} · ${location}`,
    lang,
  });

  let y = drawKpiRow(doc, cursorY, [
    { label: lang === 'de' ? 'Mitarbeiter' : 'Workers', value: String(rows.length) },
    {
      label: contactPhone || (lang === 'de' ? 'Ansprechpartner' : 'Contact'),
      value: contactPerson || '—',
    },
    { label: lang === 'de' ? 'Arbeitskleidung' : 'Dress Code', value: dressCode || '—' },
  ]);

  if (notes.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(32, 35, 40);
    const noteLines = doc.splitTextToSize(
      pdfText(`${lang === 'de' ? 'Hinweis:' : 'Note:'} ${notes}`),
      doc.internal.pageSize.getWidth() - 28
    );
    doc.text(noteLines, 14, y + 2);
    y += noteLines.length * 4.2 + 4;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [32, 35, 40] },
    headStyles: { fillColor: [32, 35, 40], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 248] },
    head: [
      [
        lang === 'de' ? 'Mitarbeiter' : 'Worker',
        lang === 'de' ? 'Abteilung / Aufgabe' : 'Department / Task',
        lang === 'de' ? 'Ab' : 'From',
        lang === 'de' ? 'Bis ca.' : 'Until',
        lang === 'de' ? 'Verfügbarkeit' : 'Availability',
      ],
    ],
    body:
      rows.length > 0
        ? rows.map((r) => {
            const nextDay = r.endTimeApprox <= r.startTime ? ` (${lang === 'de' ? '+1 Tag' : '+1 day'})` : '';
            return [
              `${pdfText(r.staffName)} (@${pdfText(r.username)})`,
              r.specialTask ? `${pdfText(r.department)} · [${pdfText(r.specialTask)}]` : pdfText(r.department),
              `${r.startTime} Uhr`,
              `${r.endTimeApprox} Uhr${nextDay}`,
              r.available
                ? lang === 'de'
                  ? 'Verfügbar OK'
                  : 'Available OK'
                : lang === 'de'
                  ? 'Manuell'
                  : 'Manual',
            ];
          })
        : [[lang === 'de' ? 'Keine Mitarbeiter eingeteilt' : 'No workers assigned', '', '', '', '']],
  });

  const combinedTasks: SpecialTaskPdfItem[] = [...(specialTasks || [])];
  for (const r of rows) {
    if (r.specialTask && r.specialTask.trim()) {
      const existing = combinedTasks.find(
        (t) => t.task.toLowerCase() === r.specialTask!.trim().toLowerCase()
      );
      if (existing) {
        if (!existing.workers.includes(r.staffName)) existing.workers.push(r.staffName);
      } else {
        combinedTasks.push({
          task: r.specialTask.trim(),
          workers: [r.staffName],
          detail: `${r.startTime}-${r.endTimeApprox} Uhr · ${r.department}`,
        });
      }
    }
  }

  const afterTableY = getLastTableY(doc, y + 30);
  appendSpecialTasksAndWarningToDoc(doc, afterTableY, {
    specialTasks: combinedTasks,
    warningNote,
    lang,
  });

  drawFooterOnAllPages(doc, settings, lang);
  return downloadPdfDoc(doc, `MM_Connect_Catering_Tag_${safeFilename(date)}.pdf`);
}

export function openPersonalShiftsPdf({
  worker,
  shifts,
  adminNotices,
  settings,
  lang,
  periodLabel,
}: {
  worker: StaffUser;
  shifts: ShiftItem[];
  adminNotices?: MandatoryNotice[];
  settings: CompanySettings;
  lang: AppLanguage;
  periodLabel: string;
}): Uint8Array {
  const warnings: string[] = [];
  const entries: WorkerDaySchedulePdfRow[] = shifts.map((s) => {
    const parsed = extractShiftTaskAndWarning(s);
    if (parsed.warningNote) {
      warnings.push(`${formatShortDate(s.date, lang)} (${s.client}): ${parsed.warningNote}`);
    }
    return {
      date: s.date,
      company: s.company ?? 'catering',
      department: s.department,
      specialTask: parsed.specialTask || undefined,
      startTime: s.startTime,
      endTimeApprox: s.endTimeApprox,
      client: s.client,
      location: s.location,
      contactPerson: [s.contactPerson, s.contactPhone].filter(Boolean).join(' · '),
      dressCode: s.dressCode,
      notes: parsed.cleanNotes,
    };
  });

  return openWorkerSchedulePdf({
    worker,
    entries,
    warningNote: warnings.join('\n'),
    adminNotices,
    settings,
    lang,
    weekLabel: periodLabel,
  });
}

/**
 * Admin KW Dienstplan PDF (Landscape A4):
 * Mirrors the exact green Aktuelle Einteilung KW Matrix with:
 * - Venue rows & M&M company left stripes
 * - Distinct color-coded boxes per department & time slot (clean space between boxes)
 * - Every assigned Mitarbeiter stacked vertically on their own color-coded row
 * - Automatic row growth & multi-page continuation + compact roster details below
 */
export function openAdminKwSchedulePdf({
  shifts,
  staff,
  settings,
  lang,
  kwYear,
  kwNum,
  titleLabel,
}: {
  shifts: ShiftItem[];
  staff: StaffUser[];
  settings: CompanySettings;
  lang: AppLanguage;
  kwYear?: number;
  kwNum?: number;
  titleLabel?: string;
}): Uint8Array {
  const sorted = [...shifts].sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));

  // Stable 16-color slot map per worker matching AktuelleEinteilungTable
  const workerColorMap = new Map<string, number>();
  [...staff]
    .sort((a, b) => fullName(a).localeCompare(fullName(b), 'de'))
    .forEach((u, idx) => {
      workerColorMap.set(u.id, idx % WORKER_COLOR_COUNT);
    });

  const getWorkerSlot = (u: StaffUser): number =>
    workerColorMap.get(u.id) ?? hashWorkerColorSlot(`${u.firstName}|${u.lastName}|${u.id}`);

  const compactName = (u: StaffUser): string => {
    const lastInit = u.lastName?.trim() ? ` ${u.lastName.trim()[0]}.` : '';
    return pdfText(`${u.firstName}${lastInit}`);
  };

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 269
  const venueColW = 59; // 59 + 7*30 = 269 exact
  const dayColW = (contentWidth - venueColW) / 7; // 30mm each
  const headerH = 9.2;
  const wdLabels =
    lang === 'de' ? ['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'] : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

  const totalAssigned = sorted.reduce((sum, s) => sum + s.assignedStaffIds.length, 0);

  // Determine KW groups to render
  const kwGroupMap = new Map<string, { year: number; kw: number; sortKey: string; items: ShiftItem[] }>();
  if (kwYear !== undefined && kwNum !== undefined) {
    const key = `${kwYear}-${kwNum}`;
    kwGroupMap.set(key, {
      year: kwYear,
      kw: kwNum,
      sortKey: `${kwYear}-${String(kwNum).padStart(2, '0')}`,
      items: sorted,
    });
  } else {
    for (const s of sorted) {
      const info = getIsoWeekFromIso(s.date);
      const key = `${info.year}-${info.kw}`;
      const existing = kwGroupMap.get(key);
      if (existing) existing.items.push(s);
      else {
        kwGroupMap.set(key, {
          year: info.year,
          kw: info.kw,
          sortKey: `${info.year}-${String(info.kw).padStart(2, '0')}`,
          items: [s],
        });
      }
    }
    if (kwGroupMap.size === 0) {
      const cur = getIsoWeek(new Date());
      kwGroupMap.set(`${cur.year}-${cur.kw}`, {
        year: cur.year,
        kw: cur.kw,
        sortKey: `${cur.year}-${String(cur.kw).padStart(2, '0')}`,
        items: [],
      });
    }
  }

  const kwGroups = Array.from(kwGroupMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const firstKw = buildKwWeek(kwGroups[0].year, kwGroups[0].kw);
  const resolvedTitle =
    titleLabel ||
    (kwGroups.length === 1
      ? `${firstKw.label} (${formatPdfDayMonth(firstKw.startIso)}-${formatPdfDayMonth(firstKw.endIso)})`
      : `${firstKw.label} - ${buildKwWeek(kwGroups[kwGroups.length - 1].year, kwGroups[kwGroups.length - 1].kw).label}`);

  const drawAdminHeader = (isContinuation = false): number => {
    const segW = pageWidth / 4;
    doc.setFillColor(47, 93, 107);
    doc.rect(0, 0, segW, 3.2, 'F');
    doc.setFillColor(184, 85, 58);
    doc.rect(segW, 0, segW, 3.2, 'F');
    doc.setFillColor(252, 106, 34);
    doc.rect(segW * 2, 0, segW, 3.2, 'F');
    doc.setFillColor(40, 123, 112);
    doc.rect(segW * 3, 0, segW, 3.2, 'F');

    if (isContinuation) return 11;

    const badgeText = lang === 'de' ? 'ADMIN DIENSTPLAN' : 'ADMIN SCHEDULE';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const badgeW = doc.getTextWidth(badgeText) + 6;
    doc.setFillColor(22, 101, 52);
    doc.roundedRect(margin, 7.2, badgeW, 5.4, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(badgeText, margin + 3, 11);

    const heading = pdfText(lang === 'de' ? 'Aktuelle Einteilung' : 'Current Schedule');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(20, 22, 25);
    doc.text(heading, margin + badgeW + 3.5, 11.4);

    // Shifts & Assigned count pill
    const countPill = pdfText(
      `${sorted.length} ${lang === 'de' ? 'Dienste' : 'Shifts'} · ${totalAssigned} ${lang === 'de' ? 'Eingeteilt' : 'Assigned'}`
    );
    const headW = doc.getTextWidth(heading);
    const pillX = margin + badgeW + 3.5 + headW + 3.5;
    doc.setFontSize(7.5);
    const pillW = doc.getTextWidth(countPill) + 6;
    doc.setFillColor(232, 245, 237);
    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.3);
    doc.roundedRect(pillX, 7.4, pillW, 5, 2.2, 2.2, 'FD');
    doc.setTextColor(22, 101, 52);
    doc.text(countPill, pillX + 3, 10.9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(92, 98, 109);
    doc.text(pdfText(`${settings.companyName} · M&M Unternehmensgruppe`), margin, 16.8);

    const dateStr = new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(22, 101, 52);
    doc.text(pdfText(resolvedTitle), pageWidth - margin, 11.2, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(102, 108, 117);
    doc.text(pdfText(`${lang === 'de' ? 'Stand' : 'Generated'}: ${dateStr}`), pageWidth - margin, 16.5, {
      align: 'right',
    });

    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.6);
    doc.line(margin, 19.6, margin + contentWidth, 19.6);
    return 23.5;
  };

  let y = drawAdminHeader(false);

  const drawAdminKwHeaderRow = (
    topY: number,
    kwInfo: ReturnType<typeof buildKwWeek>,
    kwItems: ShiftItem[]
  ): number => {
    doc.setFillColor(22, 101, 52);
    doc.rect(margin, topY, contentWidth, headerH, 'F');

    doc.setFillColor(52, 128, 82);
    doc.roundedRect(margin + 2.5, topY + 2, 13.2, 5.2, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    doc.text(kwInfo.label, margin + 9.1, topY + 5.6, { align: 'center' });

    doc.setFontSize(8.2);
    doc.text(pdfText(lang === 'de' ? 'Kunde / Ort' : 'Client / Place'), margin + 17.5, topY + 5.8);

    kwInfo.dates.forEach((iso, idx) => {
      const colX = margin + venueColW + idx * dayColW;
      doc.setDrawColor(56, 130, 84);
      doc.setLineWidth(0.25);
      doc.line(colX, topY, colX, topY + headerH);

      const dayCount = kwItems.filter((it) => it.date === iso).length;
      const dayLabel = `${wdLabels[idx]} ${formatPdfDayMonth(iso)}`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.7);
      doc.setTextColor(255, 255, 255);

      if (dayCount > 0) {
        const textW = doc.getTextWidth(dayLabel);
        const totalW = textW + 5.2;
        const startX = colX + (dayColW - totalW) / 2;
        doc.text(dayLabel, startX, topY + 5.8);

        const cx = startX + textW + 3;
        const cy = topY + 4.7;
        doc.setFillColor(56, 136, 88);
        doc.circle(cx, cy, 2.05, 'F');
        doc.setFontSize(6.5);
        doc.text(String(dayCount), cx, cy + 0.9, { align: 'center' });
      } else {
        doc.text(dayLabel, colX + dayColW / 2, topY + 5.8, { align: 'center' });
      }
    });

    return topY + headerH;
  };

  for (const group of kwGroups) {
    const kwInfo = buildKwWeek(group.year, group.kw);

    // Group shifts by venue (client + location), sorted A-Z
    const venueMap = new Map<
      string,
      {
        client: string;
        location: string;
        company: MmCompanyId;
        byDate: Record<string, ShiftItem[]>;
      }
    >();

    for (const s of group.items) {
      const vKey = `${s.client.trim().toLowerCase()}|${s.location.trim().toLowerCase()}`;
      let row = venueMap.get(vKey);
      if (!row) {
        row = {
          client: s.client,
          location: s.location,
          company: s.company ?? 'catering',
          byDate: {},
        };
        venueMap.set(vKey, row);
      }
      if (!row.byDate[s.date]) row.byDate[s.date] = [];
      row.byDate[s.date].push(s);
    }

    for (const row of venueMap.values()) {
      for (const list of Object.values(row.byDate)) {
        list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      }
    }

    const venueRows = Array.from(venueMap.values()).sort((a, b) => a.client.localeCompare(b.client, 'de'));

    if (y + 38 > doc.internal.pageSize.getHeight() - 16) {
      doc.addPage();
      y = drawAdminHeader(true);
    }

    const blockStartY = y;
    doc.setFillColor(242, 248, 244);
    doc.rect(margin, y, contentWidth, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(20, 83, 45);
    doc.text(
      pdfText(`${kwInfo.label} (${formatPdfDayMonth(kwInfo.startIso)}-${formatPdfDayMonth(kwInfo.endIso)})`),
      margin + 3,
      y + 4.6
    );
    const groupAssigned = group.items.reduce((sum, s) => sum + s.assignedStaffIds.length, 0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(70, 96, 80);
    doc.text(
      pdfText(
        `${group.items.length} ${lang === 'de' ? 'Dienste' : 'Shifts'} · ${groupAssigned} ${lang === 'de' ? 'Eingeteilt' : 'Assigned'}`
      ),
      margin + contentWidth - 3,
      y + 4.6,
      { align: 'right' }
    );
    y += 6.8;

    y = drawAdminKwHeaderRow(y, kwInfo, group.items);
    let currentFrameTop = blockStartY;

    if (venueRows.length === 0) {
      const emptyH = 16;
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, y, contentWidth, emptyH, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(110, 116, 125);
      doc.text(
        pdfText(lang === 'de' ? `Keine Dienste in ${kwInfo.label}.` : `No shifts in ${kwInfo.label}.`),
        margin + contentWidth / 2,
        y + 9.5,
        { align: 'center' }
      );
      y += emptyH;
    } else {
      venueRows.forEach((row, rowIdx) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        const clientLines = doc.splitTextToSize(pdfText(row.client), venueColW - 8).slice(0, 2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.6);
        const locLines = doc.splitTextToSize(pdfText(row.location), venueColW - 8).slice(0, 2);

        const venueContentH = 4 + clientLines.length * 3.6 + 5.2 + locLines.length * 3 + 3;

        // Measure tallest day cell in this venue row (workers stacked vertically, separate boxes with gap!)
        let maxDayH = 0;
        const measuredByDate: Record<
          string,
          Array<{
            shift: ShiftItem;
            themeId: keyof typeof SHIFT_BOX_THEMES;
            deptLines: string[];
            workers: StaffUser[];
            boxH: number;
          }>
        > = {};

        for (const iso of kwInfo.dates) {
          const dayItems = row.byDate[iso] ?? [];
          const themes = assignDistinctThemesForCell(dayItems);
          let cellH = 3.2;
          const slotList: Array<{
            shift: ShiftItem;
            themeId: keyof typeof SHIFT_BOX_THEMES;
            deptLines: string[];
            workers: StaffUser[];
            boxH: number;
          }> = [];

          dayItems.forEach((s, sIdx) => {
            const workers = s.assignedStaffIds
              .map((id) => staff.find((u) => u.id === id))
              .filter((u): u is StaffUser => Boolean(u));
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.6);
            const deptLabel = pdfText(localizeDepartment(s.department, lang));
            const deptLines = doc.splitTextToSize(deptLabel, dayColW - 6.6).slice(0, 2);
            const workerRows = Math.max(1, workers.length);
            const boxH = 5.4 + deptLines.length * 2.9 + workerRows * 4.3 + 1.8;
            slotList.push({
              shift: s,
              themeId: themes[sIdx],
              deptLines,
              workers,
              boxH,
            });
            cellH += boxH + 2.2;
          });

          measuredByDate[iso] = slotList;
          if (dayItems.length > 0 && cellH + 1.2 > maxDayH) {
            maxDayH = cellH + 1.2;
          }
        }

        const rowH = Math.max(22, venueContentH, maxDayH);

        if (y + rowH > doc.internal.pageSize.getHeight() - 16) {
          doc.setDrawColor(22, 101, 52);
          doc.setLineWidth(0.6);
          doc.rect(margin, currentFrameTop, contentWidth, y - currentFrameTop, 'S');
          doc.setFillColor(22, 101, 52);
          doc.rect(margin, currentFrameTop, contentWidth, 1.1, 'F');

          doc.addPage();
          y = drawAdminHeader(true);
          currentFrameTop = y;
          y = drawAdminKwHeaderRow(y, kwInfo, group.items);
        }

        doc.setFillColor(rowIdx % 2 === 1 ? 250 : 255, rowIdx % 2 === 1 ? 251 : 255, rowIdx % 2 === 1 ? 250 : 255);
        doc.rect(margin, y, contentWidth, rowH, 'F');

        const compRgb = getPdfCompanyRgb(row.company);
        doc.setFillColor(compRgb[0], compRgb[1], compRgb[2]);
        doc.rect(margin, y, 2.1, rowH, 'F');

        let vy = y + 5.1;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(20, 22, 25);
        doc.text(clientLines, margin + 4.2, vy);
        vy += clientLines.length * 3.6 + 0.6;

        const compLabel =
          row.company === 'management' ? 'MANAGEMENT' : row.company === 'foodworks' ? 'FOODWORKS' : 'CATERING';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.7);
        const tagW = doc.getTextWidth(compLabel) + 3.4;
        doc.setFillColor(compRgb[0], compRgb[1], compRgb[2]);
        doc.roundedRect(margin + 4.2, vy - 2.3, tagW, 3.6, 0.8, 0.8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.text(compLabel, margin + 5.9, vy + 0.3);
        vy += 4.2;

        if (locLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.6);
          doc.setTextColor(96, 102, 112);
          doc.text(locLines, margin + 4.2, vy);
        }

        doc.setDrawColor(220, 226, 222);
        doc.setLineWidth(0.25);
        doc.line(margin, y + rowH, margin + contentWidth, y + rowH);
        doc.line(margin + venueColW, y, margin + venueColW, y + rowH);

        kwInfo.dates.forEach((iso, dayIdx) => {
          const colX = margin + venueColW + dayIdx * dayColW;
          if (dayIdx > 0) {
            doc.setDrawColor(228, 232, 229);
            doc.setLineWidth(0.2);
            doc.line(colX, y, colX, y + rowH);
          }

          const slots = measuredByDate[iso] ?? [];
          if (slots.length === 0) {
            doc.setDrawColor(200, 206, 202);
            doc.setLineWidth(0.3);
            const midX = colX + dayColW / 2;
            const midY = y + rowH / 2;
            doc.line(midX - 1.8, midY, midX + 1.8, midY);
            return;
          }

          let slotY = y + 2.2;
          for (const slot of slots) {
            const { shift, themeId, deptLines, workers, boxH } = slot;
            const theme = SHIFT_BOX_THEMES[themeId];
            const bx = colX + 1.4;
            const bw = dayColW - 2.8;

            // Colored box with crisp border + left accent bar
            doc.setFillColor(theme.pdfFill[0], theme.pdfFill[1], theme.pdfFill[2]);
            doc.setDrawColor(theme.pdfBorder[0], theme.pdfBorder[1], theme.pdfBorder[2]);
            doc.setLineWidth(0.38);
            doc.roundedRect(bx, slotY, bw, boxH, 1.4, 1.4, 'FD');

            doc.setFillColor(theme.pdfBorder[0], theme.pdfBorder[1], theme.pdfBorder[2]);
            doc.rect(bx, slotY + 0.8, 1.1, boxH - 1.6, 'F');

            // Time on 1 line
            const nextDayTag = shift.endTimeApprox <= shift.startTime ? ' +1' : '';
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.4);
            doc.setTextColor(20, 22, 25);
            doc.text(`${shift.startTime}-${shift.endTimeApprox}${nextDayTag}`, bx + 2.3, slotY + 4);

            // Department label
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6.5);
            doc.setTextColor(theme.pdfAccentText[0], theme.pdfAccentText[1], theme.pdfAccentText[2]);
            doc.text(deptLines, bx + 2.3, slotY + 7.2);

            // Vertically stacked Mitarbeiter pills (1 worker per row!)
            let wy = slotY + 7.2 + deptLines.length * 2.9 - 1.3;
            if (workers.length === 0) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.3);
              doc.setTextColor(180, 83, 9);
              doc.text(lang === 'de' ? 'Offen' : 'Open', bx + 2.3, wy + 2.8);
            } else {
              for (const w of workers) {
                const c = WORKER_BADGE_PDF_COLORS[getWorkerSlot(w)];
                const px = bx + 2;
                const pw = bw - 3.2;
                const ph = 3.6;
                doc.setFillColor(c.fill[0], c.fill[1], c.fill[2]);
                doc.setDrawColor(c.border[0], c.border[1], c.border[2]);
                doc.setLineWidth(0.22);
                doc.roundedRect(px, wy, pw, ph, 0.9, 0.9, 'FD');

                doc.setFont('helvetica', 'bold');
                doc.setFontSize(6.3);
                doc.setTextColor(c.text[0], c.text[1], c.text[2]);
                const nameFit = doc.splitTextToSize(compactName(w), pw - 2)[0] || '';
                doc.text(nameFit, px + 1.3, wy + 2.55);
                wy += 4.3;
              }
            }

            slotY += boxH + 2.2;
          }
        });

        y += rowH;
      });
    }

    doc.setDrawColor(22, 101, 52);
    doc.setLineWidth(0.65);
    doc.rect(margin, currentFrameTop, contentWidth, y - currentFrameTop, 'S');
    doc.setFillColor(22, 101, 52);
    doc.rect(margin, currentFrameTop, contentWidth, 1.2, 'F');

    y += 6;
  }

  // Compact Roster Summary below the KW Calendar Matrix
  if (sorted.length > 0) {
    y = ensureSpace(doc, y, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(22, 101, 52);
    doc.text(
      pdfText(lang === 'de' ? 'EINSATZ- & TEAM-ÜBERSICHT' : 'SHIFT & STAFF SUMMARY'),
      margin,
      y + 2.5
    );

    autoTable(doc, {
      startY: y + 4.5,
      margin: { left: margin, right: margin },
      styles: { fontSize: 7.6, cellPadding: 2.1, textColor: [32, 35, 40], overflow: 'linebreak' },
      headStyles: { fillColor: [22, 101, 52], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 249] },
      head: [
        [
          lang === 'de' ? 'KW / Datum' : 'KW / Date',
          lang === 'de' ? 'Zeit' : 'Time',
          lang === 'de' ? 'Kunde & Ort' : 'Client & Location',
          lang === 'de' ? 'Abteilung' : 'Department',
          lang === 'de' ? 'Eingeteilte Mitarbeiter' : 'Assigned Staff',
          lang === 'de' ? 'Kleidung / Hinweis' : 'Dress / Notes',
        ],
      ],
      body: sorted.map((s) => {
        const kw = getIsoWeekFromIso(s.date).label;
        const nextDay = s.endTimeApprox <= s.startTime ? ' (+1)' : '';
        const names = s.assignedStaffIds
          .map((id) => staff.find((u) => u.id === id))
          .filter((u): u is StaffUser => Boolean(u))
          .map((u) => pdfText(fullName(u)));
        const extras = [s.dressCode, s.contactPerson, s.notes].map(pdfText).filter(Boolean);
        return [
          `${kw} · ${pdfText(formatShortDate(s.date, lang))}`,
          `${s.startTime}-${s.endTimeApprox}${nextDay}`,
          `${pdfText(s.client)}\n${pdfText(s.location)}`,
          pdfText(localizeDepartment(s.department, lang)),
          names.length > 0 ? names.join('\n') : lang === 'de' ? 'Offen' : 'Open',
          extras.join('\n') || '-',
        ];
      }),
    });
  }

  drawFooterOnAllPages(doc, settings, lang);
  return downloadPdfDoc(
    doc,
    `MM_Connect_Admin_Dienstplan_${safeFilename(resolvedTitle) || new Date().toISOString().slice(0, 10)}.pdf`
  );
}
