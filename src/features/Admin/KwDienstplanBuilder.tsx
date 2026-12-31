import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LayoutGrid,
  List,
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
  getIsoWeekFromIso,
  groupCellsIntoKwRows,
  listKwWeeksForYear,
} from '../../lib/kwUtils';
import { findWorkerOverlap, type ShiftOverlapConflict } from '../../lib/shiftConflictUtils';
import {
  buildMonthGrid,
  formatMonthTitle,
  getTodayIso,
  getWeekdayLabels,
  groupShiftsByDate,
} from '../Calendar/calendarUtils';
import KundenPicker from '../../components/KundenPicker';
import StandortInput from '../../components/StandortInput';
import AbteilungPicker from '../../components/AbteilungPicker';
import MitarbeiterPicker from '../../components/MitarbeiterPicker';
import TimePicker24 from '../../components/TimePicker24';
import '../Calendar/CalendarView.css';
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
  onDraftShiftsChange?: (drafts: ShiftItem[], kw: { year: number; kw: number } | null) => void;
  saveActionRef?: React.MutableRefObject<(() => void) | null>;
  focusEditorRef?: React.MutableRefObject<(() => void) | null>;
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
  onDraftShiftsChange,
  saveActionRef,
  focusEditorRef,
  onCreateShift,
  onSendNotice,
}: KwDienstplanBuilderProps) {
  const step3Ref = useRef<HTMLDivElement>(null);
  // Default to next calendar week (or KW 01 of next year if at year boundary)
  const initialKw = useMemo(() => {
    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    return getIsoWeek(nextWeekDate);
  }, []);

  const [kwYear, setKwYear] = useState<number>(initialKw.year);
  const [selectedKw, setSelectedKw] = useState<number>(initialKw.kw);
  const [dateViewMode, setDateViewMode] = useState<'week' | 'calendar'>('week');
  const kwStripRef = useRef<HTMLDivElement>(null);

  const yearWeeks = useMemo(() => listKwWeeksForYear(kwYear), [kwYear]);
  const activeWeek = useMemo(() => {
    const maxKw = yearWeeks.length;
    const safeKw = Math.min(Math.max(1, selectedKw), maxKw);
    return buildKwWeek(kwYear, safeKw);
  }, [kwYear, selectedKw, yearWeeks.length]);

  const todayIso = useMemo(() => getTodayIso(), []);
  const [calYear, setCalYear] = useState<number>(() => Number(activeWeek.dates[3].slice(0, 4)));
  const [calMonth, setCalMonth] = useState<number>(() => Number(activeWeek.dates[3].slice(5, 7)) - 1);

  // Selected days inside the chosen KW / green M&M Kalender (default: Monday selected)
  const [selectedDates, setSelectedDates] = useState<string[]>(() => [activeWeek.dates[0]]);

  const selectKwWeek = (nextYear: number, nextKw: number, selectAllWeek = false) => {
    const clampedKw = Math.min(Math.max(1, nextKw), listKwWeeksForYear(nextYear).length);
    const wk = buildKwWeek(nextYear, clampedKw);
    setKwYear(nextYear);
    setSelectedKw(clampedKw);
    // Align month calendar to that KW's Thursday month
    setCalYear(Number(wk.dates[3].slice(0, 4)));
    setCalMonth(Number(wk.dates[3].slice(5, 7)) - 1);
    setSelectedDates(selectAllWeek ? [...wk.dates] : [wk.dates[0]]);
  };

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
    workerLines: string[];
    shiftCount: number;
  } | null>(null);
  const [sendConflictWarning, setSendConflictWarning] = useState<ShiftOverlapConflict[] | null>(null);

  // Clear quiet send-conflict message automatically whenever selection/dates/times change
  useEffect(() => {
    setSendConflictWarning(null);
  }, [selectedStaffIds, selectedDates, startTime, endTimeApprox, workerOverrides]);

  const venueAbteilungen = useMemo(
    () => getAbteilungenForKunde(client, settings.departments).venueSpecific,
    [client, settings.departments]
  );

  // Availability lookup across ALL weeks so both Week view and Month Kalender view show live availability
  const availDatesByUser = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const p of availabilityPlans) {
      let set = map.get(p.userId);
      if (!set) {
        set = new Set<string>();
        map.set(p.userId, set);
      }
      for (const d of p.availableDates) set.add(d);
    }
    return map;
  }, [availabilityPlans]);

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
    const set = availDatesByUser.get(userId);
    return Boolean(set && set.has(iso));
  };

  // Monthly green M&M Kalender rows grouped by ISO KW (KW 01, KW 02, KW 53 ...)
  const shiftsByDate = useMemo(() => groupShiftsByDate(shifts), [shifts]);
  const monthWeekRows = useMemo(
    () => groupCellsIntoKwRows(buildMonthGrid(calYear, calMonth, todayIso)),
    [calYear, calMonth, todayIso]
  );
  const monthTitle = useMemo(() => formatMonthTitle(calYear, calMonth, lang), [calYear, calMonth, lang]);
  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);
  const monthPrefix = `${String(calYear).padStart(4, '0')}-${String(calMonth + 1).padStart(2, '0')}`;
  const monthShiftCount = useMemo(
    () => shifts.filter((s) => s.date.startsWith(monthPrefix)).length,
    [shifts, monthPrefix]
  );

  const goPrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const goTodayMonth = () => {
    const [y, m] = todayIso.split('-').map(Number);
    setCalYear(y);
    setCalMonth(m - 1);
  };

  const toggleWholeKwRow = (rowYear: number, rowKw: number, rowIsos: string[]) => {
    setKwYear(rowYear);
    setSelectedKw(rowKw);
    setSelectedDates((prev) => {
      const allPresent = rowIsos.every((iso) => prev.includes(iso));
      if (allPresent) {
        return prev.filter((iso) => !rowIsos.includes(iso));
      }
      const next = new Set([...prev, ...rowIsos]);
      return Array.from(next).sort();
    });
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
    // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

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

  const workerStaff = useMemo(
    () => activeStaff.filter((u) => u.role !== 'admin'),
    [activeStaff]
  );

  // Filtered scrollable staff list (sorted: selected & available first, then alphabetical)
  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return workerStaff
      .filter((u) => {
        if (staffFilter === 'selected' && !selectedStaffIds.includes(u.id)) return false;
        if (staffFilter === 'available' && availableMatchCount(u.id) === 0) return false;
        if (!q) return true;
        // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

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
  }, [workerStaff, staffSearch, staffFilter, selectedStaffIds, selectedDates, availDatesByUser]);

  const availableStaffCount = useMemo(
    () => workerStaff.filter((u) => availableMatchCount(u.id) > 0).length,
    [workerStaff, selectedDates, availDatesByUser]
  );

  // Check time-overlap conflict for any worker against existing shifts (using that worker's effective Ab/Bis!)
  const getWorkerFirstConflict = (userId: string): ShiftOverlapConflict | null => {
    if (selectedDates.length === 0) return null;
    const cfg = getWorkerConfig(userId);
    for (const date of selectedDates) {
      const hit = findWorkerOverlap(
        userId,
        { date, startTime: cfg.startTime, endTimeApprox: cfg.endTimeApprox },
        shifts
      );
      if (hit) {
        return {
          workerId: userId,
          date,
          proposedStart: cfg.startTime,
          proposedEnd: cfg.endTimeApprox,
          existingShift: hit,
        };
      }
    }
    return null;
  };

  const getWorkerConflictLabel = (userId: string): string | null => {
    const c = getWorkerFirstConflict(userId);
    if (!c) return null;
    return `${c.existingShift.startTime}–${c.existingShift.endTimeApprox} ${c.existingShift.client}`;
  };

  // All conflicts among currently selected workers (blocks saving until hours are adjusted or worker unchecked)
  const selectedConflicts = useMemo(() => {
    const list: ShiftOverlapConflict[] = [];
    for (const uid of selectedStaffIds) {
      const cfg = getWorkerConfig(uid);
      for (const date of selectedDates) {
        const hit = findWorkerOverlap(
          uid,
          { date, startTime: cfg.startTime, endTimeApprox: cfg.endTimeApprox },
          shifts
        );
        if (hit) {
          list.push({
            workerId: uid,
            date,
            proposedStart: cfg.startTime,
            proposedEnd: cfg.endTimeApprox,
            existingShift: hit,
          });
        }
      }
    }
    return list;
  }, [selectedStaffIds, selectedDates, shifts, workerOverrides, startTime, endTimeApprox, abteilung]);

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

  // Live unsaved draft preview shifts — updates IMMEDIATELY as days, hours, client, dept, or staff change!
  const draftPreviewShifts = useMemo<ShiftItem[]>(() => {
    if (selectedDates.length === 0 || selectedStaffIds.length === 0) return [];
    const cleanClient = client.trim() || 'M&M Catering';
    const cleanLocation = location.trim() || 'Marktstraße 5, 2331 Vösendorf';
    const chosenWorkers = activeStaff.filter((u) => selectedStaffIds.includes(u.id));
    if (chosenWorkers.length === 0) return [];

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

    for (const date of [...selectedDates].sort()) {
      for (const worker of chosenWorkers) {
        const cfg = workerOverrides[worker.id] || {
          department: abteilung,
          startTime,
          endTimeApprox,
        };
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

    const result: ShiftItem[] = [];
    let idx = 0;
    for (const grp of groupMap.values()) {
      const grpKw = getIsoWeekFromIso(grp.date);
      result.push({
        id: `draft-kw-${idx}-${grp.date}-${grp.startTime}`,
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
        notes: notes.trim() ? `${grpKw.label} · ${notes.trim()}` : `${grpKw.label} · ${grp.department}`,
        updatedAt: 'draft',
      });
      idx += 1;
    }
    return result;
  }, [
    selectedDates,
    selectedStaffIds,
    client,
    location,
    company,
    abteilung,
    startTime,
    endTimeApprox,
    workerOverrides,
    activeStaff,
    me,
    dressCode,
    notes,
  ]);

  const draftPreviewByDate = useMemo(() => {
    const map: Record<string, ShiftItem[]> = {};
    for (const s of draftPreviewShifts) {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    }
    return map;
  }, [draftPreviewShifts]);

  const onDraftChangeRef = useRef(onDraftShiftsChange);
  onDraftChangeRef.current = onDraftShiftsChange;

  // Push live draft preview immediately to Aktuelle Einteilung above
  useEffect(() => {
    const cb = onDraftChangeRef.current;
    if (!cb) return;
    if (draftPreviewShifts.length === 0) {
      cb([], null);
      return;
    }
    const firstKw = getIsoWeekFromIso(draftPreviewShifts[0].date);
    cb(draftPreviewShifts, { year: firstKw.year, kw: firstKw.kw });
  }, [draftPreviewShifts]);

  useEffect(() => {
    return () => {
      onDraftChangeRef.current?.([], null);
    };
  }, []);

  const handleResetOrChangePlan = useCallback(() => {
    step3Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const handleDispatchDienstplan = () => {
    const cleanClient = client.trim() || 'M&M Catering';
    const cleanLocation = location.trim() || 'Marktstraße 5, 2331 Vösendorf';
    if (selectedDates.length === 0 || selectedStaffIds.length === 0) return;
    if (selectedConflicts.length > 0) {
      setSendConflictWarning(selectedConflicts);
      return;
    }
    setSendConflictWarning(null);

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
      const grpKw = getIsoWeekFromIso(grp.date);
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
            ? `${grpKw.label} · ${notes.trim()}`
            : `${grpKw.label} · ${grp.department}`,
        },
        false
      );
      createdShiftCount += 1;
    }

    // 2. Automatically deliver EACH chosen Mitarbeiter their own personal Dienstplan notification
    const sortedDates = [...selectedDates].sort();
    const uniqueKwLabels = Array.from(new Set(sortedDates.map((d) => getIsoWeekFromIso(d).label)));
    const kwSummary = uniqueKwLabels.join(', ');
    const daySummaryDe = sortedDates.map((d) => formatShortDate(d, 'de')).join(', ');
    const daySummaryEn = sortedDates.map((d) => formatShortDate(d, 'en')).join(', ');

    for (const worker of chosenWorkers) {
      const cfg = getWorkerConfig(worker.id);
      const dept = cfg.department.trim() || abteilung || 'Service';
      onSendNotice({
        company,
        title:
          lang === 'de'
            ? `Dein Dienstplan ${kwSummary}: ${cleanClient} (${dept})`
            : `Your Schedule ${kwSummary}: ${cleanClient} (${dept})`,
        body:
          lang === 'de'
            ? `Hallo ${worker.firstName}, dein Dienstplan für ${kwSummary} wurde eingeteilt: ${daySummaryDe} · ${cfg.startTime}–${cfg.endTimeApprox} Uhr · Abteilung: ${dept} · Ort: ${cleanLocation}.${notes.trim() ? ` Hinweis: ${notes.trim()}` : ''}`
            : `Hello ${worker.firstName}, your schedule for ${kwSummary} is ready: ${daySummaryEn} · ${cfg.startTime}–${cfg.endTimeApprox} · Department: ${dept} · Location: ${cleanLocation}.${notes.trim() ? ` Note: ${notes.trim()}` : ''}`,
        type: 'shift_change',
        mandatoryPopup: sendPopup,
        targetScope: 'staff',
        targetUserIds: [worker.id],
      });
    }

    setDispatchSummary({
      kwLabel: kwSummary,
      workerLines: chosenWorkers.map((w) => {
        const cfg = getWorkerConfig(w.id);
        const dept = cfg.department.trim() || abteilung || 'Service';
        return `${fullName(w)} (${dept} · ${cfg.startTime}–${cfg.endTimeApprox})`;
      }),
      shiftCount: createdShiftCount,
    });
    setSelectedStaffIds([]);
    setWorkerOverrides({});
  };

  // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

  return (
    <section className="card card--accent-orange mm-kw-builder">
      {/* ==================== STEP 1: KALENDERWOCHE (KW 01, KW 02, KW 03 ...) ==================== */}
      <div className="ui-card-head mm-kw-head">
        <div>
          <h2 className="ui-section-title">
            {`KW Dienstplan · ${activeWeek.label} (${activeWeek.year})`}
          </h2>
          <span className="ui-caption">
            {formatShortDate(activeWeek.startIso, lang)} – {formatShortDate(activeWeek.endIso, lang)}
          </span>
        </div>

        <div className="mm-kw-year-bar">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => selectKwWeek(kwYear - 1, selectedKw)}
            aria-label={lang === 'de' ? 'Vorheriges Jahr' : 'Previous year'}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="mm-kw-year-pill">{kwYear}</span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => selectKwWeek(kwYear + 1, selectedKw)}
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
                  ? `Dienstplan ${dispatchSummary.kwLabel} automatisch an ${dispatchSummary.workerLines.length} Mitarbeiter geschickt!`
                  : `Schedule ${dispatchSummary.kwLabel} automatically sent to ${dispatchSummary.workerLines.length} workers!`}
              </strong>
              <div style={{ fontSize: 12.5, marginTop: 3, fontWeight: 500 }}>
                {dispatchSummary.workerLines.join(' · ')}
              </div>
            </div>
          </div>
        )}

        {/* Horizontal Scrollable KW 01, KW 02, KW 03 ... Strip */}
        <div className="mm-kw-section">
          <div className="mm-kw-section-label">
            <CalendarDays size={15} aria-hidden="true" />
            <span>{lang === 'de' ? '1. Kalenderwoche' : '1. Calendar Week'}</span>
          </div>
          <div ref={kwStripRef} className="mm-kw-strip" role="listbox" aria-label="Kalenderwochen">
            {yearWeeks.map((wk) => {
              const active = wk.kw === activeWeek.kw && wk.year === activeWeek.year;
              // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

  return (
                <button
                  key={`${wk.year}-${wk.kw}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`mm-kw-pill ${active ? 'is-active' : ''}`}
                  onClick={() => selectKwWeek(wk.year, wk.kw)}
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

        {/* Step 2: Week Days OR Green M&M Kalender (Monat + KW 01, KW 02, ...) */}
        <div className="mm-kw-section">
          <div className="mm-kw-days-top">
            <span className="mm-kw-section-label">
              {lang === 'de'
                ? `2. Tage · ${activeWeek.label} (${selectedDates.length})`
                : `2. Days · ${activeWeek.label} (${selectedDates.length})`}
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`mm-kw-cal-toggle-btn ${dateViewMode === 'calendar' ? 'is-active' : ''}`}
                aria-pressed={dateViewMode === 'calendar'}
                onClick={() => {
                  if (dateViewMode === 'week') {
                    setCalYear(Number(activeWeek.dates[3].slice(0, 4)));
                    setCalMonth(Number(activeWeek.dates[3].slice(5, 7)) - 1);
                    setDateViewMode('calendar');
                  } else {
                    setDateViewMode('week');
                  }
                }}
              >
                {dateViewMode === 'calendar' ? (
                  <>
                    <List size={14} aria-hidden="true" />
                    {lang === 'de' ? 'Wochen-Ansicht' : 'Week View'}
                  </>
                ) : (
                  <>
                    <LayoutGrid size={14} aria-hidden="true" />
                    {lang === 'de' ? 'M&M Kalender (KW)' : 'M&M Calendar (KW)'}
                  </>
                )}
              </button>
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

          {dateViewMode === 'week' ? (
            <div className="mm-kw-days-grid">
              {activeWeek.dates.map((iso, idx) => {
                const checked = selectedDates.includes(iso);
                const availCount = activeStaff.filter((u) => isStaffAvailableOnDate(u.id, iso)).length;
                const weekday = lang === 'de' ? WEEKDAY_LABELS_DE[idx] : WEEKDAY_LABELS_EN[idx];
                const dayShifts = shiftsByDate[iso] ?? [];
                // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

  return (
                  <button
                    key={iso}
                    type="button"
                    className={`mm-kw-day-card ${checked ? 'is-selected' : ''}`}
                    aria-pressed={checked}
                    onClick={() => toggleDate(iso)}
                  >
                    <span className="mm-kw-day-wd">{weekday}</span>
                    <strong className="mm-kw-day-date">
                      {formatShortDate(iso, lang).replace(/^[A-Za-z]+\.,?\s*/, '')}
                    </strong>
                    <span className={`mm-kw-day-avail ${availCount > 0 ? 'has-avail' : ''}`}>
                      {availCount > 0
                        ? `${availCount} ${lang === 'de' ? 'verfügbar' : 'avail.'}`
                        : lang === 'de'
                          ? 'offen'
                          : 'open'}
                      {dayShifts.length > 0 ? ` · ${dayShifts.length} ${lang === 'de' ? 'geplant' : 'plan.'}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mm-cal-card mm-kw-month-cal" aria-label="M&M Kalender">
              <div className="mm-cal-head">
                <div className="mm-cal-title-wrap">
                  <span className="mm-cal-icon-box" aria-hidden="true">
                    <CalendarDays size={17} />
                  </span>
                  <div>
                    <h3 className="mm-cal-title">M&amp;M Kalender</h3>
                    <span className="mm-cal-subtitle">
                      {monthShiftCount}{' '}
                      {lang === 'de' ? 'Dienste im Monat · Tage oder KW anklicken' : 'shifts this month · click days or KW'}
                    </span>
                  </div>
                </div>

                <div className="mm-cal-controls">
                  <button
                    type="button"
                    className="mm-cal-nav-btn"
                    onClick={goPrevMonth}
                    aria-label={lang === 'de' ? 'Vorheriger Monat' : 'Previous month'}
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                  <span className="mm-cal-month-label">{monthTitle}</span>
                  <button
                    type="button"
                    className="mm-cal-nav-btn"
                    onClick={goNextMonth}
                    aria-label={lang === 'de' ? 'Nächster Monat' : 'Next month'}
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="mm-cal-nav-btn" onClick={goTodayMonth}>
                    {lang === 'de' ? 'Heute' : 'Today'}
                  </button>
                </div>
              </div>

              <div className="mm-cal-weekdays mm-cal-weekdays--kw" role="row">
                <div className="mm-cal-weekday mm-cal-weekday--kw" role="columnheader">
                  KW
                </div>
                {weekdays.map((day) => (
                  <div key={day} className="mm-cal-weekday" role="columnheader">
                    {day}
                  </div>
                ))}
              </div>

              <div className="mm-cal-grid mm-cal-grid--kw" role="grid" aria-label={monthTitle}>
                {monthWeekRows.map((row) => {
                  const rowIsos = row.days.map((d) => d.isoDate);
                  const isActiveRow = row.year === activeWeek.year && row.kw === activeWeek.kw;
                  const allRowSelected = rowIsos.every((iso) => selectedDates.includes(iso));
                  // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

  return (
                    <div key={`${row.year}-${row.kw}`} className="mm-cal-kw-row-fragment">
                      <button
                        type="button"
                        className={`mm-cal-kw-badge ${isActiveRow ? 'is-active' : ''} ${allRowSelected ? 'is-selected' : ''}`}
                        title={
                          lang === 'de'
                            ? `${row.label} (${row.year}) komplett auswählen / abwählen`
                            : `Toggle all 7 days of ${row.label} (${row.year})`
                        }
                        onClick={() => toggleWholeKwRow(row.year, row.kw, rowIsos)}
                      >
                        <span>{row.label}</span>
                      </button>

                      {row.days.map((cell) => {
                        const checked = selectedDates.includes(cell.isoDate);
                        const dayShifts = shiftsByDate[cell.isoDate] ?? [];
                        const availCount = activeStaff.filter((u) => isStaffAvailableOnDate(u.id, cell.isoDate)).length;
                        const classes = [
                          'mm-cal-cell',
                          'mm-kw-cal-cell',
                          !cell.inCurrentMonth ? 'is-outside' : '',
                          cell.isToday ? 'is-today' : '',
                          checked ? 'is-picked' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');

                        // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

  return (
                          <button
                            key={cell.isoDate}
                            type="button"
                            className={classes}
                            aria-pressed={checked}
                            onClick={() => {
                              const cellKw = getIsoWeekFromIso(cell.isoDate);
                              setKwYear(cellKw.year);
                              setSelectedKw(cellKw.kw);
                              toggleDate(cell.isoDate);
                            }}
                          >
                            <div className="mm-cal-cell-top">
                              <span className="mm-cal-day-num">{cell.dayNumber}</span>
                              {checked ? (
                                <span className="mm-kw-cal-check" aria-hidden="true">
                                  <Check size={10} strokeWidth={3} />
                                </span>
                              ) : availCount > 0 ? (
                                <span className="mm-kw-cal-avail-dot" title={`${availCount} verfügbar`}>
                                  {availCount}
                                </span>
                              ) : null}
                            </div>

                            {(dayShifts.length > 0 || (draftPreviewByDate[cell.isoDate]?.length ?? 0) > 0) && (
                              <div className="mm-cal-shifts">
                                {(draftPreviewByDate[cell.isoDate] ?? []).map((ds) => {
                                  const wNames = ds.assignedStaffIds
                                    .map((id) => activeStaff.find((u) => u.id === id)?.firstName)
                                    .filter(Boolean)
                                    .join(', ');
                                  return (
                                    <div
                                      key={ds.id}
                                      className="mm-cal-shift-pill mm-cal-shift-pill--draft"
                                      title={`${lang === 'de' ? 'Vorschau' : 'Draft'}: ${ds.startTime}–${ds.endTimeApprox} · ${ds.client} (${ds.department}) · ${wNames}`}
                                    >
                                      <span className="mm-cal-shift-time">
                                        {ds.startTime}–{ds.endTimeApprox}
                                      </span>
                                      <span className="mm-cal-shift-client">
                                        {ds.client} · {ds.department}
                                        {wNames ? ` (${wNames})` : ''}
                                      </span>
                                    </div>
                                  );
                                })}
                                {dayShifts.slice(0, 2).map((s) => (
                                  <div
                                    key={s.id}
                                    className={`mm-cal-shift-pill mm-cal-shift-pill--${s.company ?? 'catering'} is-mine`}
                                    title={`${s.startTime}–${s.endTimeApprox} · ${s.client} (${s.department})`}
                                  >
                                    <span className="mm-cal-shift-time">{s.startTime}</span>
                                    <span className="mm-cal-shift-client">
                                      {s.client} · {s.department}
                                    </span>
                                  </div>
                                ))}
                                {dayShifts.length > 2 && (
                                  <span className="mm-kw-cal-more">+{dayShifts.length - 2}</span>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              <div className="mm-cal-footer">
                <div className="mm-cal-legend">
                  <span className="mm-cal-legend-item">
                    <span className="mm-cal-legend-swatch" style={{ background: '#166534' }} />
                    {lang === 'de' ? 'Gewählter Tag / Geplanter Dienst' : 'Selected Day / Scheduled Shift'}
                  </span>
                  <span className="mm-cal-legend-item">
                    <span className="mm-cal-legend-swatch" style={{ background: '#22c55e' }} />
                    {lang === 'de' ? 'Zahl = Verfügbare Mitarbeiter' : 'Number = Available Staff'}
                  </span>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#166534' }}>
                  {lang === 'de'
                    ? `${selectedDates.length} ${selectedDates.length === 1 ? 'Tag' : 'Tage'} ausgewählt`
                    : `${selectedDates.length} ${selectedDates.length === 1 ? 'day' : 'days'} selected`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* ==================== STEP 3: FIRMA, KUNDE, ADRESSE & ABTEILUNG ==================== */}
        <div ref={step3Ref} className="mm-kw-section">
          <div className="mm-kw-section-label">
            <span>
              {lang === 'de'
                ? '3. Kunde, Ort, Abteilung & Zeit'
                : '3. Client, Location, Dept & Time'}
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

            <div className="mm-auth-field">
              <label>
                {lang === 'de'
                  ? `Mitarbeiter wählen (${selectedStaffIds.length})`
                  : `Select Staff (${selectedStaffIds.length})`}
              </label>
              <MitarbeiterPicker
                staff={workerStaff}
                selectedIds={selectedStaffIds}
                onToggle={toggleWorker}
                onSelectIds={setSelectedStaffIds}
                getAvailableMatchCount={availableMatchCount}
                getConflictLabel={getWorkerConflictLabel}
                selectedDateCount={selectedDates.length}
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
                // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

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
                  ? `4. Mitarbeiter (${selectedStaffIds.length})`
                  : `4. Staff (${selectedStaffIds.length})`}
              </span>
            </div>

            <div className="mm-kw-staff-quick">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() =>
                  setSelectedStaffIds(
                    workerStaff.filter((u) => availableMatchCount(u.id) > 0).map((u) => u.id)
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
                onClick={() => setSelectedStaffIds(workerStaff.map((u) => u.id))}
              >
                {lang === 'de' ? `Alle (${workerStaff.length})` : `All (${workerStaff.length})`}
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
                  {lang === 'de' ? 'Alle' : 'All'} ({workerStaff.length})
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
                  const conflict = getWorkerFirstConflict(worker.id);

                  // Expose Save & Change actions to Aktuelle Einteilung's live preview bar
  const dispatchRef = useRef(handleDispatchDienstplan);
  dispatchRef.current = handleDispatchDienstplan;
  useEffect(() => {
    if (saveActionRef) {
      saveActionRef.current = () => dispatchRef.current();
    }
    if (focusEditorRef) {
      focusEditorRef.current = () => handleResetOrChangePlan();
    }
    return () => {
      if (saveActionRef) saveActionRef.current = null;
      if (focusEditorRef) focusEditorRef.current = null;
    };
  }, [saveActionRef, focusEditorRef, handleResetOrChangePlan]);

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

                        <span className="mm-kw-staff-badges">
                          {conflict && (
                            <span
                              className="mm-kw-booked-tag"
                              title={`${formatShortDate(conflict.date, lang)} · ${conflict.existingShift.startTime}–${conflict.existingShift.endTimeApprox} · ${conflict.existingShift.client}`}
                            >
                              {lang === 'de' ? 'Gebucht' : 'Booked'}: {conflict.existingShift.startTime}–{conflict.existingShift.endTimeApprox}
                            </span>
                          )}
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
        {sendConflictWarning && sendConflictWarning.length > 0 && (
          <div className="ui-alert ui-alert--warning" role="alert">
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ fontSize: 12.5 }}>
              <strong>
                {lang === 'de'
                  ? 'Gleiche Uhrzeit bereits gebucht:'
                  : 'Same hours already booked:'}
              </strong>{' '}
              {sendConflictWarning
                .slice(0, 4)
                .map((c) => {
                  const u = workerStaff.find((w) => w.id === c.workerId);
                  return `${u ? fullName(u) : c.workerId} (${formatShortDate(c.date, lang)} ${c.existingShift.startTime}–${c.existingShift.endTimeApprox} ${c.existingShift.client})`;
                })
                .join(' · ')}
            </div>
          </div>
        )}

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
                ? 'Pflicht-Pop-Up an Mitarbeiter senden'
                : 'Send mandatory pop-up to staff'}
            </span>
          </label>

          <div className="mm-kw-submit-actions">
            {draftPreviewShifts.length > 0 && (
              <button
                type="button"
                className="btn btn--secondary btn--lg"
                onClick={handleResetOrChangePlan}
              >
                <Edit3 size={15} aria-hidden="true" />
                {lang === 'de' ? 'Plan ändern' : 'Change Plan'}
              </button>
            )}

            <button
              type="button"
              className="btn btn--orange btn--lg mm-kw-send-btn"
              disabled={selectedDates.length === 0 || selectedStaffIds.length === 0}
              onClick={handleDispatchDienstplan}
            >
              <Send size={16} aria-hidden="true" />
              {lang === 'de'
                ? `Plan speichern (${selectedStaffIds.length} Mitarbeiter · ${selectedDates.length} ${selectedDates.length === 1 ? 'Tag' : 'Tage'})`
                : `Save Plan (${selectedStaffIds.length} workers · ${selectedDates.length} ${selectedDates.length === 1 ? 'day' : 'days'})`}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
