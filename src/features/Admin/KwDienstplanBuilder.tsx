import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { formatShortDate, type AppLanguage } from '@mm/shared';
import {
  MM_COMPANY_LIST,
  fullName,
  type CompanySettings,
  type MmCompanyId,
  type NoticeTargetScope,
  type NoticeType,
  type ShiftItem,
  type StaffUser,
  type WeeklyAvailabilityPlan,
} from '../../types/mmTypes';
import { getAbteilungenForKunde } from '../../data/kundenList';
import {
  buildKwWeek,
  formatKwRangeCompact,
  getIsoWeek,
  listKwWeeksForYear,
} from '../../lib/kwUtils';
import KundenPicker from '../../components/KundenPicker';
import StandortInput from '../../components/StandortInput';
import AbteilungPicker from '../../components/AbteilungPicker';
import TimePicker24 from '../../components/TimePicker24';
import './KwDienstplanBuilder.css';

interface WorkerOverride {
  department: string;
  startTime: string;
  endTimeApprox: string;
}

interface KwDienstplanBuilderProps {
  me: StaffUser;
  lang: AppLanguage;
  activeStaff: StaffUser[];
  shifts: ShiftItem[];
  availabilityPlans: WeeklyAvailabilityPlan[];
  settings: CompanySettings;
  onCreateShift: (shift: Omit<ShiftItem, 'id' | 'updatedAt'>, notifyTeam: boolean) => void;
  onSendNotice: (notice: {
    company?: MmCompanyId;
    title: string;
    body: string;
    type: NoticeType;
    mandatoryPopup: boolean;
    targetScope?: NoticeTargetScope;
    targetUserIds?: string[];
  }) => void;
}

const WEEKDAY_LABELS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function KwDienstplanBuilder({
  me,
  lang,
  activeStaff,
  shifts,
  availabilityPlans,
  settings,
  onCreateShift,
  onSendNotice,
}: KwDienstplanBuilderProps) {
  // Default to next calendar week (or KW 01 of next year if at year boundary)
  const initialKw = useMemo(() => {
    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    return getIsoWeek(nextWeekDate);
  }, []);

  const [kwYear, setKwYear] = useState<number>(initialKw.year);
  const [selectedKw, setSelectedKw] = useState<number>(initialKw.kw);
  const kwStripRef = useRef<HTMLDivElement>(null);

  const yearWeeks = useMemo(() => listKwWeeksForYear(kwYear), [kwYear]);
  const activeWeek = useMemo(() => {
    const maxKw = yearWeeks.length;
    const safeKw = Math.min(Math.max(1, selectedKw), maxKw);
    return buildKwWeek(kwYear, safeKw);
  }, [kwYear, selectedKw, yearWeeks.length]);

  // Selected days inside the chosen KW (default: Monday selected)
  const [selectedDates, setSelectedDates] = useState<string[]>(() => [activeWeek.dates[0]]);

  // When KW changes, reset selected dates to Monday of that KW
  useEffect(() => {
    setSelectedDates([activeWeek.dates[0]]);
  }, [activeWeek.startIso]);

  // Smoothly center the active KW button in the horizontal KW strip
  useEffect(() => {
    const btn = kwStripRef.current?.querySelector<HTMLElement>('.is-active');
    btn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeWeek.label, kwYear]);

  // Company, Client, Address, Abteilung, Time & DressCode
  const [company, setCompany] = useState<MmCompanyId>('catering');
  const [client, setClient] = useState('DO & CO · DMG (Dampfmühlgasse)');
  const [location, setLocation] = useState('Dampfmühlgasse 5, 1110 Wien');
  const [abteilung, setAbteilung] = useState('Warme Küche');
  const [startTime, setStartTime] = useState('06:00');
  const [endTimeApprox, setEndTimeApprox] = useState('16:00');
  const [dressCode, setDressCode] = useState(
    settings.dressCodeTemplates[0] || 'Kochjacke weiß, Sicherheitsschuhe, Schürze'
  );
  const [notes, setNotes] = useState('');
  const [sendPopup, setSendPopup] = useState(true);

  // Scrollable BOLD Mitarbeiter multi-selection + optional per-worker overrides
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [workerOverrides, setWorkerOverrides] = useState<Record<string, WorkerOverride>>({});
  const [staffSearch, setStaffSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState<'all' | 'available' | 'selected'>('all');
  const [dispatchSummary, setDispatchSummary] = useState<{
    kwLabel: string;
    workerNames: string[];
    shiftCount: number;
  } | null>(null);

  const venueAbteilungen = useMemo(
    () => getAbteilungenForKunde(client, settings.departments).venueSpecific,
    [client, settings.departments]
  );

  // Availability lookup for the chosen KW
  const availByUser = useMemo(() => {
    const map = new Map<string, WeeklyAvailabilityPlan>();
    for (const p of availabilityPlans) {
      if (p.weekStart === activeWeek.startIso) {
        map.set(p.userId, p);
      }
    }
    return map;
  }, [availabilityPlans, activeWeek.startIso]);

  const isStaffAvailableOnDate = (userId: string, iso: string): boolean => {
    const plan = availByUser.get(userId);
    return Boolean(plan && plan.availableDates.includes(iso));
  };

  const availableMatchCount = (userId: string): number => {
    if (selectedDates.length === 0) return 0;
    return selectedDates.filter((d) => isStaffAvailableOnDate(userId, d)).length;
  };

  const toggleDate = (iso: string) => {
    setSelectedDates((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort()
    );
  };

  const toggleWorker = (userId: string) => {
    setSelectedStaffIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const getWorkerConfig = (userId: string): WorkerOverride => {
    return (
      workerOverrides[userId] || {
        department: abteilung,
        startTime,
        endTimeApprox,
      }
    );
  };

  const updateWorkerOverride = (userId: string, patch: Partial<WorkerOverride>) => {
    setWorkerOverrides((prev) => {
      const current = prev[userId] || { department: abteilung, startTime, endTimeApprox };
      return { ...prev, [userId]: { ...current, ...patch } };
    });
  };

  // Filtered scrollable staff list (sorted: selected & available first, then alphabetical)
  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return activeStaff
      .filter((u) => {
        if (staffFilter === 'selected' && !selectedStaffIds.includes(u.id)) return false;
        if (staffFilter === 'available' && availableMatchCount(u.id) === 0) return false;
        if (!q) return true;
        return (
          fullName(u).toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.departments.some((d) => d.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aAvail = availableMatchCount(a.id) > 0 ? 0 : 1;
        const bAvail = availableMatchCount(b.id) > 0 ? 0 : 1;
        if (aAvail !== bAvail) return aAvail - bAvail;
        return fullName(a).localeCompare(fullName(b), 'de');
      });
  }, [activeStaff, staffSearch, staffFilter, selectedStaffIds, selectedDates, availByUser]);

  const availableStaffCount = useMemo(
    () => activeStaff.filter((u) => availableMatchCount(u.id) > 0).length,
    [activeStaff, selectedDates, availByUser]
  );

  const handleApplyMainAbteilungToAll = (nextDept: string) => {
    setAbteilung(nextDept);
    // Keep custom overrides only if user explicitly modified times/depts; reset matching ones cleanly
    setWorkerOverrides((prev) => {
      const next: Record<string, WorkerOverride> = {};
      for (const [uid, cfg] of Object.entries(prev)) {
        next[uid] = { ...cfg, department: nextDept };
      }
      return next;
    });
  };

  const handleDispatchDienstplan = () => {
    const cleanClient = client.trim() || 'M&M Catering';
    const cleanLocation = location.trim() || 'Marktstraße 5, 2331 Vösendorf';
    if (selectedDates.length === 0 || selectedStaffIds.length === 0) return;

    const chosenWorkers = activeStaff.filter((u) => selectedStaffIds.includes(u.id));
    if (chosenWorkers.length === 0) return;

    // 1. Group assignments by (date + department + startTime + endTimeApprox) so shifts stay clean
    const groupMap = new Map<
      string,
      {
        date: string;
        department: string;
        startTime: string;
        endTimeApprox: string;
        staffIds: string[];
      }
    >();

    for (const date of selectedDates) {
      for (const worker of chosenWorkers) {
        const cfg = getWorkerConfig(worker.id);
        const dept = cfg.department.trim() || abteilung || 'Service';
        const key = `${date}|${dept}|${cfg.startTime}|${cfg.endTimeApprox}`;
        const existing = groupMap.get(key);
        if (existing) {
          existing.staffIds.push(worker.id);
        } else {
          groupMap.set(key, {
            date,
            department: dept,
            startTime: cfg.startTime,
            endTimeApprox: cfg.endTimeApprox,
            staffIds: [worker.id],
          });
        }
      }
    }

    let createdShiftCount = 0;
    for (const grp of groupMap.values()) {
      onCreateShift(
        {
          company,
          date: grp.date,
          startTime: grp.startTime,
          endTimeApprox: grp.endTimeApprox,
          client: cleanClient,
          location: cleanLocation,
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanLocation)}`,
          contactPerson: fullName(me),
          contactPhone: me.phone || '+43 664 461 3282',
          contactEmail: 'office@m-m.co.at',
          dressCode,
          department: grp.department,
          assignedStaffIds: grp.staffIds,
          notes: notes.trim()
            ? `${activeWeek.label} · ${notes.trim()}`
            : `${activeWeek.label} · ${grp.department}`,
        },
        false
      );
      createdShiftCount += 1;
    }

    // 2. Automatically deliver EACH chosen Mitarbeiter their own personal Dienstplan notification
    const daySummaryDe = selectedDates.map((d) => formatShortDate(d, 'de')).join(', ');
    const daySummaryEn = selectedDates.map((d) => formatShortDate(d, 'en')).join(', ');

    for (const worker of chosenWorkers) {
      const cfg = getWorkerConfig(worker.id);
      const dept = cfg.department.trim() || abteilung || 'Service';
      onSendNotice({
        company,
        title:
          lang === 'de'
            ? `Dein Dienstplan ${activeWeek.label}: ${cleanClient} (${dept})`
            : `Your Schedule ${activeWeek.label}: ${cleanClient} (${dept})`,
        body:
          lang === 'de'
            ? `Hallo ${worker.firstName}, dein Dienstplan für ${activeWeek.label} wurde eingeteilt: ${daySummaryDe} · ${cfg.startTime}–${cfg.endTimeApprox} Uhr · Abteilung: ${dept} · Ort: ${cleanLocation}.${notes.trim() ? ` Hinweis: ${notes.trim()}` : ''}`
            : `Hello ${worker.firstName}, your schedule for ${activeWeek.label} is ready: ${daySummaryEn} · ${cfg.startTime}–${cfg.endTimeApprox} · Department: ${dept} · Location: ${cleanLocation}.${notes.trim() ? ` Note: ${notes.trim()}` : ''}`,
        type: 'shift_change',
        mandatoryPopup: sendPopup,
        targetScope: 'staff',
        targetUserIds: [worker.id],
      });
    }

    setDispatchSummary({
      kwLabel: `${activeWeek.label} (${activeWeek.year})`,
      workerNames: chosenWorkers.map((w) => fullName(w)),
      shiftCount: createdShiftCount,
    });
    setSelectedStaffIds([]);
    setWorkerOverrides({});
  };

  return (
    <section className="card card--accent-orange mm-kw-builder">
      {/* ==================== STEP 1: KALENDERWOCHE (KW 01, KW 02, KW 03 ...) ==================== */}
      <div className="ui-card-head mm-kw-head">
        <div>
          <h2 className="ui-section-title">
            {lang === 'de'
              ? `KW Dienstplan · ${activeWeek.label} (${activeWeek.year})`
              : `Weekly Schedule · ${activeWeek.label} (${activeWeek.year})`}
          </h2>
          <span className="ui-caption">
            {formatShortDate(activeWeek.startIso, lang)} – {formatShortDate(activeWeek.endIso, lang)} ·{' '}
            {lang === 'de'
              ? 'KW wählen, Firma & Abteilung festlegen, Mitarbeiter scrollen & Dienstplan schicken'
              : 'Pick week, client & department, scroll staff & send schedule automatically'}
          </span>
        </div>

        <div className="mm-kw-year-bar">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setKwYear((y) => y - 1)}
            aria-label={lang === 'de' ? 'Vorheriges Jahr' : 'Previous year'}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="mm-kw-year-pill">{kwYear}</span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setKwYear((y) => y + 1)}
            aria-label={lang === 'de' ? 'Nächstes Jahr' : 'Next year'}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="mm-kw-body">
        {dispatchSummary && (
          <div className="ui-alert ui-alert--success" role="status">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>
                {lang === 'de'
                  ? `Dienstplan ${dispatchSummary.kwLabel} automatisch an ${dispatchSummary.workerNames.length} Mitarbeiter geschickt!`
                  : `Schedule ${dispatchSummary.kwLabel} automatically sent to ${dispatchSummary.workerNames.length} workers!`}
              </strong>
              <div style={{ fontSize: 12.5, marginTop: 3, fontWeight: 500 }}>
                {dispatchSummary.workerNames.join(' · ')}
              </div>
            </div>
          </div>
        )}

        {/* Horizontal Scrollable KW 01, KW 02, KW 03 ... Strip */}
        <div className="mm-kw-section">
          <div className="mm-kw-section-label">
            <CalendarDays size={15} aria-hidden="true" />
            <span>
              {lang === 'de'
                ? '1. Kalenderwoche wählen (KW 01 – KW 52/53)'
                : '1. Select Calendar Week (KW 01 – KW 52/53)'}
            </span>
          </div>
          <div ref={kwStripRef} className="mm-kw-strip" role="listbox" aria-label="Kalenderwochen">
            {yearWeeks.map((wk) => {
              const active = wk.kw === activeWeek.kw && wk.year === activeWeek.year;
              return (
                <button
                  key={`${wk.year}-${wk.kw}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`mm-kw-pill ${active ? 'is-active' : ''}`}
                  onClick={() => setSelectedKw(wk.kw)}
                >
                  <strong className="mm-kw-pill-code">{wk.label}</strong>
                  <span className="mm-kw-pill-dates">
                    {formatKwRangeCompact(wk.startIso, wk.endIso)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Clickable 7 Calendar Days of the Selected KW */}
        <div className="mm-kw-section">
          <div className="mm-kw-days-top">
            <span className="mm-kw-section-label">
              {lang === 'de'
                ? `2. Tage in ${activeWeek.label} auswählen (${selectedDates.length} gewählt)`
                : `2. Pick Days in ${activeWeek.label} (${selectedDates.length} selected)`}
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSelectedDates(activeWeek.dates.slice(0, 5))}
              >
                Mo–Fr
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSelectedDates([...activeWeek.dates])}
              >
                {lang === 'de' ? 'Alle 7 Tage' : 'All 7 days'}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSelectedDates([])}
              >
                {lang === 'de' ? 'Leeren' : 'Clear'}
              </button>
            </div>
          </div>

          <div className="mm-kw-days-grid">
            {activeWeek.dates.map((iso, idx) => {
              const checked = selectedDates.includes(iso);
              const availCount = activeStaff.filter((u) => isStaffAvailableOnDate(u.id, iso)).length;
              const weekday = lang === 'de' ? WEEKDAY_LABELS_DE[idx] : WEEKDAY_LABELS_EN[idx];
              return (
                <button
                  key={iso}
                  type="button"
                  className={`mm-kw-day-card ${checked ? 'is-selected' : ''}`}
                  aria-pressed={checked}
                  onClick={() => toggleDate(iso)}
                >
                  <span className="mm-kw-day-wd">{weekday}</span>
                  <strong className="mm-kw-day-date">{formatShortDate(iso, lang).replace(/^[A-Za-z]+\.,?\s*/, '')}</strong>
                  <span className={`mm-kw-day-avail ${availCount > 0 ? 'has-avail' : ''}`}>
                    {availCount > 0
                      ? `${availCount} ${lang === 'de' ? 'verfügbar' : 'avail.'}`
                      : lang === 'de'
                        ? 'offen'
                        : 'open'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ==================== STEP 3: FIRMA, KUNDE, ADRESSE & ABTEILUNG ==================== */}
        <div className="mm-kw-section">
          <div className="mm-kw-section-label">
            <span>
              {lang === 'de'
                ? '3. Kunde, Standort, Abteilung & Uhrzeit festlegen'
                : '3. Choose Client, Location, Department & Time'}
            </span>
          </div>

          <div className="mm-kw-fields-grid">
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'M&M Firma' : 'M&M Company'}</label>
              <select
                className="ui-select"
                style={{ width: '100%' }}
                value={company}
                onChange={(e) => setCompany(e.target.value as MmCompanyId)}
              >
                {MM_COMPANY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Kunde / Betrieb' : 'Client / Venue'}</label>
              <KundenPicker
                value={client}
                onChange={setClient}
                onSelectEntry={(entry) => {
                  setCompany(entry.company);
                  if (entry.address) setLocation(entry.address);
                  if (entry.abteilungen && entry.abteilungen.length > 0) {
                    handleApplyMainAbteilungToAll(entry.abteilungen[0]);
                  }
                }}
                placeholder="z.B. DO & CO · DMG (Dampfmühlgasse)"
                extraEntries={shifts.map((s) => ({
                  client: s.client,
                  address: s.location,
                  company: s.company,
                }))}
                lang={lang}
              />
            </div>

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Standort / Adresse' : 'Location / Address'}</label>
              <StandortInput
                value={location}
                onChange={setLocation}
                selectedClient={client}
                onPickDirectoryEntry={(entry) => {
                  setClient(entry.client);
                  setCompany(entry.company);
                  if (entry.abteilungen && entry.abteilungen.length > 0) {
                    handleApplyMainAbteilungToAll(entry.abteilungen[0]);
                  }
                }}
                lang={lang}
              />
            </div>

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Abteilung / Bereich' : 'Department / Section'}</label>
              <AbteilungPicker
                value={abteilung}
                onChange={handleApplyMainAbteilungToAll}
                selectedClient={client}
                extraDepartments={settings.departments}
                lang={lang}
              />
            </div>

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Ab (Uhr)' : 'Start (24h)'}</label>
              <TimePicker24 value={startTime} onChange={setStartTime} lang={lang} />
            </div>

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Bis ca. (Uhr)' : 'Until (24h)'}</label>
              <TimePicker24
                value={endTimeApprox}
                onChange={setEndTimeApprox}
                compareStartTime={startTime}
                lang={lang}
              />
            </div>
          </div>

          {/* Instant 1-Click Venue Abteilung Chips (e.g. DO & CO DMG -> Warme Küche, Halal, Patisserie, Pre-Cut) */}
          {venueAbteilungen.length > 0 && (
            <div className="mm-kw-dept-chips">
              <span className="mm-kw-dept-chips-label">
                {lang === 'de' ? `Schnellwahl Abteilung (${client}):` : `Quick Department (${client}):`}
              </span>
              {venueAbteilungen.map((dept) => {
                const active = abteilung.toLowerCase() === dept.toLowerCase();
                return (
                  <button
                    key={dept}
                    type="button"
                    className={`mm-kw-dept-chip ${active ? 'is-active' : ''}`}
                    onClick={() => handleApplyMainAbteilungToAll(dept)}
                  >
                    {dept}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mm-kw-extra-row">
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Arbeitskleidung' : 'Dress Code'}</label>
              <select
                className="ui-select"
                style={{ width: '100%' }}
                value={dressCode}
                onChange={(e) => setDressCode(e.target.value)}
              >
                {settings.dressCodeTemplates.map((dc) => (
                  <option key={dc} value={dc}>
                    {dc}
                  </option>
                ))}
              </select>
            </div>
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Hinweis / Notiz (optional)' : 'Note / Instructions (optional)'}</label>
              <input
                className="ui-input"
                placeholder={lang === 'de' ? 'z.B. Treffpunkt 15 Min. vor Dienstbeginn…' : 'e.g. Meet 15 min before shift…'}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* ==================== STEP 4: SCROLLBARE MITARBEITER-LISTE IN FETTER SCHRIFT ==================== */}
        <div className="mm-kw-section">
          <div className="mm-kw-staff-header">
            <div className="mm-kw-section-label">
              <Users size={15} aria-hidden="true" />
              <span>
                {lang === 'de'
                  ? `4. Mitarbeiter durch Scrollen auswählen (${selectedStaffIds.length} gewählt)`
                  : `4. Scroll & Select Workers (${selectedStaffIds.length} selected)`}
              </span>
            </div>

            <div className="mm-kw-staff-quick">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() =>
                  setSelectedStaffIds(
                    activeStaff.filter((u) => availableMatchCount(u.id) > 0).map((u) => u.id)
                  )
                }
                disabled={availableStaffCount === 0}
              >
                <Check size={13} />{' '}
                {lang === 'de' ? `Verfügbare (${availableStaffCount})` : `Available (${availableStaffCount})`}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSelectedStaffIds(activeStaff.map((u) => u.id))}
              >
                {lang === 'de' ? `Alle (${activeStaff.length})` : `All (${activeStaff.length})`}
              </button>
              {selectedStaffIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    setSelectedStaffIds([]);
                    setWorkerOverrides({});
                  }}
                >
                  <X size={13} /> {lang === 'de' ? 'Leeren' : 'Clear'}
                </button>
              )}
            </div>
          </div>

          <div className="mm-kw-staff-box">
            <div className="mm-kw-staff-toolbar">
              <div className="mm-kw-staff-search">
                <Search size={14} aria-hidden="true" className="mm-kw-staff-search-icon" />
                <input
                  type="text"
                  className="ui-input"
                  placeholder={lang === 'de' ? 'Mitarbeiter nach Name suchen…' : 'Search staff by name…'}
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                />
              </div>

              <div className="mm-kw-staff-tabs">
                <button
                  type="button"
                  className={`mm-kw-staff-tab ${staffFilter === 'all' ? 'is-active' : ''}`}
                  onClick={() => setStaffFilter('all')}
                >
                  {lang === 'de' ? 'Alle' : 'All'} ({activeStaff.length})
                </button>
                <button
                  type="button"
                  className={`mm-kw-staff-tab ${staffFilter === 'available' ? 'is-active' : ''}`}
                  onClick={() => setStaffFilter('available')}
                >
                  {lang === 'de' ? 'Verfügbar' : 'Available'} ({availableStaffCount})
                </button>
                <button
                  type="button"
                  className={`mm-kw-staff-tab ${staffFilter === 'selected' ? 'is-active' : ''}`}
                  onClick={() => setStaffFilter('selected')}
                >
                  {lang === 'de' ? 'Gewählt' : 'Selected'} ({selectedStaffIds.length})
                </button>
              </div>
            </div>

            <div className="mm-kw-staff-scroll" role="listbox" aria-multiselectable="true">
              {filteredStaff.length === 0 ? (
                <div className="mm-kw-staff-empty">
                  {lang === 'de' ? 'Keine Mitarbeiter gefunden.' : 'No staff members found.'}
                </div>
              ) : (
                filteredStaff.map((worker) => {
                  const checked = selectedStaffIds.includes(worker.id);
                  const matchDays = availableMatchCount(worker.id);
                  const plan = availByUser.get(worker.id);
                  const cfg = getWorkerConfig(worker.id);

                  return (
                    <div
                      key={worker.id}
                      className={`mm-kw-staff-row ${checked ? 'is-selected' : ''}`}
                    >
                      <button
                        type="button"
                        className="mm-kw-staff-row-main"
                        aria-pressed={checked}
                        onClick={() => toggleWorker(worker.id)}
                      >
                        <span className={`mm-kw-checkbox ${checked ? 'is-checked' : ''}`} aria-hidden="true">
                          {checked && <Check size={13} strokeWidth={3} />}
                        </span>

                        <span className="mm-kw-staff-info">
                          <span className="mm-kw-staff-name-bold">{fullName(worker)}</span>
                          <span className="mm-kw-staff-sub">
                            {worker.departments.join(' · ')}
                            {plan?.notes ? ` · „${plan.notes}“` : ''}
                          </span>
                        </span>

                        <span
                          className={`mm-kw-staff-avail-badge ${
                            matchDays > 0 && matchDays === selectedDates.length
                              ? 'is-full'
                              : matchDays > 0
                                ? 'is-partial'
                                : 'is-none'
                          }`}
                        >
                          {selectedDates.length > 0
                            ? matchDays > 0
                              ? `${matchDays}/${selectedDates.length} ${lang === 'de' ? 'Tage frei' : 'days avail.'}`
                              : lang === 'de'
                                ? 'Nicht gemeldet'
                                : 'Unconfirmed'
                            : lang === 'de'
                              ? 'Tag wählen'
                              : 'Pick day'}
                        </span>
                      </button>

                      {/* Optional per-worker Abteilung & Time customization when checked */}
                      {checked && (
                        <div className="mm-kw-staff-override">
                          <div className="mm-kw-override-field">
                            <span className="mm-kw-override-label">
                              {lang === 'de' ? 'Abteilung:' : 'Dept:'}
                            </span>
                            <AbteilungPicker
                              compact
                              value={cfg.department}
                              onChange={(nextDept) => updateWorkerOverride(worker.id, { department: nextDept })}
                              selectedClient={client}
                              extraDepartments={settings.departments}
                              lang={lang}
                            />
                          </div>
                          <div className="mm-kw-override-times">
                            <TimePicker24
                              compact
                              value={cfg.startTime}
                              onChange={(nextStart) => updateWorkerOverride(worker.id, { startTime: nextStart })}
                              lang={lang}
                            />
                            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>–</span>
                            <TimePicker24
                              compact
                              value={cfg.endTimeApprox}
                              onChange={(nextEnd) => updateWorkerOverride(worker.id, { endTimeApprox: nextEnd })}
                              compareStartTime={cfg.startTime}
                              lang={lang}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* ==================== STEP 5: DIENSTPLAN SCHICKEN ==================== */}
        <div className="mm-kw-submit-bar">
          <label className="mm-kw-popup-toggle">
            <input
              type="checkbox"
              className="ui-checkbox"
              checked={sendPopup}
              onChange={(e) => setSendPopup(e.target.checked)}
            />
            <BellRing size={15} aria-hidden="true" />
            <span>
              {lang === 'de'
                ? 'Jeder gewählte Mitarbeiter erhält seinen persönlichen Dienstplan automatisch als Pflicht-Pop-Up'
                : 'Every selected worker automatically receives their personal schedule as a mandatory pop-up'}
            </span>
          </label>

          <button
            type="button"
            className="btn btn--orange btn--lg mm-kw-send-btn"
            disabled={selectedDates.length === 0 || selectedStaffIds.length === 0}
            onClick={handleDispatchDienstplan}
          >
            <Send size={16} aria-hidden="true" />
            {lang === 'de'
              ? `Dienstplan schicken (${selectedStaffIds.length} Mitarbeiter · ${selectedDates.length} ${selectedDates.length === 1 ? 'Tag' : 'Tage'})`
              : `Send Schedule (${selectedStaffIds.length} workers · ${selectedDates.length} ${selectedDates.length === 1 ? 'day' : 'days'})`}
          </button>
        </div>
      </div>
    </section>
  );
}
