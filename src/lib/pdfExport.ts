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
