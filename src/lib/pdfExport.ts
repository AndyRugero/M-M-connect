import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  type AppLanguage,
} from '@mm/shared';
import { MM_COMPANIES, fullName, type CompanySettings, type HoursEntry, type StaffUser } from '../types/mmTypes';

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
  notes: string;
}

export function openWorkerSchedulePdf({
  worker,
  entries,
  settings,
  lang,
  weekLabel,
}: {
  worker: StaffUser;
  entries: WorkerDaySchedulePdfRow[];
  settings: CompanySettings;
  lang: AppLanguage;
  weekLabel: string;
}): void {
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(
      (e) => `<tr>
        <td><strong>${escapeHtml(formatShortDate(e.date, lang))}</strong></td>
        <td>${escapeHtml(MM_COMPANIES[e.company].shortName)}</td>
        <td><strong>${escapeHtml(e.department)}</strong></td>
        <td>${escapeHtml(e.startTime)} – ${escapeHtml(e.endTimeApprox)}</td>
        <td><strong>${escapeHtml(e.client)}</strong><br/><span>${escapeHtml(e.location)}</span></td>
        <td>${escapeHtml(e.dressCode || '—')}</td>
        <td>${escapeHtml(e.notes || e.contactPerson || '—')}</td>
      </tr>`
    )
    .join('');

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
          <th>${lang === 'de' ? 'Abteilung' : 'Department'}</th>
          <th>${lang === 'de' ? 'Ab – Bis ca.' : 'From – Until'}</th>
          <th>${lang === 'de' ? 'Kunde & Standort' : 'Client & Location'}</th>
          <th>${lang === 'de' ? 'Kleidung' : 'Dress Code'}</th>
          <th>${lang === 'de' ? 'Kontakt / Notiz' : 'Contact / Note'}</th>
        </tr>
      </thead>
      <tbody>${rows || `<tr><td colspan="7">${lang === 'de' ? 'Keine Tage gewählt' : 'No days selected'}</td></tr>`}</tbody>
    </table>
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
  settings: CompanySettings;
  lang: AppLanguage;
}): void {
  const tableRows = rows
    .map(
      (r) => `<tr>
        <td><strong>${escapeHtml(r.staffName)}</strong> <span>(@${escapeHtml(r.username)})</span></td>
        <td><strong>${escapeHtml(r.department)}</strong></td>
        <td>${escapeHtml(r.startTime)}</td>
        <td>${escapeHtml(r.endTimeApprox)}</td>
        <td>${r.available ? (lang === 'de' ? 'Verfügbar ✓' : 'Available ✓') : lang === 'de' ? 'Manuell eingeteilt' : 'Manual'}</td>
      </tr>`
    )
    .join('');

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
          <th>${lang === 'de' ? 'Abteilung' : 'Department'}</th>
          <th>${lang === 'de' ? 'Ab' : 'From'}</th>
          <th>${lang === 'de' ? 'Bis ca.' : 'Until'}</th>
          <th>${lang === 'de' ? 'Verfügbarkeit' : 'Availability'}</th>
        </tr>
      </thead>
      <tbody>${tableRows || `<tr><td colspan="5">${lang === 'de' ? 'Keine Mitarbeiter eingeteilt' : 'No workers assigned'}</td></tr>`}</tbody>
    </table>
    <div class="foot">
      <span>${escapeHtml(settings.companyName)} · M&amp;M Unternehmensgruppe</span>
      <span>${escapeHtml(settings.hoursReportEmail)}</span>
    </div>
  `;
  openPrintHtml(title, body);
}
