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

export function extractShiftTaskAndWarning(shift: Pick<ShiftItem, 'specialTask' | 'warningNote' | 'notes'>): {
  specialTask: string;
  warningNote: string;
  cleanNotes: string;
} {
  let specialTask = (shift.specialTask || '').trim();
  let warningNote = (shift.warningNote || '').trim();
  const rawNotes = (shift.notes || '').trim();

  if (rawNotes) {
    const parts = rawNotes.split(' · ').map((p) => p.trim()).filter(Boolean);
    const remaining: string[] = [];
    for (const part of parts) {
      if (!specialTask && /^Aufgabe:\s*/i.test(part)) {
        specialTask = part.replace(/^Aufgabe:\s*/i, '').trim();
      } else if (!warningNote && part.startsWith('⚠️')) {
        warningNote = part.replace(/^⚠️\s*/, '').trim();
      } else {
        remaining.push(part);
      }
    }
    return { specialTask, warningNote, cleanNotes: remaining.join(' · ') };
  }

  return { specialTask, warningNote, cleanNotes: '' };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openPrintHtml(title: string, bodyHtml: string): void {
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: 'Montserrat', system-ui, -apple-system, sans-serif; color: #202328; margin: 0; font-size: 11px; line-height: 1.45; }
  .bar { display: flex; height: 5px; width: 100%; margin-bottom: 14px; }
  .bar span { flex: 1; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #202328; padding-bottom: 10px; margin-bottom: 16px; }
  h1 { margin: 0 0 4px; font-size: 18px; font-weight: 800; }
  .sub { color: #5c626d; font-size: 10px; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
  .kpi { background: #f4f4f2; border: 1px solid #e2e2dc; border-radius: 8px; padding: 10px 12px; }
  .kpi .v { font-size: 16px; font-weight: 800; }
  .kpi .l { font-size: 9px; text-transform: uppercase; color: #5c626d; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  th { text-align: left; padding: 7px 8px; background: #202328; color: #ffffff; font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; }
  td { padding: 7px 8px; border-bottom: 1px solid #e2e2dc; vertical-align: top; }
  tr:nth-child(even) td { background: #fafaf8; }
  .pill { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 8.5px; font-weight: 700; }
  .foot { margin-top: 20px; padding-top: 10px; border-top: 1px solid #e2e2dc; display: flex; justify-content: space-between; font-size: 9px; color: #5c626d; }
</style>
</head>
<body>
  <div class="bar">
    <span style="background:#2F5D6B;"></span>
    <span style="background:#B8553A;"></span>
    <span style="background:#FC6A22;"></span>
    <span style="background:#287B70;"></span>
  </div>
  ${bodyHtml}
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
  win.document.close();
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
  const rows = hours
    .map((h) => {
      const mins = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
      const companyName = h.companyName || (h.company ? MM_COMPANIES[h.company].name : '—');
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
      return `<tr>
        <td><strong>${escapeHtml(h.staffName)}</strong></td>
        <td>${escapeHtml(companyName)}</td>
        <td>${escapeHtml(formatShortDate(h.date, lang))}</td>
        <td>${escapeHtml(h.startTime)}–${escapeHtml(h.endTime)} (${h.breakMinutes}m)</td>
        <td><strong>${escapeHtml(formatWorkedHours(mins))}</strong> (${minutesToDecimalHours(mins)} h)</td>
        <td>${escapeHtml(h.department)}</td>
        <td>${escapeHtml(h.location)}</td>
        <td>${escapeHtml(statusText)}</td>
      </tr>`;
    })
    .join('');

  const title = `${settings.companyName} — ${lang === 'de' ? 'Stundenbericht' : 'Hours Report'} (${periodLabel})`;
  const body = `
    <div class="head">
      <div>
        <h1>${escapeHtml(settings.companyName)} · ${lang === 'de' ? 'Stundenbericht' : 'Hours Report'}</h1>
        <div class="sub">${escapeHtml(periodLabel)} · ${lang === 'de' ? 'Abrechnung' : 'Payroll'}: ${escapeHtml(settings.hoursReportEmail)}</div>
      </div>
      <div class="sub">${new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB')}</div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="v">${escapeHtml(formatWorkedHours(totalMinutes))}</div><div class="l">${lang === 'de' ? 'Netto Gesamt' : 'Total Net Time'}</div></div>
      <div class="kpi"><div class="v">${minutesToDecimalHours(totalMinutes)} h</div><div class="l">${lang === 'de' ? 'Dezimalstunden' : 'Decimal Hours'}</div></div>
      <div class="kpi"><div class="v">${hours.length}</div><div class="l">${lang === 'de' ? 'Einträge' : 'Entries'}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>${lang === 'de' ? 'Mitarbeiter' : 'Employee'}</th>
          <th>${lang === 'de' ? 'Firma' : 'Company'}</th>
          <th>${lang === 'de' ? 'Datum' : 'Date'}</th>
          <th>${lang === 'de' ? 'Zeit (Pause)' : 'Time (Break)'}</th>
          <th>${lang === 'de' ? 'Netto' : 'Net'}</th>
          <th>${lang === 'de' ? 'Bereich' : 'Department'}</th>
          <th>${lang === 'de' ? 'Standort' : 'Location'}</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rows || `<tr><td colspan="8">${lang === 'de' ? 'Keine Einträge' : 'No entries'}</td></tr>`}</tbody>
    </table>
    <div class="foot">
      <span>${escapeHtml(settings.companyName)} · M&amp;M Unternehmensgruppe</span>
      <span>${escapeHtml(settings.hoursReportEmail)}</span>
    </div>
  `;
  openPrintHtml(title, body);
}

export function openStaffRosterPdf({
  staff,
  settings,
  lang,
}: {
  staff: StaffUser[];
  settings: CompanySettings;
  lang: AppLanguage;
}): void {
  const rows = staff
    .map(
      (u) => `<tr>
        <td><strong>${escapeHtml(fullName(u))}</strong></td>
        <td><code>${escapeHtml(u.username)}</code></td>
        <td>${escapeHtml(u.email)}</td>
        <td>${escapeHtml(u.phone || '—')}</td>
        <td>${u.role === 'admin' ? 'Admin' : 'Team'}</td>
        <td>${escapeHtml(u.departments.join(', '))}</td>
        <td>${u.isActive ? (lang === 'de' ? 'Aktiv' : 'Active') : lang === 'de' ? 'Inaktiv' : 'Inactive'}</td>
      </tr>`
    )
    .join('');

  const title = `${settings.companyName} — ${lang === 'de' ? 'Mitarbeiterliste' : 'Staff Directory'}`;
  const body = `
    <div class="head">
      <div>
        <h1>${escapeHtml(settings.companyName)} · ${lang === 'de' ? 'Mitarbeiterverzeichnis' : 'Staff Directory'}</h1>
        <div class="sub">${staff.length} ${lang === 'de' ? 'Konten' : 'accounts'}</div>
      </div>
      <div class="sub">${new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB')}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>${lang === 'de' ? 'Benutzername' : 'Username'}</th>
          <th>E-Mail</th>
          <th>${lang === 'de' ? 'Telefon' : 'Phone'}</th>
          <th>${lang === 'de' ? 'Rolle' : 'Role'}</th>
          <th>${lang === 'de' ? 'Bereiche' : 'Departments'}</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  openPrintHtml(title, body);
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

function buildSpecialTasksAndWarningHtml({
  specialTasks,
  warningNote,
  lang,
}: {
  specialTasks?: SpecialTaskPdfItem[];
  warningNote?: string;
  lang: AppLanguage;
}): string {
  const tasksList = (specialTasks || []).filter((t) => t.task.trim().length > 0);
  const tasksHtml =
    tasksList.length > 0
      ? `
    <div style="margin-top:16px;border:1px solid #202328;border-radius:8px;overflow:hidden;">
      <div style="background:#202328;color:#ffffff;padding:7px 11px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;">
        ${escapeHtml(lang === 'de' ? 'Spezifische Aufgaben (Fahrer / Aufbau / Abbau)' : 'Specific Tasks (Driver / Setup / Teardown)')}
      </div>
      <table>
        <thead>
          <tr>
            <th style="background:#f4f4f2;color:#202328;border-bottom:1px solid #e2e2dc;width:24%;">${lang === 'de' ? 'Aufgabe' : 'Task'}</th>
            <th style="background:#f4f4f2;color:#202328;border-bottom:1px solid #e2e2dc;width:36%;">${lang === 'de' ? 'Zuständig' : 'Assigned To'}</th>
            <th style="background:#f4f4f2;color:#202328;border-bottom:1px solid #e2e2dc;">${lang === 'de' ? 'Details' : 'Details'}</th>
          </tr>
        </thead>
        <tbody>
          ${tasksList
            .map(
              (item) => `<tr>
                <td><strong>${escapeHtml(item.task)}</strong></td>
                <td>${escapeHtml(item.workers.length ? item.workers.join(', ') : '—')}</td>
                <td>${escapeHtml(item.detail || '—')}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>`
      : '';

  const trimmedWarning = (warningNote || '').trim();
  const warningHtml = trimmedWarning
    ? `
    <div style="margin-top:14px;padding:12px 14px;border-radius:8px;border:2px solid #b8553a;background:#fff4ec;display:flex;align-items:flex-start;gap:12px;">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;margin-top:1px;" aria-hidden="true">
        <path d="M12 2L1 21h22L12 2z" fill="#fc6a22" stroke="#852c20" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M12 9v5" stroke="#202328" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="12" cy="17.3" r="1.3" fill="#202328"/>
      </svg>
      <div>
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#852c20;margin-bottom:3px;">
          ${escapeHtml(lang === 'de' ? 'Wichtige Notiz / Warnung' : 'Important Notice / Warning')}
        </div>
        <div style="font-size:11px;font-weight:600;color:#202328;line-height:1.5;white-space:pre-wrap;">${escapeHtml(trimmedWarning)}</div>
      </div>
    </div>`
    : '';

  return `${tasksHtml}${warningHtml}`;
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
}): void {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const rows = sorted
    .map(
      (e) => `<tr>
        <td><strong>${escapeHtml(formatShortDate(e.date, lang))}</strong></td>
        <td>${escapeHtml(MM_COMPANIES[e.company].shortName)}</td>
        <td><strong>${escapeHtml(e.department)}</strong>${e.specialTask ? `<br/><span class="pill" style="background:#fff0e8;color:#852c20;border:1px solid #e3bfb9;margin-top:3px;">${escapeHtml(e.specialTask)}</span>` : ''}</td>
        <td>${escapeHtml(e.startTime)} – ${escapeHtml(e.endTimeApprox)} Uhr${e.endTimeApprox <= e.startTime ? ` (${lang === 'de' ? '+1 Tag' : '+1 day'})` : ''}</td>
        <td><strong>${escapeHtml(e.client)}</strong><br/><span>${escapeHtml(e.location)}</span></td>
        <td>${escapeHtml(e.dressCode || '—')}</td>
        <td>${escapeHtml(e.notes || e.contactPerson || '—')}</td>
      </tr>`
    )
    .join('');

  const specialTasks: SpecialTaskPdfItem[] = sorted
    .filter((e) => Boolean(e.specialTask && e.specialTask.trim()))
    .map((e) => ({
      task: e.specialTask!.trim(),
      workers: [fullName(worker)],
      detail: `${formatShortDate(e.date, lang)} (${e.startTime}–${e.endTimeApprox} Uhr) · ${e.client}`,
    }));

  const lowerBlocks = buildSpecialTasksAndWarningHtml({ specialTasks, warningNote, lang });

  const relevantNotices = (adminNotices || []).slice(0, 6);
  const noticesHtml =
    relevantNotices.length > 0
      ? `
    <div style="margin-top:14px;border:1px solid #d5d2ca;border-radius:8px;overflow:hidden;">
      <div style="background:#f4f4f2;color:#202328;padding:7px 11px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #e2e2dc;">
        ${escapeHtml(lang === 'de' ? 'Mitteilungen & Hinweise vom Büro' : 'Notices & Updates from the Office')}
      </div>
      <div style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
        ${relevantNotices
          .map(
            (n) => `<div style="padding:7px 9px;border-radius:6px;background:${n.type === 'warning' ? '#fff4ec' : '#fafaf8'};border:1px solid ${n.type === 'warning' ? '#e3bfb9' : '#e4e2dc'};">
              <div style="font-weight:800;font-size:10px;color:${n.type === 'warning' ? '#852c20' : '#202328'};margin-bottom:2px;">
                ${n.type === 'warning' ? '⚠️ ' : ''}${escapeHtml(n.title)}
              </div>
              <div style="font-size:10px;color:#3c424d;">${escapeHtml(n.body)}</div>
            </div>`
          )
          .join('')}
      </div>
    </div>`
      : '';

  const title = `${settings.companyName} — ${lang === 'de' ? 'Dienstplan' : 'Shift Plan'} · ${fullName(worker)}`;
  const body = `
    <div class="head">
      <div>
        <h1>${escapeHtml(lang === 'de' ? 'Persönlicher Dienstplan' : 'Personal Shift Schedule')} · ${escapeHtml(fullName(worker))}</h1>
        <div class="sub">@${escapeHtml(worker.username)} · ${escapeHtml(worker.departments.join(', '))} · ${escapeHtml(weekLabel)}</div>
      </div>
      <div class="sub">${new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB')}</div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="v">${entries.length}</div><div class="l">${lang === 'de' ? 'Geplante Tage' : 'Scheduled Days'}</div></div>
      <div class="kpi"><div class="v">${escapeHtml(fullName(worker))}</div><div class="l">${lang === 'de' ? 'Mitarbeiter' : 'Employee'}</div></div>
      <div class="kpi"><div class="v">${escapeHtml(weekLabel)}</div><div class="l">${lang === 'de' ? 'Woche' : 'Week'}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>${lang === 'de' ? 'Datum' : 'Date'}</th>
          <th>${lang === 'de' ? 'Firma' : 'Company'}</th>
          <th>${lang === 'de' ? 'Abteilung / Aufgabe' : 'Department / Task'}</th>
          <th>${lang === 'de' ? 'Ab – Bis ca.' : 'From – Until'}</th>
          <th>${lang === 'de' ? 'Kunde & Standort' : 'Client & Location'}</th>
          <th>${lang === 'de' ? 'Kleidung' : 'Dress Code'}</th>
          <th>${lang === 'de' ? 'Kontakt / Notiz' : 'Contact / Note'}</th>
        </tr>
      </thead>
      <tbody>${rows || `<tr><td colspan="7">${lang === 'de' ? 'Keine Tage gewählt' : 'No days selected'}</td></tr>`}</tbody>
    </table>
    ${lowerBlocks}
    ${noticesHtml}
    <div class="foot">
      <span>${escapeHtml(settings.companyName)} · M&amp;M Unternehmensgruppe</span>
      <span>${escapeHtml(settings.hoursReportEmail)}</span>
    </div>
  `;
  openPrintHtml(title, body);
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
}): void {
  const tableRows = rows
    .map(
      (r) => `<tr>
        <td><strong>${escapeHtml(r.staffName)}</strong> <span>(@${escapeHtml(r.username)})</span></td>
        <td><strong>${escapeHtml(r.department)}</strong>${r.specialTask ? ` · <span class="pill" style="background:#fff0e8;color:#852c20;border:1px solid #e3bfb9;">${escapeHtml(r.specialTask)}</span>` : ''}</td>
        <td>${escapeHtml(r.startTime)} Uhr</td>
        <td>${escapeHtml(r.endTimeApprox)} Uhr${r.endTimeApprox <= r.startTime ? ` (${lang === 'de' ? '+1 Tag' : '+1 day'})` : ''}</td>
        <td>${r.available ? (lang === 'de' ? 'Verfügbar ✓' : 'Available ✓') : lang === 'de' ? 'Manuell eingeteilt' : 'Manual'}</td>
      </tr>`
    )
    .join('');

  // Combine per-worker special tasks + explicit lower specialTasks list
  const combinedTasks: SpecialTaskPdfItem[] = [...(specialTasks || [])];
  for (const r of rows) {
    if (r.specialTask && r.specialTask.trim()) {
      const existing = combinedTasks.find((t) => t.task.toLowerCase() === r.specialTask!.trim().toLowerCase());
      if (existing) {
        if (!existing.workers.includes(r.staffName)) existing.workers.push(r.staffName);
      } else {
        combinedTasks.push({
          task: r.specialTask.trim(),
          workers: [r.staffName],
          detail: `${r.startTime}–${r.endTimeApprox} (${r.department})`,
        });
      }
    }
  }

  const lowerBlocks = buildSpecialTasksAndWarningHtml({
    specialTasks: combinedTasks,
    warningNote,
    lang,
  });

  const title = `${settings.companyName} — ${lang === 'de' ? 'Catering-Tag Einsatzplan' : 'Catering Day Roster'} · ${formatShortDate(date, lang)}`;
  const body = `
    <div class="head">
      <div>
        <h1>${escapeHtml(client || MM_COMPANIES[company].name)} · ${escapeHtml(formatShortDate(date, lang))}</h1>
        <div class="sub">${escapeHtml(MM_COMPANIES[company].name)} · ${escapeHtml(location)}</div>
      </div>
      <div class="sub">${new Date().toLocaleDateString(lang === 'de' ? 'de-AT' : 'en-GB')}</div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="v">${rows.length}</div><div class="l">${lang === 'de' ? 'Eingeteilte Mitarbeiter' : 'Assigned Workers'}</div></div>
      <div class="kpi"><div class="v">${escapeHtml(contactPerson || '—')}</div><div class="l">${escapeHtml(contactPhone || (lang === 'de' ? 'Ansprechpartner' : 'Contact'))}</div></div>
      <div class="kpi"><div class="v" style="font-size:11px;">${escapeHtml(dressCode || '—')}</div><div class="l">${lang === 'de' ? 'Arbeitskleidung' : 'Dress Code'}</div></div>
    </div>
    ${notes ? `<p style="margin:0 0 12px;padding:8px 10px;background:#f4f4f2;border-radius:6px;"><strong>${lang === 'de' ? 'Hinweis:' : 'Notes:'}</strong> ${escapeHtml(notes)}</p>` : ''}
    <table>
      <thead>
        <tr>
          <th>${lang === 'de' ? 'Mitarbeiter' : 'Worker'}</th>
          <th>${lang === 'de' ? 'Abteilung / Aufgabe' : 'Department / Task'}</th>
          <th>${lang === 'de' ? 'Ab' : 'From'}</th>
          <th>${lang === 'de' ? 'Bis ca.' : 'Until'}</th>
          <th>${lang === 'de' ? 'Verfügbarkeit' : 'Availability'}</th>
        </tr>
      </thead>
      <tbody>${tableRows || `<tr><td colspan="5">${lang === 'de' ? 'Keine Mitarbeiter eingeteilt' : 'No workers assigned'}</td></tr>`}</tbody>
    </table>
    ${lowerBlocks}
    <div class="foot">
      <span>${escapeHtml(settings.companyName)} · M&amp;M Unternehmensgruppe</span>
      <span>${escapeHtml(settings.hoursReportEmail)}</span>
    </div>
  `;
  openPrintHtml(title, body);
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
}): void {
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

  openWorkerSchedulePdf({
    worker,
    entries,
    warningNote: warnings.join('\n'),
    adminNotices,
    settings,
    lang,
    weekLabel: periodLabel,
  });
}
