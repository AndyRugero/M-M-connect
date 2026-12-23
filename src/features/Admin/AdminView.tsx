import { useMemo, useState } from 'react';
import {
  BarChart3,
  BellRing,
  CalendarPlus,
  Check,
  Download,
  Palmtree,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  type AppLanguage,
} from '@mm/shared';
import {
  MM_COMPANIES,
  MM_COMPANY_LIST,
  fullName,
  type CompanySettings,
  type HoursEntry,
  type MandatoryNotice,
  type MmCompanyId,
  type ShiftItem,
  type StaffUser,
  type VacationRequest,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import { localizeDepartment, t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';

type AdminTab = 'staff' | 'shifts' | 'stats' | 'vacations';

interface AdminViewProps {
  me: StaffUser;
  lang: AppLanguage;
  staff: StaffUser[];
  shifts: ShiftItem[];
  hours: HoursEntry[];
  vacations: VacationRequest[];
  notices: MandatoryNotice[];
  settings: CompanySettings;
  onAddStaff: (u: Omit<StaffUser, 'id' | 'isActive' | 'twoFactorEnabled'>) => void;
  onToggleStaffDept: (staffId: string, dept: string) => void;
  onRemoveStaff: (staffId: string) => void;
  onCreateShift: (shift: Omit<ShiftItem, 'id' | 'updatedAt'>, notifyTeam: boolean) => void;
  onDecideVacation: (vacationId: string, status: 'approved' | 'rejected') => void;
  onSendNotice: (notice: {
    company?: MmCompanyId;
    title: string;
    body: string;
    type: 'shift_change' | 'announcement';
    mandatoryPopup: boolean;
  }) => void;
}

export default function AdminView({
  me,
  lang,
  staff,
  shifts,
  hours,
  vacations,
  notices,
  settings,
  onAddStaff,
  onToggleStaffDept,
  onRemoveStaff,
  onCreateShift,
  onDecideVacation,
  onSendNotice,
}: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('staff');

  // Add staff form
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [newRole, setNewRole] = useState<'staff' | 'admin'>('staff');
  const [newDept, setNewDept] = useState(settings.departments[1] || 'Service');

  // Shift planner form
  const [shiftCompany, setShiftCompany] = useState<MmCompanyId>('catering');
  const [shiftDate, setShiftDate] = useState('2027-01-15');
  const [shiftStart, setShiftStart] = useState('15:00');
  const [shiftEnd, setShiftEnd] = useState('23:00');
  const [shiftClient, setShiftClient] = useState('');
  const [shiftLocation, setShiftLocation] = useState('');
  const [shiftContact, setShiftContact] = useState(fullName(me));
  const [shiftDress, setShiftDress] = useState(settings.dressCodeTemplates[0] || '');
  const [shiftDept, setShiftDept] = useState(settings.departments[1] || 'Service');
  const [shiftStaffIds, setShiftStaffIds] = useState<string[]>([me.id]);

  // Research & Hours Calculator filters
  const [searchQ, setSearchQ] = useState('');
  const [filterDept, setFilterDept] = useState('all');
  const [filterCompany, setFilterCompany] = useState<'all' | MmCompanyId>('all');

  // Notice composer
  const [noticeCompany, setNoticeCompany] = useState<MmCompanyId>('management');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeMandatory, setNoticeMandatory] = useState(true);

  const filteredHours = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return hours.filter((h) => {
      if (filterDept !== 'all' && h.department !== filterDept) return false;
      if (filterCompany !== 'all' && h.company !== filterCompany) return false;
      if (!q) return true;
      const companyText = (h.companyName || (h.company ? MM_COMPANIES[h.company].name : '')).toLowerCase();
      return (
        h.staffName.toLowerCase().includes(q) ||
        companyText.includes(q) ||
        h.location.toLowerCase().includes(q) ||
        h.date.includes(q) ||
        h.department.toLowerCase().includes(q)
      );
    });
  }, [hours, searchQ, filterDept, filterCompany]);

  const totalFilteredMinutes = filteredHours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );

  const handleExportCsv = () => {
    const header = [
      'Mitarbeiter',
      'Firma',
      'Datum',
      'Beginn',
      'Pause (Min)',
      'Ende',
      'Stunden (Dezimal)',
      'Bereich',
      'Standort',
      'Notizen',
    ];
    const rows = filteredHours.map((h) => {
      const mins = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
      const companyName = h.companyName || (h.company ? MM_COMPANIES[h.company].name : '');
      return [
        h.staffName,
        companyName,
        h.date,
        h.startTime,
        String(h.breakMinutes),
        h.endTime,
        String(minutesToDecimalHours(mins)),
        h.department,
        h.location,
        h.notes,
      ]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(';');
    });
    const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MM_Connect_Stunden_Export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateStaff = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onAddStaff({
      email: email.trim().toLowerCase(),
      username: email.trim().split('@')[0].toLowerCase(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim(),
      role: newRole,
      departments: [newDept],
      preferredLanguage: 'de',
    });
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
  };

  const handleCreateShift = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onCreateShift(
      {
        company: shiftCompany,
        date: shiftDate,
        startTime: shiftStart,
        endTimeApprox: shiftEnd,
        client: shiftClient.trim(),
        location: shiftLocation.trim(),
        mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(shiftLocation.trim())}`,
        contactPerson: shiftContact.trim(),
        contactPhone: me.phone || '+43 676 9781869',
        dressCode: shiftDress,
        department: shiftDept,
        assignedStaffIds: shiftStaffIds.length ? shiftStaffIds : staff.map((s) => s.id),
      },
      true
    );
    setShiftClient('');
    setShiftLocation('');
  };

  const handleSendNoticeSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSendNotice({
      company: noticeCompany,
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      type: 'announcement',
      mandatoryPopup: noticeMandatory,
    });
    setNoticeTitle('');
    setNoticeBody('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow="M&M Unternehmensgruppe · Büro & Leitung"
        title={t(lang, 'admin')}
        context={
          <span>
            {lang === 'de'
              ? 'Team & Bereiche verwalten, Dienste für Management, Catering und Foodworks planen sowie Stunden auswerten.'
              : 'Manage team & departments, schedule shifts for Management, Catering, and Foodworks, and export hours.'}
          </span>
        }
        stats={[
          { label: lang === 'de' ? 'Team' : 'Staff', value: staff.length },
          { label: lang === 'de' ? 'Dienste' : 'Shifts', value: shifts.length },
          { label: lang === 'de' ? 'Stunden Gesamt' : 'Total Hours', value: formatWorkedHours(totalFilteredMinutes) },
          { label: t(lang, 'openVacations'), value: vacations.filter((v) => v.status === 'pending').length },
        ]}
        tabs={[
          { id: 'staff', label: t(lang, 'adminStaffTab'), icon: Users },
          { id: 'shifts', label: t(lang, 'adminShiftsTab'), icon: CalendarPlus },
          { id: 'stats', label: t(lang, 'adminStatsTab'), icon: BarChart3 },
          { id: 'vacations', label: t(lang, 'adminVacationTab'), icon: Palmtree },
        ]}
        activeTab={tab}
        onTab={setTab}
      />

      {/* TAB 1: TEAM & BEREICHE */}
      {tab === 'staff' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Kollegin / Kollegen hinzufügen' : 'Add Team Member'}</h2>
                <span className="ui-caption">{lang === 'de' ? 'Bereiche frei zuweisbar' : 'Assign across departments'}</span>
              </div>
            </div>
            <form onSubmit={handleCreateStaff} style={{ padding: 'var(--space-5) var(--space-6)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14 }}>
              <input className="ui-input" required placeholder={lang === 'de' ? 'Vorname' : 'First name'} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              <input className="ui-input" required placeholder={lang === 'de' ? 'Nachname' : 'Last name'} value={lastName} onChange={(e) => setLastName(e.target.value)} />
              <input className="ui-input" type="email" required placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="ui-input" placeholder="Telefon" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <select className="ui-select" style={{ width: '100%' }} value={newDept} onChange={(e) => setNewDept(e.target.value)}>
                {settings.departments.map((d) => (
                  <option key={d} value={d}>{localizeDepartment(d, lang)}</option>
                ))}
              </select>
              <select className="ui-select" style={{ width: '100%' }} value={newRole} onChange={(e) => setNewRole(e.target.value as 'staff' | 'admin')}>
                <option value="staff">Team</option>
                <option value="admin">Admin (Büro)</option>
              </select>
              <button type="submit" className="btn btn--primary">
                <Plus size={15} /> {lang === 'de' ? 'Hinzufügen' : 'Add'}
              </button>
            </form>
          </section>

          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{t(lang, 'adminStaffTab')}</h2>
                <span className="ui-caption">{staff.length} {lang === 'de' ? 'Leute im Team' : 'team members'}</span>
              </div>
            </div>
            <div style={{ padding: 'var(--space-5) var(--space-6)', overflowX: 'auto' }}>
              <table className="ui-table ui-table--stack">
                <thead>
                  <tr>
                    <th>{lang === 'de' ? 'Name' : 'Name'}</th>
                    <th>Rolle</th>
                    <th>{lang === 'de' ? 'Bereiche (Klick zum Umschalten)' : 'Departments (click to toggle)'}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {staff.map((u) => (
                    <tr key={u.id}>
                      <td data-label="Name">
                        <strong>{fullName(u)}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</div>
                      </td>
                      <td data-label="Rolle">
                        <span className={`badge ${u.role === 'admin' ? 'badge--ink' : 'badge--neutral'}`}>
                          {u.role === 'admin' ? 'Admin' : 'Team'}
                        </span>
                      </td>
                      <td data-label="Bereiche">
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {settings.departments.map((dept) => {
                            const active = u.departments.includes(dept);
                            return (
                              <button
                                key={dept}
                                type="button"
                                onClick={() => onToggleStaffDept(u.id, dept)}
                                className={`chip ${active ? 'is-active' : ''}`}
                                aria-pressed={active}
                                style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
                              >
                                {dept}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td data-label="">
                        {u.id !== me.id && (
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onRemoveStaff(u.id)} aria-label="Entfernen">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: DIENSTPLANUNG */}
      {tab === 'shifts' && (
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'adminShiftsTab')}</h2>
              <span className="ui-caption">
                {lang === 'de'
                  ? 'Neue Dienste informieren die eingeteilten Leute direkt per Push & Bestätigungs-Info.'
                  : 'New shifts notify assigned team members directly via push & confirmation popup.'}
              </span>
            </div>
            <CompanyBadge company={shiftCompany} />
          </div>

          <form onSubmit={handleCreateShift} style={{ padding: 'var(--space-6)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <div className="mm-auth-field">
              <label>{t(lang, 'company')}</label>
              <select className="ui-select" style={{ width: '100%' }} value={shiftCompany} onChange={(e) => setShiftCompany(e.target.value as MmCompanyId)}>
                {MM_COMPANY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'date')}</label>
              <input className="ui-input" type="date" required value={shiftDate} onChange={(e) => setShiftDate(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Beginn (ab)' : 'Start'}</label>
              <input className="ui-input" type="time" required value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Ende (bis ca.)' : 'Approx. End'}</label>
              <input className="ui-input" type="time" required value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'client')}</label>
              <input className="ui-input" required placeholder="z.B. Raiffeisen Gala" value={shiftClient} onChange={(e) => setShiftClient(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'location')}</label>
              <input className="ui-input" required placeholder="Adresse, Wien / Vösendorf" value={shiftLocation} onChange={(e) => setShiftLocation(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'contactPerson')}</label>
              <input className="ui-input" required value={shiftContact} onChange={(e) => setShiftContact(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'department')}</label>
              <select className="ui-select" style={{ width: '100%' }} value={shiftDept} onChange={(e) => setShiftDept(e.target.value)}>
                {settings.departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
              <label>{t(lang, 'dressCode')}</label>
              <select className="ui-select" style={{ width: '100%' }} value={shiftDress} onChange={(e) => setShiftDress(e.target.value)}>
                {settings.dressCodeTemplates.map((dc) => (
                  <option key={dc} value={dc}>{dc}</option>
                ))}
              </select>
            </div>
            <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
              <label>{lang === 'de' ? 'Eingeteilte Leute' : 'Assigned Staff'}</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {staff.map((u) => {
                  const selected = shiftStaffIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`btn btn--sm ${selected ? 'btn--primary' : 'btn--secondary'}`}
                      onClick={() =>
                        setShiftStaffIds((prev) =>
                          prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                    >
                      {fullName(u)}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn--primary btn--lg">
                <CalendarPlus size={16} /> {lang === 'de' ? 'Dienst speichern & Team informieren' : 'Save Shift & Notify Team'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: RECHERCHE, STUNDENRECHNER & EXPORT */}
      {tab === 'stats' && (
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'adminStatsTab')}</h2>
              <span className="ui-caption">
                {lang === 'de' ? 'Gefilterte Summe:' : 'Filtered Total:'}{' '}
                <strong>{formatWorkedHours(totalFilteredMinutes)} ({minutesToDecimalHours(totalFilteredMinutes)} h)</strong>
              </span>
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={handleExportCsv}
            >
              <Download size={14} /> {t(lang, 'exportCsv')}
            </button>
          </div>

          <div style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="ui-input"
                style={{ paddingLeft: 38, width: '100%' }}
                placeholder={lang === 'de' ? 'Nach Name, Datum oder Ort suchen…' : 'Search by person, date, location…'}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
            </div>
            <select className="ui-select" value={filterCompany} onChange={(e) => setFilterCompany(e.target.value as 'all' | MmCompanyId)}>
              <option value="all">{lang === 'de' ? 'Alle Firmen' : 'All Companies'}</option>
              {MM_COMPANY_LIST.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select className="ui-select" value={filterDept} onChange={(e) => setFilterDept(e.target.value)}>
              <option value="all">{lang === 'de' ? 'Alle Bereiche' : 'All Departments'}</option>
              {settings.departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div style={{ padding: '0 var(--space-6) var(--space-6)', overflowX: 'auto' }}>
            <table className="ui-table ui-table--stack">
              <thead>
                <tr>
                  <th>{lang === 'de' ? 'Person' : 'Person'}</th>
                  <th>{t(lang, 'company')}</th>
                  <th>{t(lang, 'date')}</th>
                  <th>{t(lang, 'time')}</th>
                  <th>{lang === 'de' ? 'Netto' : 'Net'}</th>
                  <th>{t(lang, 'department')}</th>
                  <th>{t(lang, 'location')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredHours.map((h) => {
                  const mins = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
                  return (
                    <tr key={h.id}>
                      <td data-label="Person"><strong>{h.staffName}</strong></td>
                      <td data-label={t(lang, 'company')}>
                        {h.company ? (
                          <CompanyBadge company={h.company} short />
                        ) : (
                          <span className="badge badge--neutral">{renderMmText(h.companyName || '—')}</span>
                        )}
                      </td>
                      <td data-label={t(lang, 'date')}>{formatShortDate(h.date, lang)}</td>
                      <td data-label={t(lang, 'time')}>{h.startTime}–{h.endTime} ({h.breakMinutes}m)</td>
                      <td data-label="Netto"><strong>{formatWorkedHours(mins)}</strong></td>
                      <td data-label={t(lang, 'department')}><span className="mm-dept-pill">{h.department}</span></td>
                      <td data-label={t(lang, 'location')}>{renderMmText(h.location)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: URLAUB & INTERNE MELDUNGEN */}
      {tab === 'vacations' && (
        <div className="mm-dash-row">
          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Urlaubsanfragen freigeben' : 'Approve Vacations'}</h2>
                <span className="ui-caption">{lang === 'de' ? 'Schnelle Rückmeldung ans Team' : 'Quick decision'}</span>
              </div>
            </div>
            <div className="mm-list-pad">
              {vacations.map((v) => (
                <div key={v.id} className="mm-mini-row" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ display: 'block', color: 'var(--text-strong)' }}>{v.staffName}</strong>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {formatShortDate(v.startDate, lang)} – {formatShortDate(v.endDate, lang)} ({v.days}d) · {v.reason}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {v.status === 'pending' ? (
                      <>
                        <button type="button" className="btn btn--primary btn--sm" onClick={() => onDecideVacation(v.id, 'approved')}>
                          <Check size={14} /> {t(lang, 'approve')}
                        </button>
                        <button type="button" className="btn btn--secondary btn--sm" onClick={() => onDecideVacation(v.id, 'rejected')}>
                          <X size={14} /> {t(lang, 'reject')}
                        </button>
                      </>
                    ) : (
                      <span className={`badge ${v.status === 'approved' ? 'badge--success' : 'badge--danger'}`}>
                        {v.status === 'approved' ? t(lang, 'statusApproved') : t(lang, 'statusRejected')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Info ans Team senden' : 'Send Team Update'}</h2>
                <span className="ui-caption">{lang === 'de' ? 'Optional mit Lesebestätigung' : 'Optional confirmation'}</span>
              </div>
              <BellRing size={18} />
            </div>
            <form onSubmit={handleSendNoticeSubmit} style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="mm-auth-field">
                <label>{t(lang, 'company')}</label>
                <select className="ui-select" style={{ width: '100%' }} value={noticeCompany} onChange={(e) => setNoticeCompany(e.target.value as MmCompanyId)}>
                  {MM_COMPANY_LIST.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <input className="ui-input" required placeholder={lang === 'de' ? 'Betreff / Titel' : 'Title'} value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} />
              <textarea
                className="ui-input"
                rows={3}
                required
                placeholder={lang === 'de' ? 'Kurze, klare Nachricht ans Team…' : 'Short, clear message to the team…'}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                style={{ height: 'auto', padding: '10px 14px' }}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input className="ui-checkbox" type="checkbox" checked={noticeMandatory} onChange={(e) => setNoticeMandatory(e.target.checked)} />
                {lang === 'de' ? 'Mit Bestätigungs-Pop-Up beim Öffnen der App' : 'Require confirmation pop-up when opening the app'}
              </label>
              <button type="submit" className="btn btn--primary btn--block">
                <BellRing size={15} /> {lang === 'de' ? 'Meldung absenden' : 'Send Update'}
              </button>
            </form>

            <div className="mm-list-pad" style={{ borderTop: '1px solid var(--border)' }}>
              {notices.map((n) => (
                <div key={n.id} className="mm-mini-row">
                  <strong style={{ fontSize: 13 }}>{renderMmText(n.title)}</strong>
                  <span className="badge badge--neutral">
                    {t(lang, 'confirmedBy')}: {n.acknowledgedByIds.length}/{staff.length}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
