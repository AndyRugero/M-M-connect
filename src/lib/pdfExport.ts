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
  type ShiftItem,
  type StaffUser,
} from '../types/mmTypes';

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
      u.role === 'admin' ? 'Admin' : 'Mitarbeiter',
      pdfText(u.departments.join(', ')),
      u.isActive ? (lang === 'de' ? 'Aktiv' : 'Active') : lang === 'de' ? 'Inaktiv' : 'Inactive',
    ]),
  });

  drawFooterOnAllPages(doc, settings, lang);
  return downloadPdfDoc(doc, `MM_Connect_Teamliste_${new Date().toISOString().slice(0, 10)}.pdf`);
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
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const workerName = fullName(worker);

  const { doc, cursorY } = createBrandedDoc({
    title: `${lang === 'de' ? 'Dienstplan' : 'Shift Schedule'} · ${workerName}`,
    subtitle: `@${worker.username} · ${worker.departments.join(', ')} · ${weekLabel}`,
    lang,
  });

  const y = drawKpiRow(doc, cursorY, [
    { label: lang === 'de' ? 'Geplante Dienste' : 'Scheduled Shifts', value: String(sorted.length) },
    { label: lang === 'de' ? 'Mitarbeiter' : 'Employee', value: workerName },
    { label: lang === 'de' ? 'Zeitraum' : 'Period', value: weekLabel },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8.1, cellPadding: 2.4, textColor: [32, 35, 40], overflow: 'linebreak' },
    headStyles: { fillColor: [32, 35, 40], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 248] },
    head: [
      [
        lang === 'de' ? 'Datum' : 'Date',
        lang === 'de' ? 'Firma' : 'Company',
        lang === 'de' ? 'Bereich / Aufgabe' : 'Dept. / Task',
        lang === 'de' ? 'Zeit (24h)' : 'Time (24h)',
        lang === 'de' ? 'Kunde & Standort' : 'Client & Location',
        lang === 'de' ? 'Kleidung / Kontakt' : 'Dress / Contact',
      ],
    ],
    body:
      sorted.length > 0
        ? sorted.map((e) => {
            const nextDay = e.endTimeApprox <= e.startTime ? ` (${lang === 'de' ? '+1 Tag' : '+1 day'})` : '';
            const deptCell = e.specialTask
              ? `${pdfText(e.department)}\n[${pdfText(e.specialTask)}]`
              : pdfText(e.department);
            const locCell = `${pdfText(e.client)}\n${pdfText(e.location)}`;
            const extraParts = [e.dressCode, e.contactPerson, e.notes].map(pdfText).filter(Boolean);
            return [
              pdfText(formatShortDate(e.date, lang)),
              pdfText(MM_COMPANIES[e.company].shortName),
              deptCell,
              `${e.startTime}-${e.endTimeApprox} Uhr${nextDay}`,
              locCell,
              extraParts.join('\n') || '—',
            ];
          })
        : [[lang === 'de' ? 'Keine Dienste geplant' : 'No shifts scheduled', '', '', '', '', '']],
  });

  const specialTasks: SpecialTaskPdfItem[] = sorted
    .filter((e) => Boolean(e.specialTask && e.specialTask.trim()))
    .map((e) => ({
      task: e.specialTask!.trim(),
      workers: [workerName],
      detail: `${formatShortDate(e.date, lang)} (${e.startTime}-${e.endTimeApprox} Uhr) · ${e.client}`,
    }));

  const afterTableY = getLastTableY(doc, y + 30);
  appendSpecialTasksAndWarningToDoc(doc, afterTableY, {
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
