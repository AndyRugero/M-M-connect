import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  FileText,
  Plus,
  Trash2,
  UserCheck,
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
  type VacationRequest,
  type WeeklyAvailabilityPlan,
} from '../../types/mmTypes';
import { CompanyBadge } from '../../components/MmBrand';
import { buildGoogleMapsSearchUrl } from '../../components/LocationMapEmbed';
import AbteilungPicker from '../../components/AbteilungPicker';
import KundenPicker from '../../components/KundenPicker';
import MitarbeiterPicker from '../../components/MitarbeiterPicker';
import StandortInput from '../../components/StandortInput';
import TimePicker24, { isNextDayTime } from '../../components/TimePicker24';
import { getAbteilungenForKunde } from '../../data/kundenList';
import { localizeDepartment, t } from '../../lib/i18n';
import { openCateringDayPdf, openWorkerSchedulePdf } from '../../lib/pdfExport';
import { SHIFT_TIME_PRESETS, findWorkerOverlap, suggestNextShiftSlot } from '../../lib/shiftConflictUtils';
import { getNextWeekPlanningWindow } from '../Availability/availabilityUtils';
import AktuelleEinteilungTable, { type QuickAddShiftSeed } from './AktuelleEinteilungTable';
import KwDienstplanBuilder, { type AutoSaveBatchInfo } from './KwDienstplanBuilder';
import MitarbeiterVerfuegbarkeitPanel from './MitarbeiterVerfuegbarkeitPanel';

type PlannerMode = 'kw_plan' | 'availability' | 'single_worker' | 'catering_day';

const SPECIAL_TASK_PRESETS = [
  'Fahrer',
  'Aufbau',
  'Abbau',
  'Aufbau & Abbau',
  'Teamleitung',
  'Bar / Getränke',
  'Buffet-Betreuung',
] as const;

interface WorkerDayDraft {
  date: string;
  company: MmCompanyId;
  department: string;
  specialTask: string;
  startTime: string;
  endTimeApprox: string;
  client: string;
  location: string;
  contactPerson: string;
  contactPhone: string;
  dressCode: string;
  notes: string;
}

interface CateringWorkerAssignment {
  userId: string;
  department: string;
  specialTask: string;
  startTime: string;
  endTimeApprox: string;
}

interface SpecialTaskEntry {
  id: string;
  task: string;
  workerIds: string[];
  detail: string;
}

interface QuickAddShiftDraft {
  date: string;
  company: MmCompanyId;
  client: string;
  location: string;
  department: string;
  startTime: string;
  endTimeApprox: string;
  assignedStaffIds: string[];
  dressCode: string;
  notes: string;
  isSameDaySecondShift: boolean;
}

interface ShiftPlannerSectionProps {
  me: StaffUser;
  lang: AppLanguage;
  staff: StaffUser[];
  shifts: ShiftItem[];
  vacations: VacationRequest[];
  availabilityPlans: WeeklyAvailabilityPlan[];
  settings: CompanySettings;
  onCreateShift: (shift: Omit<ShiftItem, 'id' | 'updatedAt'>, notifyTeam: boolean) => string | void;
  onUpdateShift: (shiftId: string, patch: Partial<ShiftItem>) => void;
  onDeleteShift: (shiftId: string) => void;
  onSendNotice: (notice: {
    company?: MmCompanyId;
    title: string;
    body: string;
    type: NoticeType;
    mandatoryPopup: boolean;
    targetScope?: NoticeTargetScope;
    targetUserIds?: string[];
    targetDepartments?: string[];
  }) => void;
}

const WEEKDAY_NAMES_DE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const WEEKDAY_NAMES_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export default function ShiftPlannerSection({
  me,
  lang,
  staff,
  shifts,
  vacations,
  availabilityPlans,
  settings,
  onCreateShift,
  onUpdateShift,
  onDeleteShift,
  onSendNotice,
}: ShiftPlannerSectionProps) {
  const activeStaff = useMemo(() => staff.filter((u) => u.isActive), [staff]);
  const baseWindow = useMemo(() => getNextWeekPlanningWindow(new Date()), []);

  const [mode, setMode] = useState<PlannerMode>('kw_plan');
  const [toast, setToast] = useState<string | null>(null);
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const kwPlannerRef = useRef<HTMLDivElement>(null);
  const kwPushNotifyRef = useRef<(() => void) | null>(null);
  const kwNewSlotRef = useRef<(() => void) | null>(null);
  const kwAddSecondShiftRef = useRef<(() => void) | null>(null);
  const kwFocusEditorRef = useRef<(() => void) | null>(null);
  const [autoSaveInfo, setAutoSaveInfo] = useState<AutoSaveBatchInfo | null>(null);

  const handleAutoSaveChange = useCallback((info: AutoSaveBatchInfo | null) => {
    setAutoSaveInfo(info);
  }, []);

  // ==================== MODE 1: SINGLE WORKER BY CALENDAR DAYS ====================
  const [weekOffset, setWeekOffset] = useState(0);
  const weekStartIso = useMemo(
    () => addDaysIso(baseWindow.weekStartIso, weekOffset * 7),
    [baseWindow.weekStartIso, weekOffset]
  );
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStartIso, i)),
    [weekStartIso]
  );
  const weekEndIso = weekDates[6];

  const defaultWorker = activeStaff.find((u) => u.role === 'staff') ?? activeStaff[0] ?? me;
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(defaultWorker.id);
  const selectedWorker = activeStaff.find((u) => u.id === selectedWorkerId) ?? defaultWorker;

  // Defaults applied when clicking a day button for the selected worker
  const [workerDefCompany, setWorkerDefCompany] = useState<MmCompanyId>('catering');
  const [workerDefClient, setWorkerDefClient] = useState('');
  const [workerDefLocation, setWorkerDefLocation] = useState('Marktstraße 5, 2331 Vösendorf');
  const [workerDefStart, setWorkerDefStart] = useState('14:30');
  const [workerDefEnd, setWorkerDefEnd] = useState('23:30');
  const [workerDefContact, setWorkerDefContact] = useState(fullName(me));
  const [workerDefPhone, setWorkerDefPhone] = useState(me.phone || '+43 676 9781869');
  const [workerDefDress, setWorkerDefDress] = useState(settings.dressCodeTemplates[0] || '');
  const [workerNotify, setWorkerNotify] = useState(true);
  const [workerWarningNote, setWorkerWarningNote] = useState('');
  const [allowUnmarkedDays, setAllowUnmarkedDays] = useState(false);

  const [workerDayDrafts, setWorkerDayDrafts] = useState<Record<string, WorkerDayDraft>>({});

  // ==================== MODE 2: CATERING DAY / EVENT ROSTER ====================
  const [cateringDate, setCateringDate] = useState<string>(baseWindow.weekDates[5] || '2027-01-02');
  const [cateringCompany, setCateringCompany] = useState<MmCompanyId>('catering');
  const [cateringClient, setCateringClient] = useState('');
  const [cateringLocation, setCateringLocation] = useState('Marktstraße 5, 2331 Vösendorf');
  const [cateringContact, setCateringContact] = useState(fullName(me));
  const [cateringPhone, setCateringPhone] = useState(me.phone || '+43 676 9781869');
  const [cateringDress, setCateringDress] = useState(settings.dressCodeTemplates[0] || '');
  const [cateringNotes, setCateringNotes] = useState('');
  const [cateringWarningNote, setCateringWarningNote] = useState('');
  const [cateringSpecialTasks, setCateringSpecialTasks] = useState<SpecialTaskEntry[]>([]);
  const [newTaskType, setNewTaskType] = useState<string>('Fahrer');
  const [newTaskCustom, setNewTaskCustom] = useState('');
  const [newTaskDetail, setNewTaskDetail] = useState('');
  const [newTaskWorkerIds, setNewTaskWorkerIds] = useState<string[]>([]);
  const [cateringNotify, setCateringNotify] = useState(true);
  const [cateringRoster, setCateringRoster] = useState<CateringWorkerAssignment[]>([]);

  // Quick edit existing shift & Quick-add same-day shift modal state
  const [editingShift, setEditingShift] = useState<ShiftItem | null>(null);
  const [quickAddShift, setQuickAddShift] = useState<QuickAddShiftDraft | null>(null);

  const openQuickAddShift = useCallback(
    (seed: QuickAddShiftSeed) => {
      setQuickAddShift({
        date: seed.date,
        company: seed.company,
        client: seed.client,
        location: seed.location,
        department: seed.department,
        startTime: seed.startTime,
        endTimeApprox: seed.endTimeApprox,
        assignedStaffIds: [...seed.assignedStaffIds],
        dressCode: settings.dressCodeTemplates[0] || '',
        notes: '',
        isSameDaySecondShift: seed.isSameDaySecondShift,
      });
    },
    [settings.dressCodeTemplates]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const isOnApprovedVacation = (userId: string, isoDate: string): boolean =>
    vacations.some(
      (v) => v.userId === userId && v.status === 'approved' && isoDate >= v.startDate && isoDate <= v.endDate
    );

  const isWorkerAvailableOnDate = (userId: string, isoDate: string): boolean =>
    availabilityPlans.some((p) => p.userId === userId && p.availableDates.includes(isoDate));

  const getWorkerWeekPlan = (userId: string): WeeklyAvailabilityPlan | undefined =>
    availabilityPlans.find((p) => p.userId === userId && p.weekStart === weekStartIso);

  const selectedWorkerPlan = getWorkerWeekPlan(selectedWorker.id);
  const workerSubmittedDatesCount = weekDates.filter((iso) => isWorkerAvailableOnDate(selectedWorker.id, iso)).length;
  const workerHasSubmittedAvailability = workerSubmittedDatesCount > 0;

  // Selected day drafts for the currently displayed week
  const activeWorkerDraftList = useMemo(
    () =>
      weekDates
        .map((iso) => workerDayDrafts[iso])
        .filter((item): item is WorkerDayDraft => Boolean(item)),
    [weekDates, workerDayDrafts]
  );

  const toggleWorkerDay = (isoDate: string) => {
    setWorkerDayDrafts((prev) => {
      if (prev[isoDate]) {
        const copy = { ...prev };
        delete copy[isoDate];
        return copy;
      }
      return {
        ...prev,
        [isoDate]: {
          date: isoDate,
          company: workerDefCompany,
          department: selectedWorker.departments[0] || settings.departments[0] || 'Service',
          specialTask: '',
          startTime: workerDefStart,
          endTimeApprox: workerDefEnd,
          client: workerDefClient || 'M&M Catering Event',
          location: workerDefLocation,
          contactPerson: workerDefContact,
          contactPhone: workerDefPhone,
          dressCode: workerDefDress,
          notes: '',
        },
      };
    });
  };

  const selectAllAvailableDaysForWorker = () => {
    const availDates = weekDates.filter((iso) => isWorkerAvailableOnDate(selectedWorker.id, iso));
    if (availDates.length === 0) return;
    setWorkerDayDrafts((prev) => {
      const next = { ...prev };
      for (const iso of availDates) {
        if (!next[iso]) {
          next[iso] = {
            date: iso,
            company: workerDefCompany,
            department: selectedWorker.departments[0] || settings.departments[0] || 'Service',
            specialTask: '',
            startTime: workerDefStart,
            endTimeApprox: workerDefEnd,
            client: workerDefClient || 'M&M Catering Event',
            location: workerDefLocation,
            contactPerson: workerDefContact,
            contactPhone: workerDefPhone,
            dressCode: workerDefDress,
            notes: '',
          };
        }
      }
      return next;
    });
  };

  const updateWorkerDayDraft = (isoDate: string, patch: Partial<WorkerDayDraft>) => {
    setWorkerDayDrafts((prev) => {
      const curr = prev[isoDate];
      if (!curr) return prev;
      return { ...prev, [isoDate]: { ...curr, ...patch } };
    });
  };

  const handleSaveWorkerSchedule = () => {
    if (activeWorkerDraftList.length === 0) return;
    setConflictAlert(null);

    // Block overlapping time slots for this worker (same day with DIFFERENT hours is allowed!)
    for (const d of activeWorkerDraftList) {
      const hit = findWorkerOverlap(
        selectedWorker.id,
        { date: d.date, startTime: d.startTime, endTimeApprox: d.endTimeApprox },
        shifts
      );
      if (hit) {
        setConflictAlert(
          lang === 'de'
            ? `Doppelbuchung blockiert: ${fullName(selectedWorker)} ist am ${formatShortDate(d.date, 'de')} bereits ${hit.startTime}–${hit.endTimeApprox} bei ${hit.client} eingeteilt. Wähle eine andere Uhrzeit.`
            : `Double-booking blocked: ${fullName(selectedWorker)} is already scheduled on ${formatShortDate(d.date, 'en')} ${hit.startTime}–${hit.endTimeApprox} at ${hit.client}. Choose different hours.`
        );
        return;
      }
    }

    const warningTrimmed = workerWarningNote.trim();
    for (const d of activeWorkerDraftList) {
      const noteParts = [
        d.specialTask ? `Aufgabe: ${d.specialTask}` : '',
        d.notes.trim(),
        warningTrimmed ? `⚠️ ${warningTrimmed}` : '',
      ].filter(Boolean);

      onCreateShift(
        {
          company: d.company,
          date: d.date,
          startTime: d.startTime,
          endTimeApprox: d.endTimeApprox,
          client: d.client.trim() || 'M&M Catering',
          location: d.location.trim() || 'Marktstraße 5, 2331 Vösendorf',
          mapsUrl: buildGoogleMapsSearchUrl(d.location.trim() || 'Marktstraße 5, 2331 Vösendorf'),
          contactPerson: d.contactPerson.trim(),
          contactPhone: d.contactPhone.trim(),
          dressCode: d.dressCode,
          department: d.department,
          specialTask: d.specialTask.trim() || undefined,
          warningNote: warningTrimmed || undefined,
          notes: noteParts.join(' · '),
          assignedStaffIds: [selectedWorker.id],
        },
        false
      );
    }

    if (workerNotify) {
      const summary = activeWorkerDraftList
        .map(
          (d) =>
            `${formatShortDate(d.date, lang)} (${d.startTime}–${d.endTimeApprox} · ${d.department}${d.specialTask ? ` / ${d.specialTask}` : ''})`
        )
        .join(', ');
      onSendNotice({
        company: activeWorkerDraftList[0].company,
        title:
          lang === 'de'
            ? `Neuer Dienstplan für ${fullName(selectedWorker)} (${activeWorkerDraftList.length} Tage)`
            : `New Shift Schedule for ${fullName(selectedWorker)} (${activeWorkerDraftList.length} days)`,
        body: warningTrimmed ? `${summary} · ⚠️ ${warningTrimmed}` : summary,
        type: 'shift_change',
        mandatoryPopup: true,
        targetScope: 'staff',
        targetUserIds: [selectedWorker.id],
      });
    }

    setWorkerDayDrafts({});
    setWorkerWarningNote('');
    showToast(
      lang === 'de'
        ? `${activeWorkerDraftList.length} Dienst(e) für ${fullName(selectedWorker)} gespeichert${workerNotify ? ' & Benachrichtigung gesendet' : ''}.`
        : `Saved ${activeWorkerDraftList.length} shift(s) for ${fullName(selectedWorker)}${workerNotify ? ' & sent alert notice' : ''}.`
    );
  };

  // ==================== MODE 2 HELPERS (CATERING DAY) ====================
  const sortedStaffForCateringDate = useMemo(() => {
    return [...activeStaff].sort((a, b) => {
      const aAvail = isWorkerAvailableOnDate(a.id, cateringDate) ? 0 : 1;
      const bAvail = isWorkerAvailableOnDate(b.id, cateringDate) ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;
      return fullName(a).localeCompare(fullName(b));
    });
  }, [activeStaff, cateringDate, availabilityPlans]);

  const toggleWorkerInCateringDay = (u: StaffUser) => {
    setCateringRoster((prev) => {
      if (prev.some((r) => r.userId === u.id)) {
        return prev.filter((r) => r.userId !== u.id);
      }
      return [
        ...prev,
        {
          userId: u.id,
          department: u.departments[0] || settings.departments[0] || 'Service',
          specialTask: '',
          startTime: '14:30',
          endTimeApprox: '23:30',
        },
      ];
    });
  };

  const updateCateringRow = (userId: string, patch: Partial<CateringWorkerAssignment>) => {
    setCateringRoster((prev) => prev.map((r) => (r.userId === userId ? { ...r, ...patch } : r)));
  };

  const handleAddSpecialTask = () => {
    const taskLabel = (newTaskType === '__custom__' ? newTaskCustom : newTaskType).trim();
    if (!taskLabel) return;
    setCateringSpecialTasks((prev) => [
      ...prev,
      {
        id: `tsk-${Date.now()}`,
        task: taskLabel,
        workerIds: [...newTaskWorkerIds],
        detail: newTaskDetail.trim(),
      },
    ]);
    setNewTaskCustom('');
    setNewTaskDetail('');
    setNewTaskWorkerIds([]);
  };

  const handleSaveCateringDay = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cateringRoster.length === 0) return;

    setConflictAlert(null);
    // Block overlapping time slots for any worker in the catering roster
    for (const row of cateringRoster) {
      const hit = findWorkerOverlap(
        row.userId,
        { date: cateringDate, startTime: row.startTime, endTimeApprox: row.endTimeApprox },
        shifts
      );
      if (hit) {
        const u = staff.find((s) => s.id === row.userId);
        setConflictAlert(
          lang === 'de'
            ? `Doppelbuchung blockiert: ${u ? fullName(u) : row.userId} ist am ${formatShortDate(cateringDate, 'de')} bereits ${hit.startTime}–${hit.endTimeApprox} bei ${hit.client} eingeteilt. Andere Uhrzeit wählen oder entfernen.`
            : `Double-booking blocked: ${u ? fullName(u) : row.userId} is already scheduled on ${formatShortDate(cateringDate, 'en')} ${hit.startTime}–${hit.endTimeApprox} at ${hit.client}. Pick different hours or remove.`
        );
        return;
      }
    }

    const groups = new Map<
      string,
      { department: string; specialTask: string; startTime: string; endTimeApprox: string; staffIds: string[] }
    >();
    for (const row of cateringRoster) {
      const key = `${row.department}|${row.specialTask}|${row.startTime}|${row.endTimeApprox}`;
      const existing = groups.get(key);
      if (existing) existing.staffIds.push(row.userId);
      else {
        groups.set(key, {
          department: row.department,
          specialTask: row.specialTask,
          startTime: row.startTime,
          endTimeApprox: row.endTimeApprox,
          staffIds: [row.userId],
        });
      }
    }

    const cleanClient = cateringClient.trim() || 'M&M Catering Event';
    const cleanLocation = cateringLocation.trim() || 'Marktstraße 5, 2331 Vösendorf';
    const warningTrimmed = cateringWarningNote.trim();
    const extraTaskSummary = cateringSpecialTasks
      .map((tItem) => {
        const names = tItem.workerIds
          .map((id) => staff.find((u) => u.id === id))
          .filter((u): u is StaffUser => Boolean(u))
          .map((u) => fullName(u))
          .join(', ');
        return `${tItem.task}${names ? `: ${names}` : ''}${tItem.detail ? ` (${tItem.detail})` : ''}`;
      })
      .join(' · ');

    for (const grp of groups.values()) {
      const noteParts = [
        grp.specialTask ? `Aufgabe: ${grp.specialTask}` : '',
        extraTaskSummary,
        cateringNotes.trim(),
        warningTrimmed ? `⚠️ ${warningTrimmed}` : '',
      ].filter(Boolean);

      onCreateShift(
        {
          company: cateringCompany,
          date: cateringDate,
          startTime: grp.startTime,
          endTimeApprox: grp.endTimeApprox,
          client: cleanClient,
          location: cleanLocation,
          mapsUrl: buildGoogleMapsSearchUrl(cleanLocation),
          contactPerson: cateringContact.trim(),
          contactPhone: cateringPhone.trim(),
          dressCode: cateringDress,
          department: grp.department,
          specialTask: grp.specialTask.trim() || undefined,
          warningNote: warningTrimmed || undefined,
          notes: noteParts.join(' · '),
          assignedStaffIds: grp.staffIds,
        },
        false
      );
    }

    if (cateringNotify) {
      const rosterLines = cateringRoster
        .map((r) => {
          const u = staff.find((s) => s.id === r.userId);
          return `${u ? fullName(u) : ''}: ${r.department}${r.specialTask ? ` [${r.specialTask}]` : ''} (${r.startTime}–${r.endTimeApprox})`;
        })
        .join(' · ');
      const bodyParts = [
        cleanLocation,
        rosterLines,
        extraTaskSummary ? `Aufgaben: ${extraTaskSummary}` : '',
        warningTrimmed ? `⚠️ WARNUNG: ${warningTrimmed}` : '',
      ].filter(Boolean);
      onSendNotice({
        company: cateringCompany,
        title:
          lang === 'de'
            ? `Catering-Dienst am ${formatShortDate(cateringDate, 'de')}: ${cleanClient}`
            : `Catering Shift on ${formatShortDate(cateringDate, 'en')}: ${cleanClient}`,
        body: bodyParts.join(' · '),
        type: 'shift_change',
        mandatoryPopup: true,
        targetScope: 'staff',
        targetUserIds: cateringRoster.map((r) => r.userId),
      });
    }

    showToast(
      lang === 'de'
        ? `Catering-Tag (${cateringRoster.length} Mitarbeiter) gespeichert${cateringNotify ? ' & Team benachrichtigt' : ''}.`
        : `Catering day (${cateringRoster.length} workers) saved${cateringNotify ? ' & team notified' : ''}.`
    );
    setCateringRoster([]);
    setCateringSpecialTasks([]);
    setCateringWarningNote('');
    setCateringClient('');
    setCateringNotes('');
  };

  const availableCountOnCateringDate = useMemo(
    () => activeStaff.filter((u) => isWorkerAvailableOnDate(u.id, cateringDate)).length,
    [activeStaff, cateringDate, availabilityPlans]
  );

  const handleDuplicateShift = (s: ShiftItem) => {
    onCreateShift(
      {
        company: s.company,
        date: s.date,
        startTime: s.startTime,
        endTimeApprox: s.endTimeApprox,
        client: `${s.client} (Kopie)`,
        location: s.location,
        mapsUrl: s.mapsUrl,
        contactPerson: s.contactPerson,
        contactPhone: s.contactPhone,
        contactEmail: s.contactEmail,
        dressCode: s.dressCode,
        department: s.department,
        assignedStaffIds: [...s.assignedStaffIds],
        notes: s.notes,
      },
      false
    );
  };

  const einteilungSection = (
    <AktuelleEinteilungTable
      lang={lang}
      shifts={shifts}
      autoSaveInfo={autoSaveInfo}
      onSendPushNotifications={() => kwPushNotifyRef.current?.()}
      onStartNewShiftSlot={() => kwNewSlotRef.current?.()}
      onAddSecondShiftSameDay={() => kwAddSecondShiftRef.current?.()}
      onChangePlan={() => {
        if (kwFocusEditorRef.current) kwFocusEditorRef.current();
        else kwPlannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }}
      onQuickAddShift={openQuickAddShift}
      staff={staff}
      activeStaff={activeStaff}
      settings={settings}
      showJumpToKwBtn={mode === 'kw_plan'}
      onJumpToKwPlanner={() => kwPlannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      isWorkerAvailableOnDate={isWorkerAvailableOnDate}
      onEditShift={(s) => setEditingShift({ ...s })}
      onDuplicateShift={handleDuplicateShift}
      onDeleteShift={onDeleteShift}
    />
  );

  return (
    <div className="mm-admin-stack mm-dp-stack">
      {/* COMPACT TOP BAR — Just "Dienstplanung" + Clean Tabs (zero verbose text) */}
      <header className="mm-dp-bar">
        <div className="mm-dp-bar-left">
          <h1 className="mm-dp-title">{t(lang, 'adminShiftsTab')}</h1>
          <span className="mm-dp-stat-pill">
            {shifts.length} {lang === 'de' ? 'Dienste' : 'Shifts'}
          </span>
          <span className="mm-dp-stat-pill">
            {activeStaff.filter((u) => u.role !== 'admin').length} {lang === 'de' ? 'Team' : 'Staff'}
          </span>
        </div>

        <nav className="mm-dp-tabs" role="tablist" aria-label={t(lang, 'adminShiftsTab')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'kw_plan'}
            className={`mm-dp-tab ${mode === 'kw_plan' ? 'is-active' : ''}`}
            onClick={() => setMode('kw_plan')}
          >
            <CalendarCheck2 size={15} aria-hidden="true" />
            <span>{lang === 'de' ? 'KW Dienstplan' : 'KW Planner'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'availability' || mode === 'single_worker'}
            className={`mm-dp-tab ${mode === 'availability' || mode === 'single_worker' ? 'is-active' : ''}`}
            onClick={() => setMode('availability')}
          >
            <UserCheck size={15} aria-hidden="true" />
            <span>{lang === 'de' ? 'Mitarbeiter Verfügbarkeit' : 'Staff Availability'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'catering_day'}
            className={`mm-dp-tab ${mode === 'catering_day' ? 'is-active' : ''}`}
            onClick={() => setMode('catering_day')}
          >
            <Users size={15} aria-hidden="true" />
            <span>{lang === 'de' ? 'Catering-Tag' : 'Catering Day'}</span>
          </button>
        </nav>
      </header>

      {toast && (
        <div className="ui-alert ui-alert--success" role="status">
          <CheckCircle2 size={17} /> <span>{toast}</span>
        </div>
      )}

      {conflictAlert && (
        <div className="ui-alert ui-alert--danger" role="alert" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{conflictAlert}</span>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConflictAlert(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================== MODE 1: AKTUELLE EINTEILUNG ABOVE KW DIENSTPLAN ==================== */}
      {mode === 'kw_plan' && (
        <>
          {einteilungSection}
          <div ref={kwPlannerRef}>
            <KwDienstplanBuilder
              me={me}
              lang={lang}
              activeStaff={activeStaff}
              shifts={shifts}
              availabilityPlans={availabilityPlans}
              settings={settings}
              onAutoSaveChange={handleAutoSaveChange}
              pushNotifyActionRef={kwPushNotifyRef}
              newSlotActionRef={kwNewSlotRef}
              addSecondShiftActionRef={kwAddSecondShiftRef}
              focusEditorRef={kwFocusEditorRef}
              onCreateShift={onCreateShift}
              onUpdateShift={onUpdateShift}
              onDeleteShift={onDeleteShift}
              onSendNotice={onSendNotice}
            />
          </div>
        </>
      )}

      {/* ==================== MODE 2: MITARBEITER VERFÜGBARKEIT (LIST + GREEN POPUP CALENDAR) ==================== */}
      {mode === 'availability' && (
        <MitarbeiterVerfuegbarkeitPanel
          lang={lang}
          staff={staff}
          shifts={shifts}
          vacations={vacations}
          availabilityPlans={availabilityPlans}
          onPlanForWorker={(workerId) => {
            setSelectedWorkerId(workerId);
            setMode('single_worker');
          }}
        />
      )}

      {/* ==================== SINGLE WORKER CALENDAR DAYS (LIVE CALENDAR ABOVE + WORKER SHIFT CREATOR BELOW) ==================== */}
      {mode === 'single_worker' && (
        <>
          {einteilungSection}
          <section className="card">
          <div className="ui-card-head" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setMode('availability')}
              >
                <ArrowLeft size={14} /> {lang === 'de' ? 'Verfügbarkeit' : 'Availability'}
              </button>
              <div>
                <h2 className="ui-section-title">
                  {lang === 'de' ? 'Wochenplan · Einzelner Mitarbeiter' : 'Single Worker Schedule'}
                </h2>
                <span className="ui-caption">
                  {formatShortDate(weekStartIso, lang)} – {formatShortDate(weekEndIso, lang)}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setWeekOffset((w) => w - 1)}
                aria-label="Previous week"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setWeekOffset(0)}
              >
                {lang === 'de' ? 'Nächste Woche' : 'Next Week'}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setWeekOffset((w) => w + 1)}
                aria-label="Next week"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Step 1: Choose Worker + Default Venue/Client for Quick Fill */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Mitarbeiter wählen' : 'Select Worker'}</label>
                <select
                  className="ui-select"
                  style={{ width: '100%' }}
                  value={selectedWorker.id}
                  onChange={(e) => {
                    setSelectedWorkerId(e.target.value);
                    setWorkerDayDrafts({});
                  }}
                >
                  {activeStaff.map((u) => {
                    const count = weekDates.filter((iso) => isWorkerAvailableOnDate(u.id, iso)).length;
                    return (
                      <option key={u.id} value={u.id}>
                        {fullName(u)} ({count} {lang === 'de' ? 'Tage verfügbar' : 'days avail.'})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Standard Firma' : 'Default Company'}</label>
                <select
                  className="ui-select"
                  style={{ width: '100%' }}
                  value={workerDefCompany}
                  onChange={(e) => setWorkerDefCompany(e.target.value as MmCompanyId)}
                >
                  {MM_COMPANY_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Standard Kunde / Projekt' : 'Default Client'}</label>
                <KundenPicker
                  value={workerDefClient}
                  onChange={setWorkerDefClient}
                  onSelectEntry={(entry) => {
                    setWorkerDefCompany(entry.company);
                    if (entry.address) setWorkerDefLocation(entry.address);
                  }}
                  placeholder="z.B. DoN · Staatsoper Wien"
                  extraEntries={shifts.map((s) => ({ client: s.client, address: s.location, company: s.company }))}
                  lang={lang}
                />
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Standard Standort' : 'Default Location'}</label>
                <StandortInput
                  value={workerDefLocation}
                  onChange={setWorkerDefLocation}
                  selectedClient={workerDefClient}
                  onPickDirectoryEntry={(entry) => {
                    if (!workerDefClient.trim()) {
                      setWorkerDefClient(entry.client);
                      setWorkerDefCompany(entry.company);
                    }
                  }}
                  lang={lang}
                />
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Standard Ab (Uhr)' : 'Default From (24h)'}</label>
                <TimePicker24 value={workerDefStart} onChange={setWorkerDefStart} lang={lang} />
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Standard Bis ca. (Uhr)' : 'Default Until (24h)'}</label>
                <TimePicker24
                  value={workerDefEnd}
                  onChange={setWorkerDefEnd}
                  compareStartTime={workerDefStart}
                  lang={lang}
                />
              </div>
            </div>

            {selectedWorkerPlan?.notes && (
              <div className="ui-alert ui-alert--success">
                <CalendarCheck2 size={16} />
                <span>
                  <strong>{lang === 'de' ? `Notiz von ${fullName(selectedWorker)}:` : `Note from ${fullName(selectedWorker)}:`}</strong>{' '}
                  {selectedWorkerPlan.notes}
                </span>
              </div>
            )}

            {/* Step 2: Clickable 7 Calendar Day Buttons (Green = Verfügbarkeit) */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <strong style={{ fontSize: 13.5 }}>
                  {workerHasSubmittedAvailability
                    ? lang === 'de'
                      ? `Grüne Tage (${workerSubmittedDatesCount}) von ${fullName(selectedWorker)} wählen:`
                      : `Click ${fullName(selectedWorker)}'s green marked availability days (${workerSubmittedDatesCount}) to choose where to assign them:`
                    : lang === 'de'
                      ? `${fullName(selectedWorker)} hat für diese Woche noch keine Tage gemeldet (Admin-Override aktiv):`
                      : `${fullName(selectedWorker)} has not submitted days for this week yet (Admin override active):`}
                </strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {workerHasSubmittedAvailability && (
                    <>
                      <button type="button" className="btn btn--secondary btn--sm" onClick={selectAllAvailableDaysForWorker}>
                        <Check size={13} /> {lang === 'de' ? 'Alle grünen Tage wählen' : 'Select all green days'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setAllowUnmarkedDays((v) => !v)}
                      >
                        {allowUnmarkedDays
                          ? lang === 'de'
                            ? 'Nur grüne Tage erlauben'
                            : 'Restrict to green days'
                          : lang === 'de'
                            ? 'Admin-Override (alle Tage)'
                            : 'Admin Override (all days)'}
                      </button>
                    </>
                  )}
                  {activeWorkerDraftList.length > 0 && (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setWorkerDayDrafts({})}>
                      {lang === 'de' ? 'Leeren' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>

              <div className="mm-worker-days-grid">
                {weekDates.map((iso, idx) => {
                  const isAvail = isWorkerAvailableOnDate(selectedWorker.id, iso);
                  const isVac = isOnApprovedVacation(selectedWorker.id, iso);
                  const isSelected = Boolean(workerDayDrafts[iso]);
                  const isSelectable = !isVac && (isAvail || !workerHasSubmittedAvailability || allowUnmarkedDays);
                  const dayLabel = (lang === 'de' ? WEEKDAY_NAMES_DE : WEEKDAY_NAMES_EN)[idx];

                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={!isSelectable}
                      className={`mm-day-pick-btn ${isAvail ? 'is-avail' : ''} ${isVac ? 'is-vacation' : ''} ${isSelected ? 'is-selected' : ''}`}
                      title={
                        !isSelectable
                          ? lang === 'de'
                            ? 'Vom Mitarbeiter nicht als verfügbar markiert'
                            : 'Not marked as available by this worker'
                          : lang === 'de'
                            ? 'Klicken, um Dienst für diesen Tag zu wählen'
                            : 'Click to choose where to take this worker on this day'
                      }
                      onClick={() => isSelectable && toggleWorkerDay(iso)}
                    >
                      <span className="mm-day-pick-num">
                        {idx + 1} · {dayLabel}
                      </span>
                      <span className="mm-day-pick-date">{formatShortDate(iso, lang).replace(/ \d{4}$/, '')}</span>
                      {isVac ? (
                        <span className="badge badge--warning">Urlaub</span>
                      ) : isAvail ? (
                        <span className="mm-day-avail-pill">
                          <Check size={11} /> {isSelected ? (lang === 'de' ? 'Gewählt' : 'Selected') : lang === 'de' ? 'Verfügbarkeit' : 'Available'}
                        </span>
                      ) : (
                        <span style={{ fontSize: 11, opacity: 0.75 }}>
                          {isSelected
                            ? lang === 'de'
                              ? 'Gewählt ✓'
                              : 'Selected ✓'
                            : lang === 'de'
                              ? 'Nicht verfügbar'
                              : 'Unavailable'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Individual Shift Config Cards for Each Clicked Day */}
            {activeWorkerDraftList.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <strong style={{ fontSize: 14 }}>
                  {lang === 'de'
                    ? `Ausgewählte Tage für ${fullName(selectedWorker)} (${activeWorkerDraftList.length}):`
                    : `Selected Days for ${fullName(selectedWorker)} (${activeWorkerDraftList.length}):`}
                </strong>

                {activeWorkerDraftList.map((d) => (
                  <div key={d.date} className="mm-day-shift-row-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 14.5 }}>{formatShortDate(d.date, lang)}</strong>
                        <CompanyBadge company={d.company} short />
                        {isWorkerAvailableOnDate(selectedWorker.id, d.date) && (
                          <span className="mm-day-avail-pill">
                            <Check size={10} /> Verfügbarkeit
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => toggleWorkerDay(d.date)}
                      >
                        <X size={14} /> {lang === 'de' ? 'Entfernen' : 'Remove'}
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
                      <div className="mm-auth-field">
                        <label>{t(lang, 'company')}</label>
                        <select
                          className="ui-select"
                          style={{ width: '100%' }}
                          value={d.company}
                          onChange={(e) => updateWorkerDayDraft(d.date, { company: e.target.value as MmCompanyId })}
                        >
                          {MM_COMPANY_LIST.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.shortName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="mm-auth-field">
                        <label>{lang === 'de' ? 'Abteilung' : 'Department'}</label>
                        <select
                          className="ui-select"
                          style={{ width: '100%' }}
                          value={d.department}
                          onChange={(e) => updateWorkerDayDraft(d.date, { department: e.target.value })}
                        >
                          {settings.departments.map((dep) => (
                            <option key={dep} value={dep}>
                              {localizeDepartment(dep, lang)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="mm-auth-field">
                        <label>{lang === 'de' ? 'Spezifische Aufgabe' : 'Specific Task'}</label>
                        <select
                          className="ui-select"
                          style={{ width: '100%' }}
                          value={d.specialTask}
                          onChange={(e) => updateWorkerDayDraft(d.date, { specialTask: e.target.value })}
                        >
                          <option value="">{lang === 'de' ? 'Keine' : 'None'}</option>
                          {SPECIAL_TASK_PRESETS.map((tp) => (
                            <option key={tp} value={tp}>
                              {tp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="mm-auth-field">
                        <label>{lang === 'de' ? 'Ab (Uhr)' : 'From (24h)'}</label>
                        <TimePicker24
                          value={d.startTime}
                          onChange={(next) => updateWorkerDayDraft(d.date, { startTime: next })}
                          lang={lang}
                        />
                      </div>
                      <div className="mm-auth-field">
                        <label>{lang === 'de' ? 'Bis ca. (Uhr)' : 'Until (24h)'}</label>
                        <TimePicker24
                          value={d.endTimeApprox}
                          onChange={(next) => updateWorkerDayDraft(d.date, { endTimeApprox: next })}
                          compareStartTime={d.startTime}
                          lang={lang}
                        />
                      </div>
                      <div className="mm-auth-field">
                        <label>{t(lang, 'client')}</label>
                        <KundenPicker
                          value={d.client}
                          onChange={(next) => updateWorkerDayDraft(d.date, { client: next })}
                          onSelectEntry={(entry) =>
                            updateWorkerDayDraft(d.date, {
                              client: entry.client,
                              company: entry.company,
                              ...(entry.address ? { location: entry.address } : {}),
                            })
                          }
                          extraEntries={shifts.map((s) => ({ client: s.client, address: s.location, company: s.company }))}
                          lang={lang}
                        />
                      </div>
                      <div className="mm-auth-field">
                        <label>{t(lang, 'location')}</label>
                        <StandortInput
                          value={d.location}
                          onChange={(next) => updateWorkerDayDraft(d.date, { location: next })}
                          selectedClient={d.client}
                          onPickDirectoryEntry={(entry) => {
                            if (!d.client.trim()) {
                              updateWorkerDayDraft(d.date, {
                                client: entry.client,
                                company: entry.company,
                                location: entry.address,
                              });
                            }
                          }}
                          lang={lang}
                        />
                      </div>
                      <div className="mm-auth-field">
                        <label>{t(lang, 'dressCode')}</label>
                        <select
                          className="ui-select"
                          style={{ width: '100%' }}
                          value={d.dressCode}
                          onChange={(e) => updateWorkerDayDraft(d.date, { dressCode: e.target.value })}
                        >
                          {settings.dressCodeTemplates.map((dc) => (
                            <option key={dc} value={dc}>
                              {dc}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="mm-auth-field">
                        <label>{lang === 'de' ? 'Notiz' : 'Note'}</label>
                        <input
                          className="ui-input"
                          placeholder={lang === 'de' ? 'Optional…' : 'Optional…'}
                          value={d.notes}
                          onChange={(e) => updateWorkerDayDraft(d.date, { notes: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Warning / Important Notice Box for Single Worker PDF & Alert */}
            {activeWorkerDraftList.length > 0 && (
              <div className="mm-warning-notice-box">
                <div className="mm-warning-notice-head">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <span>
                    {lang === 'de'
                      ? 'Wichtige Notiz / Warnung (erscheint mit Warnzeichen unten im PDF)'
                      : 'Important Notice / Warning (appears with warning sign at bottom of PDF)'}
                  </span>
                </div>
                <textarea
                  className="ui-input"
                  rows={2}
                  style={{ height: 'auto', padding: '10px 14px' }}
                  placeholder={
                    lang === 'de'
                      ? 'z.B. Aufbau-Team bitte 1 Stunde länger bleiben oder wichtige Anweisung…'
                      : 'e.g. Setup crew please stay 1 hour longer, or any urgent warning…'
                  }
                  value={workerWarningNote}
                  onChange={(e) => setWorkerWarningNote(e.target.value)}
                />
              </div>
            )}

            {/* Step 4: Actions — Export PDF, Alert Notice Toggle, Save */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  className="ui-checkbox"
                  type="checkbox"
                  checked={workerNotify}
                  onChange={(e) => setWorkerNotify(e.target.checked)}
                />
                <BellRing size={14} />
                {lang === 'de'
                  ? 'Pflicht-Pop-Up & Benachrichtigung senden'
                  : 'Send mandatory alert notice'}
              </label>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--lg"
                  disabled={activeWorkerDraftList.length === 0}
                  onClick={() =>
                    openWorkerSchedulePdf({
                      worker: selectedWorker,
                      entries: activeWorkerDraftList,
                      warningNote: workerWarningNote,
                      settings,
                      lang,
                      weekLabel: `${formatShortDate(weekStartIso, lang)} – ${formatShortDate(weekEndIso, lang)}`,
                    })
                  }
                >
                  <FileText size={16} /> {lang === 'de' ? 'PDF Export' : 'Export PDF'}
                </button>

                <button
                  type="button"
                  className="btn btn--orange btn--lg"
                  disabled={activeWorkerDraftList.length === 0}
                  onClick={handleSaveWorkerSchedule}
                >
                  <CalendarPlus size={16} />{' '}
                  {lang === 'de'
                    ? `Speichern & Benachrichtigen (${activeWorkerDraftList.length})`
                    : `Save & Notify (${activeWorkerDraftList.length})`}
                </button>
              </div>
            </div>
          </div>
        </section>
        </>
      )}

      {/* ==================== MODE 2: CATERING DAY / EVENT ROSTER ==================== */}
      {mode === 'catering_day' && (
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">
                {lang === 'de' ? 'Catering-Tag · Dienstplan' : 'Catering Day Schedule'}
              </h2>
              <span className="ui-caption">
                {formatShortDate(cateringDate, lang)} ·{' '}
                <strong>
                  {availableCountOnCateringDate} {lang === 'de' ? 'Mitarbeiter verfügbar gemeldet' : 'workers marked available'}
                </strong>
              </span>
            </div>
            <CompanyBadge company={cateringCompany} />
          </div>

          <form onSubmit={handleSaveCateringDay} style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 20 }}>
              {/* Left: Catering Day Shared Details */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, alignContent: 'start' }}>
                <div className="mm-auth-field">
                  <label>{t(lang, 'company')}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={cateringCompany}
                    onChange={(e) => setCateringCompany(e.target.value as MmCompanyId)}
                  >
                    {MM_COMPANY_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mm-auth-field">
                  <label>{t(lang, 'date')}</label>
                  <input
                    className="ui-input"
                    type="date"
                    required
                    value={cateringDate}
                    onChange={(e) => setCateringDate(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'client')}</label>
                  <KundenPicker
                    value={cateringClient}
                    onChange={setCateringClient}
                    onSelectEntry={(entry) => {
                      setCateringCompany(entry.company);
                      if (entry.address) setCateringLocation(entry.address);
                    }}
                    placeholder="z.B. DO & CO · DMG (Dampfmühlgasse)"
                    extraEntries={shifts.map((s) => ({ client: s.client, address: s.location, company: s.company }))}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'location')}</label>
                  <StandortInput
                    required
                    value={cateringLocation}
                    onChange={setCateringLocation}
                    selectedClient={cateringClient}
                    onPickDirectoryEntry={(entry) => {
                      if (!cateringClient.trim()) {
                        setCateringClient(entry.client);
                        setCateringCompany(entry.company);
                      }
                    }}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{t(lang, 'contactPerson')}</label>
                  <input
                    className="ui-input"
                    value={cateringContact}
                    onChange={(e) => setCateringContact(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Telefon' : 'Contact Phone'}</label>
                  <input
                    className="ui-input"
                    value={cateringPhone}
                    onChange={(e) => setCateringPhone(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'dressCode')}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={cateringDress}
                    onChange={(e) => setCateringDress(e.target.value)}
                  >
                    {settings.dressCodeTemplates.map((dc) => (
                      <option key={dc} value={dc}>
                        {dc}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{lang === 'de' ? 'Notizen' : 'Notes'}</label>
                  <input
                    className="ui-input"
                    placeholder={lang === 'de' ? 'Treffpunkt, Hinweise…' : 'Meeting point, notes…'}
                    value={cateringNotes}
                    onChange={(e) => setCateringNotes(e.target.value)}
                  />
                </div>
              </div>

              {/* Right: Always-Visible Available Staff List for Selected Catering Day */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 13.5 }}>
                    {lang === 'de' ? 'Verfügbare Mitarbeiter am' : 'Available Staff on'}{' '}
                    {formatShortDate(cateringDate, lang)}
                  </strong>
                  <span className="badge badge--success">
                    {availableCountOnCateringDate} {lang === 'de' ? 'verfügbar' : 'available'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 330, overflowY: 'auto' }}>
                  {sortedStaffForCateringDate.map((u) => {
                    const avail = isWorkerAvailableOnDate(u.id, cateringDate);
                    const onVac = isOnApprovedVacation(u.id, cateringDate);
                    const added = cateringRoster.some((r) => r.userId === u.id);

                    return (
                      <button
                        key={u.id}
                        type="button"
                        className={`mm-shift-staff-card ${avail ? 'is-available-day' : ''} ${added ? 'is-selected' : ''} ${onVac ? 'has-conflict' : ''}`}
                        onClick={() => toggleWorkerInCateringDay(u)}
                      >
                        <div>
                          <strong style={{ display: 'block', fontSize: 13 }}>
                            {added ? '✓ ' : ''}
                            {fullName(u)}
                          </strong>
                          <span style={{ fontSize: 11.5, color: onVac ? 'var(--danger-700)' : 'var(--text-muted)' }}>
                            {onVac
                              ? lang === 'de'
                                ? 'Genehmigter Urlaub'
                                : 'Approved vacation'
                              : u.departments.join(', ')}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {avail && !onVac && (
                            <span className="mm-day-avail-pill">
                              <Check size={10} /> Verfügbar
                            </span>
                          )}
                          <span className={`badge ${added ? 'badge--ink' : 'badge--neutral'}`}>
                            {added ? (lang === 'de' ? 'Im Plan' : 'Added') : '+'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Same-Day Multi-Worker Roster: Each Worker has Individual Abteilung + Ab + Bis */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>
                  {lang === 'de'
                    ? `Eingeteilte Mitarbeiter am ${formatShortDate(cateringDate, 'de')} (${cateringRoster.length})`
                    : `Assigned Workers on ${formatShortDate(cateringDate, 'en')} (${cateringRoster.length})`}
                </strong>

                {/* Quick "+ Add another worker" dropdown */}
                {activeStaff.some((u) => !cateringRoster.some((r) => r.userId === u.id)) && (
                  <select
                    className="ui-select"
                    style={{ height: 34 }}
                    value=""
                    onChange={(e) => {
                      const u = activeStaff.find((x) => x.id === e.target.value);
                      if (u) toggleWorkerInCateringDay(u);
                    }}
                  >
                    <option value="">
                      + {lang === 'de' ? 'Weiteren Mitarbeiter hinzufügen…' : 'Add another worker…'}
                    </option>
                    {sortedStaffForCateringDate
                      .filter((u) => !cateringRoster.some((r) => r.userId === u.id))
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {fullName(u)} {isWorkerAvailableOnDate(u.id, cateringDate) ? '✓ Verfügbar' : ''}
                        </option>
                      ))}
                  </select>
                )}
              </div>

              {cateringRoster.length === 0 ? (
                <div className="mm-detail-box" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  {lang === 'de'
                    ? 'Klicke oben rechts auf einen verfügbaren Mitarbeiter, um ihn mit Abteilung sowie Ab/Bis-Uhrzeit hinzuzufügen.'
                    : 'Click any available worker on the right to add them with their own department and from/until times.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {cateringRoster.map((row) => {
                    const u = staff.find((s) => s.id === row.userId);
                    if (!u) return null;
                    const avail = isWorkerAvailableOnDate(u.id, cateringDate);
                    return (
                      <div key={row.userId} className="mm-catering-roster-row">
                        <div>
                          <strong style={{ display: 'block', fontSize: 13.5 }}>{fullName(u)}</strong>
                          {avail ? (
                            <span className="mm-day-avail-pill" style={{ marginTop: 3 }}>
                              <Check size={10} /> Verfügbar
                            </span>
                          ) : (
                            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                              {u.departments.join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="mm-auth-field">
                          <label>{lang === 'de' ? 'Abteilung' : 'Department'}</label>
                          <select
                            className="ui-select"
                            style={{ width: '100%' }}
                            value={row.department}
                            onChange={(e) => updateCateringRow(row.userId, { department: e.target.value })}
                          >
                            {settings.departments.map((d) => (
                              <option key={d} value={d}>
                                {localizeDepartment(d, lang)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="mm-auth-field">
                          <label>{lang === 'de' ? 'Aufgabe' : 'Task'}</label>
                          <select
                            className="ui-select"
                            style={{ width: '100%' }}
                            value={row.specialTask}
                            onChange={(e) => updateCateringRow(row.userId, { specialTask: e.target.value })}
                          >
                            <option value="">{lang === 'de' ? 'Standard' : 'Standard'}</option>
                            {SPECIAL_TASK_PRESETS.map((tp) => (
                              <option key={tp} value={tp}>
                                {tp}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="mm-auth-field">
                          <label>{lang === 'de' ? 'Ab (Uhr)' : 'From (24h)'}</label>
                          <TimePicker24
                            value={row.startTime}
                            onChange={(next) => updateCateringRow(row.userId, { startTime: next })}
                            lang={lang}
                          />
                        </div>

                        <div className="mm-auth-field">
                          <label>{lang === 'de' ? 'Bis ca. (Uhr)' : 'Until (24h)'}</label>
                          <TimePicker24
                            value={row.endTimeApprox}
                            onChange={(next) => updateCateringRow(row.userId, { endTimeApprox: next })}
                            compareStartTime={row.startTime}
                            lang={lang}
                          />
                        </div>

                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          style={{ alignSelf: 'flex-end' }}
                          aria-label="Remove"
                          onClick={() => toggleWorkerInCateringDay(u)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Spezifische Aufgaben (Fahrer / Aufbau / Abbau) — printed below table on PDF */}
            <div className="mm-special-tasks-box">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ClipboardList size={17} aria-hidden="true" />
                  <strong style={{ fontSize: 13.5 }}>
                    {lang === 'de'
                      ? 'Spezifische Aufgaben hinzufügen (Fahrer, Aufbau, Abbau…)'
                      : 'Add Specific Tasks (Fahrer, Aufbau, Abbau…)'}
                  </strong>
                </div>
                <span className="ui-caption">
                  {lang === 'de'
                    ? 'Wird unten im PDF unter der Arbeitsliste angezeigt'
                    : 'Shown below the worker table in the PDF'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Aufgabe wählen' : 'Select Task'}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={newTaskType}
                    onChange={(e) => setNewTaskType(e.target.value)}
                  >
                    {SPECIAL_TASK_PRESETS.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                    <option value="__custom__">
                      {lang === 'de' ? '+ Eigene Aufgabe…' : '+ Custom task…'}
                    </option>
                  </select>
                </div>

                {newTaskType === '__custom__' && (
                  <div className="mm-auth-field">
                    <label>{lang === 'de' ? 'Eigene Aufgabe' : 'Custom Task'}</label>
                    <input
                      className="ui-input"
                      placeholder={lang === 'de' ? 'z.B. Kühlwagen, VIP-Service…' : 'e.g. Van driver, VIP…'}
                      value={newTaskCustom}
                      onChange={(e) => setNewTaskCustom(e.target.value)}
                    />
                  </div>
                )}

                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Detail / Uhrzeit (optional)' : 'Detail / Time (optional)'}</label>
                  <input
                    className="ui-input"
                    placeholder={lang === 'de' ? 'z.B. Bus 11:30 ab Vösendorf' : 'e.g. Van 11:30 from Vösendorf'}
                    value={newTaskDetail}
                    onChange={(e) => setNewTaskDetail(e.target.value)}
                  />
                </div>

                <button type="button" className="btn btn--secondary" onClick={handleAddSpecialTask}>
                  <Plus size={14} /> {lang === 'de' ? 'Aufgabe hinzufügen' : 'Add Task'}
                </button>
              </div>

              {/* Pick workers for this specific task */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginRight: 4 }}>
                  {lang === 'de' ? 'Zuständig:' : 'Assign to:'}
                </span>
                {(cateringRoster.length > 0
                  ? cateringRoster
                      .map((r) => staff.find((u) => u.id === r.userId))
                      .filter((u): u is StaffUser => Boolean(u))
                  : activeStaff
                ).map((u) => {
                  const picked = newTaskWorkerIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`chip ${picked ? 'is-active' : ''}`}
                      style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
                      onClick={() =>
                        setNewTaskWorkerIds((prev) =>
                          prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                    >
                      {picked ? '✓ ' : ''}
                      {fullName(u)}
                    </button>
                  );
                })}
              </div>

              {cateringSpecialTasks.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {cateringSpecialTasks.map((item) => {
                    const names = item.workerIds
                      .map((id) => staff.find((u) => u.id === id))
                      .filter((u): u is StaffUser => Boolean(u))
                      .map((u) => fullName(u));
                    return (
                      <div key={item.id} className="mm-mini-row">
                        <div style={{ fontSize: 13 }}>
                          <strong>{item.task}</strong>
                          {names.length > 0 && <span> · {names.join(', ')}</span>}
                          {item.detail && <span style={{ color: 'var(--text-muted)' }}> — {item.detail}</span>}
                        </div>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() =>
                            setCateringSpecialTasks((prev) => prev.filter((x) => x.id !== item.id))
                          }
                        >
                          <X size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Warning / Important Notice Box with Warning Sign — printed at bottom of PDF */}
            <div className="mm-warning-notice-box">
              <div className="mm-warning-notice-head">
                <AlertTriangle size={18} aria-hidden="true" />
                <span>
                  {lang === 'de'
                    ? 'Wichtige Notiz / Warnung (mit Warnzeichen unten im PDF)'
                    : 'Important Notice / Warning (with warning sign at bottom of PDF)'}
                </span>
              </div>
              <textarea
                className="ui-input"
                rows={2}
                style={{ height: 'auto', padding: '10px 14px' }}
                placeholder={
                  lang === 'de'
                    ? 'z.B. Achtung: Aufbau-Team bleibt nach Event-Ende noch für den Abbau länger vor Ort!'
                    : 'e.g. Warning: Setup crew must stay longer after the event for teardown!'
                }
                value={cateringWarningNote}
                onChange={(e) => setCateringWarningNote(e.target.value)}
              />
            </div>

            {/* Bottom Actions: Notify Checkbox, PDF Export & Save */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  className="ui-checkbox"
                  type="checkbox"
                  checked={cateringNotify}
                  onChange={(e) => setCateringNotify(e.target.checked)}
                />
                <BellRing size={14} />
                {lang === 'de'
                  ? 'Pflicht-Pop-Up & Team benachrichtigen'
                  : 'Send mandatory alert notice to team'}
              </label>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--lg"
                  disabled={cateringRoster.length === 0}
                  onClick={() =>
                    openCateringDayPdf({
                      date: cateringDate,
                      company: cateringCompany,
                      client: cateringClient || 'M&M Catering Event',
                      location: cateringLocation,
                      contactPerson: cateringContact,
                      contactPhone: cateringPhone,
                      dressCode: cateringDress,
                      notes: cateringNotes,
                      rows: cateringRoster.map((r) => {
                        const u = staff.find((s) => s.id === r.userId);
                        return {
                          staffName: u ? fullName(u) : '',
                          username: u?.username || '',
                          department: r.department,
                          specialTask: r.specialTask || undefined,
                          startTime: r.startTime,
                          endTimeApprox: r.endTimeApprox,
                          available: isWorkerAvailableOnDate(r.userId, cateringDate),
                        };
                      }),
                      specialTasks: cateringSpecialTasks.map((tItem) => ({
                        task: tItem.task,
                        workers: tItem.workerIds
                          .map((id) => staff.find((u) => u.id === id))
                          .filter((u): u is StaffUser => Boolean(u))
                          .map((u) => fullName(u)),
                        detail: tItem.detail || undefined,
                      })),
                      warningNote: cateringWarningNote,
                      settings,
                      lang,
                    })
                  }
                >
                  <FileText size={16} /> {lang === 'de' ? 'PDF Export' : 'Export PDF'}
                </button>

                <button
                  type="submit"
                  className="btn btn--orange btn--lg"
                  disabled={cateringRoster.length === 0}
                >
                  <Plus size={16} />{' '}
                  {lang === 'de'
                    ? `Speichern & Benachrichtigen (${cateringRoster.length})`
                    : `Save & Notify (${cateringRoster.length})`}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Show live Einteilung table below Catering Day mode too */}
      {mode === 'catering_day' && einteilungSection}

      {/* Quick Edit Shift Modal */}
      {editingShift && (() => {
        const editConflicts = editingShift.assignedStaffIds
          .map((uid) => {
            const hit = findWorkerOverlap(
              uid,
              {
                date: editingShift.date,
                startTime: editingShift.startTime,
                endTimeApprox: editingShift.endTimeApprox,
              },
              shifts,
              editingShift.id
            );
            return hit ? { uid, hit } : null;
          })
          .filter((x): x is { uid: string; hit: ShiftItem } => Boolean(x));

        return (
          <div className="mm-modal-scrim" role="dialog" aria-modal="true" onClick={() => setEditingShift(null)}>
            <div className="mm-modal-box" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
              <div className="ui-card-head">
                <div>
                  <h3 className="ui-section-title">{lang === 'de' ? 'Dienst bearbeiten' : 'Edit Shift'}</h3>
                  <span className="ui-caption">{editingShift.client}</span>
                </div>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingShift(null)}>
                  <X size={16} />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (editConflicts.length > 0) return;
                  onUpdateShift(editingShift.id, editingShift);
                  setEditingShift(null);
                  showToast(lang === 'de' ? 'Dienst aktualisiert.' : 'Shift updated.');
                }}
                style={{ padding: 'var(--space-5) var(--space-6)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}
              >
                {editConflicts.length > 0 && (
                  <div className="ui-alert ui-alert--danger" role="alert" style={{ gridColumn: '1 / -1' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div style={{ fontSize: 12.5 }}>
                      <strong>
                        {lang === 'de' ? 'Zeit-Überschneidung blockiert:' : 'Time overlap blocked:'}
                      </strong>{' '}
                      {editConflicts
                        .map(({ uid, hit }) => {
                          const u = staff.find((s) => s.id === uid);
                          return `${u ? fullName(u) : uid} (${hit.startTime}–${hit.endTimeApprox} ${hit.client})`;
                        })
                        .join(' · ')}
                    </div>
                  </div>
                )}
                <div className="mm-auth-field">
                  <label>{t(lang, 'date')}</label>
                  <input
                    className="ui-input"
                    type="date"
                    value={editingShift.date}
                    onChange={(e) => setEditingShift({ ...editingShift, date: e.target.value })}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Abteilung' : 'Department'}</label>
                  <AbteilungPicker
                    value={editingShift.department}
                    onChange={(next) => setEditingShift({ ...editingShift, department: next })}
                    selectedClient={editingShift.client}
                    extraDepartments={settings.departments}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Ab (Uhr)' : 'From (24h)'}</label>
                  <TimePicker24
                    value={editingShift.startTime}
                    onChange={(next) => setEditingShift({ ...editingShift, startTime: next })}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Bis ca. (Uhr)' : 'Until (24h)'}</label>
                  <TimePicker24
                    value={editingShift.endTimeApprox}
                    onChange={(next) => setEditingShift({ ...editingShift, endTimeApprox: next })}
                    compareStartTime={editingShift.startTime}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'client')}</label>
                  <KundenPicker
                    value={editingShift.client}
                    onChange={(next) => setEditingShift({ ...editingShift, client: next })}
                    onSelectEntry={(entry) =>
                      setEditingShift({
                        ...editingShift,
                        client: entry.client,
                        company: entry.company,
                        ...(entry.address ? { location: entry.address } : {}),
                      })
                    }
                    extraEntries={shifts.map((s) => ({ client: s.client, address: s.location, company: s.company }))}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'location')}</label>
                  <StandortInput
                    value={editingShift.location}
                    onChange={(next) => setEditingShift({ ...editingShift, location: next })}
                    selectedClient={editingShift.client}
                    lang={lang}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>
                    {lang === 'de'
                      ? `Eingeteilte Mitarbeiter (${editingShift.assignedStaffIds.length})`
                      : `Assigned Staff (${editingShift.assignedStaffIds.length})`}
                  </label>
                  <MitarbeiterPicker
                    staff={activeStaff}
                    selectedIds={editingShift.assignedStaffIds}
                    onToggle={(uid) =>
                      setEditingShift({
                        ...editingShift,
                        assignedStaffIds: editingShift.assignedStaffIds.includes(uid)
                          ? editingShift.assignedStaffIds.filter((id) => id !== uid)
                          : [...editingShift.assignedStaffIds, uid],
                      })
                    }
                    onSelectIds={(ids) => setEditingShift({ ...editingShift, assignedStaffIds: ids })}
                    getAvailableMatchCount={(uid) => (isWorkerAvailableOnDate(uid, editingShift.date) ? 1 : 0)}
                    getConflictLabel={(uid) => {
                      const hit = findWorkerOverlap(
                        uid,
                        {
                          date: editingShift.date,
                          startTime: editingShift.startTime,
                          endTimeApprox: editingShift.endTimeApprox,
                        },
                        shifts,
                        editingShift.id
                      );
                      return hit ? `${hit.startTime}–${hit.endTimeApprox} ${hit.client}` : null;
                    }}
                    selectedDateCount={1}
                    lang={lang}
                  />
                </div>
                <div
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    paddingTop: 4,
                  }}
                >
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm mm-et-second-shift-btn"
                      title={
                        lang === 'de'
                          ? 'Weiteren Dienst am selben Tag hinzufügen (z.B. Abendschicht für dieselben Mitarbeiter)'
                          : 'Add a 2nd shift on the same day (e.g. evening shift for the same staff)'
                      }
                      onClick={() => {
                        const base = editingShift;
                        const suggested = suggestNextShiftSlot(
                          [base.date],
                          base.assignedStaffIds,
                          shifts,
                          '17:00',
                          '22:00'
                        );
                        setEditingShift(null);
                        openQuickAddShift({
                          date: base.date,
                          company: base.company || 'catering',
                          client: base.client,
                          location: base.location,
                          department: base.department,
                          startTime: suggested.startTime,
                          endTimeApprox: suggested.endTimeApprox,
                          assignedStaffIds: [...base.assignedStaffIds],
                          isSameDaySecondShift: true,
                        });
                      }}
                    >
                      <Plus size={13} /> {lang === 'de' ? '2. Dienst' : '2nd Shift'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      title="PDF"
                      onClick={() =>
                        openCateringDayPdf({
                          date: editingShift.date,
                          company: editingShift.company || 'catering',
                          client: editingShift.client,
                          location: editingShift.location,
                          contactPerson: editingShift.contactPerson,
                          contactPhone: editingShift.contactPhone,
                          dressCode: editingShift.dressCode,
                          notes: editingShift.notes || '',
                          rows: editingShift.assignedStaffIds
                            .map((id) => staff.find((u) => u.id === id))
                            .filter((u): u is StaffUser => Boolean(u))
                            .map((u) => ({
                              staffName: fullName(u),
                              username: u.username,
                              department: editingShift.department,
                              startTime: editingShift.startTime,
                              endTimeApprox: editingShift.endTimeApprox,
                              available: isWorkerAvailableOnDate(u.id, editingShift.date),
                            })),
                          settings,
                          lang,
                        })
                      }
                    >
                      <FileText size={13} /> PDF
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      title={lang === 'de' ? 'Duplizieren' : 'Duplicate'}
                      onClick={() => {
                        handleDuplicateShift(editingShift);
                        setEditingShift(null);
                        showToast(lang === 'de' ? 'Dienst dupliziert.' : 'Shift duplicated.');
                      }}
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      title={lang === 'de' ? 'Löschen' : 'Delete'}
                      onClick={() => {
                        onDeleteShift(editingShift.id);
                        setEditingShift(null);
                        showToast(lang === 'de' ? 'Dienst gelöscht.' : 'Shift deleted.');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn--secondary" onClick={() => setEditingShift(null)}>
                      {lang === 'de' ? 'Abbrechen' : 'Cancel'}
                    </button>
                    <button type="submit" className="btn btn--orange" disabled={editConflicts.length > 0}>
                      <Check size={14} /> {lang === 'de' ? 'Speichern' : 'Save'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Quick-Add Same-Day / Evening Shift Modal (triggered via + in calendar cell or + 2. Dienst in Edit Modal) */}
      {quickAddShift && (() => {
        const qaConflicts = quickAddShift.assignedStaffIds
          .map((uid) => {
            const hit = findWorkerOverlap(
              uid,
              {
                date: quickAddShift.date,
                startTime: quickAddShift.startTime,
                endTimeApprox: quickAddShift.endTimeApprox,
              },
              shifts
            );
            return hit ? { uid, hit } : null;
          })
          .filter((x): x is { uid: string; hit: ShiftItem } => Boolean(x));

        const existingSameDay = shifts
          .filter(
            (s) =>
              s.date === quickAddShift.date &&
              (quickAddShift.assignedStaffIds.length === 0 ||
                s.assignedStaffIds.some((id) => quickAddShift.assignedStaffIds.includes(id)))
          )
          .sort((a, b) => a.startTime.localeCompare(b.startTime));

        const qaVenueDepts = getAbteilungenForKunde(quickAddShift.client, settings.departments).venueSpecific;

        return (
          <div className="mm-modal-scrim" role="dialog" aria-modal="true" onClick={() => setQuickAddShift(null)}>
            <div className="mm-modal-box" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
              <div className="ui-card-head">
                <div>
                  <h3 className="ui-section-title">
                    {quickAddShift.isSameDaySecondShift
                      ? lang === 'de'
                        ? `Weiterer Dienst · ${formatShortDate(quickAddShift.date, 'de')}`
                        : `2nd Shift · ${formatShortDate(quickAddShift.date, 'en')}`
                      : lang === 'de'
                        ? `Neuer Dienst · ${formatShortDate(quickAddShift.date, 'de')}`
                        : `New Shift · ${formatShortDate(quickAddShift.date, 'en')}`}
                  </h3>
                  <span className="ui-caption">
                    {lang === 'de'
                      ? 'Gleicher oder anderer Betrieb · andere Uhrzeit am selben Tag'
                      : 'Same or different venue · non-overlapping hours on the same day'}
                  </span>
                </div>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setQuickAddShift(null)}>
                  <X size={16} />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (qaConflicts.length > 0 || quickAddShift.assignedStaffIds.length === 0) return;
                  const cleanClient = quickAddShift.client.trim() || 'M&M Catering';
                  const cleanLocation = quickAddShift.location.trim() || 'Marktstraße 5, 2331 Vösendorf';
                  onCreateShift(
                    {
                      company: quickAddShift.company,
                      date: quickAddShift.date,
                      startTime: quickAddShift.startTime,
                      endTimeApprox: quickAddShift.endTimeApprox,
                      client: cleanClient,
                      location: cleanLocation,
                      mapsUrl: buildGoogleMapsSearchUrl(cleanLocation),
                      contactPerson: fullName(me),
                      contactPhone: me.phone || '+43 664 461 3282',
                      contactEmail: 'office@m-m.co.at',
                      dressCode: quickAddShift.dressCode,
                      department: quickAddShift.department || 'Service',
                      assignedStaffIds: [...quickAddShift.assignedStaffIds],
                      notes: quickAddShift.notes.trim(),
                    },
                    false
                  );
                  showToast(
                    lang === 'de'
                      ? `Dienst (${quickAddShift.startTime}–${quickAddShift.endTimeApprox} · ${cleanClient}) hinzugefügt.`
                      : `Shift (${quickAddShift.startTime}–${quickAddShift.endTimeApprox} · ${cleanClient}) added.`
                  );
                  setQuickAddShift(null);
                }}
                style={{ padding: 'var(--space-5) var(--space-6)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}
              >
                {existingSameDay.length > 0 && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      padding: '8px 11px',
                      borderRadius: 10,
                      border: '1px solid rgba(22, 101, 52, 0.28)',
                      background: 'rgba(22, 101, 52, 0.06)',
                      fontSize: 12,
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '4px 10px',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ color: '#166534' }}>
                      {lang === 'de' ? 'Bereits an diesem Tag:' : 'Already on this day:'}
                    </strong>
                    {existingSameDay.map((s) => (
                      <span key={s.id} style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        {s.startTime}–{s.endTimeApprox} ({s.client})
                      </span>
                    ))}
                  </div>
                )}

                {qaConflicts.length > 0 && (
                  <div
                    className="ui-alert ui-alert--danger"
                    role="alert"
                    style={{ gridColumn: '1 / -1', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5 }}>
                      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                      <div>
                        <strong>
                          {lang === 'de' ? 'Gleiche Uhrzeit belegt:' : 'Same hours booked:'}
                        </strong>{' '}
                        {qaConflicts
                          .map(({ uid, hit }) => {
                            const u = staff.find((s) => s.id === uid);
                            return `${u ? fullName(u) : uid} (${hit.startTime}–${hit.endTimeApprox} ${hit.client})`;
                          })
                          .join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => {
                        const free = suggestNextShiftSlot(
                          [quickAddShift.date],
                          quickAddShift.assignedStaffIds,
                          shifts,
                          '17:00',
                          '22:00'
                        );
                        setQuickAddShift({
                          ...quickAddShift,
                          startTime: free.startTime,
                          endTimeApprox: free.endTimeApprox,
                        });
                      }}
                    >
                      {lang === 'de' ? 'Freie Zeit' : 'Free Slot'}
                    </button>
                  </div>
                )}

                {/* 1-Click Time Preset Chips */}
                <div className="mm-kw-time-chips" style={{ gridColumn: '1 / -1' }}>
                  <span className="mm-kw-dept-chips-label">
                    {lang === 'de' ? 'Zeit:' : 'Hours:'}
                  </span>
                  {SHIFT_TIME_PRESETS.map((preset) => {
                    const active =
                      quickAddShift.startTime === preset.startTime &&
                      quickAddShift.endTimeApprox === preset.endTimeApprox;
                    return (
                      <button
                        key={`${preset.startTime}-${preset.endTimeApprox}`}
                        type="button"
                        className={`mm-kw-time-chip ${active ? 'is-active' : ''}`}
                        onClick={() =>
                          setQuickAddShift({
                            ...quickAddShift,
                            startTime: preset.startTime,
                            endTimeApprox: preset.endTimeApprox,
                          })
                        }
                      >
                        {preset.startTime}–{preset.endTimeApprox}
                      </button>
                    );
                  })}
                </div>

                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Ab (Uhr)' : 'From (24h)'}</label>
                  <TimePicker24
                    value={quickAddShift.startTime}
                    onChange={(next) => setQuickAddShift({ ...quickAddShift, startTime: next })}
                    lang={lang}
                  />
                </div>

                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Bis ca. (Uhr)' : 'Until (24h)'}</label>
                  <TimePicker24
                    value={quickAddShift.endTimeApprox}
                    onChange={(next) => setQuickAddShift({ ...quickAddShift, endTimeApprox: next })}
                    compareStartTime={quickAddShift.startTime}
                    lang={lang}
                  />
                </div>

                <div className="mm-auth-field">
                  <label>{t(lang, 'date')}</label>
                  <input
                    className="ui-input"
                    type="date"
                    value={quickAddShift.date}
                    onChange={(e) => setQuickAddShift({ ...quickAddShift, date: e.target.value })}
                  />
                </div>

                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Abteilung' : 'Department'}</label>
                  <AbteilungPicker
                    value={quickAddShift.department}
                    onChange={(next) => setQuickAddShift({ ...quickAddShift, department: next })}
                    selectedClient={quickAddShift.client}
                    extraDepartments={settings.departments}
                    lang={lang}
                  />
                </div>

                {qaVenueDepts.length > 0 && (
                  <div className="mm-kw-dept-chips" style={{ gridColumn: '1 / -1' }}>
                    {qaVenueDepts.map((dept) => {
                      const active = quickAddShift.department.toLowerCase() === dept.toLowerCase();
                      return (
                        <button
                          key={dept}
                          type="button"
                          className={`mm-kw-dept-chip ${active ? 'is-active' : ''}`}
                          onClick={() => setQuickAddShift({ ...quickAddShift, department: dept })}
                        >
                          {dept}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'client')}</label>
                  <KundenPicker
                    value={quickAddShift.client}
                    onChange={(next) => setQuickAddShift({ ...quickAddShift, client: next })}
                    onSelectEntry={(entry) =>
                      setQuickAddShift({
                        ...quickAddShift,
                        client: entry.client,
                        company: entry.company,
                        ...(entry.address ? { location: entry.address } : {}),
                        ...(entry.abteilungen && entry.abteilungen.length > 0
                          ? { department: entry.abteilungen[0] }
                          : {}),
                      })
                    }
                    extraEntries={shifts.map((s) => ({ client: s.client, address: s.location, company: s.company }))}
                    lang={lang}
                  />
                </div>

                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'location')}</label>
                  <StandortInput
                    value={quickAddShift.location}
                    onChange={(next) => setQuickAddShift({ ...quickAddShift, location: next })}
                    selectedClient={quickAddShift.client}
                    lang={lang}
                  />
                </div>

                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>
                    {lang === 'de'
                      ? `Mitarbeiter (${quickAddShift.assignedStaffIds.length})`
                      : `Staff (${quickAddShift.assignedStaffIds.length})`}
                  </label>
                  <MitarbeiterPicker
                    staff={activeStaff.filter((u) => u.role !== 'admin')}
                    selectedIds={quickAddShift.assignedStaffIds}
                    onToggle={(uid) =>
                      setQuickAddShift({
                        ...quickAddShift,
                        assignedStaffIds: quickAddShift.assignedStaffIds.includes(uid)
                          ? quickAddShift.assignedStaffIds.filter((id) => id !== uid)
                          : [...quickAddShift.assignedStaffIds, uid],
                      })
                    }
                    onSelectIds={(ids) => setQuickAddShift({ ...quickAddShift, assignedStaffIds: ids })}
                    getAvailableMatchCount={(uid) => (isWorkerAvailableOnDate(uid, quickAddShift.date) ? 1 : 0)}
                    getConflictLabel={(uid) => {
                      const hit = findWorkerOverlap(
                        uid,
                        {
                          date: quickAddShift.date,
                          startTime: quickAddShift.startTime,
                          endTimeApprox: quickAddShift.endTimeApprox,
                        },
                        shifts
                      );
                      return hit ? `${hit.startTime}–${hit.endTimeApprox} ${hit.client}` : null;
                    }}
                    selectedDateCount={1}
                    lang={lang}
                  />
                </div>

                <div
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: 8,
                    paddingTop: 4,
                  }}
                >
                  <button type="button" className="btn btn--secondary" onClick={() => setQuickAddShift(null)}>
                    {lang === 'de' ? 'Abbrechen' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="btn btn--orange"
                    disabled={qaConflicts.length > 0 || quickAddShift.assignedStaffIds.length === 0}
                  >
                    <Plus size={14} /> {lang === 'de' ? 'Dienst hinzufügen' : 'Add Shift'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
