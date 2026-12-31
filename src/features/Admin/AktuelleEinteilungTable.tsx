import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileText,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { formatShortDate, type AppLanguage } from '@mm/shared';
import {
  MM_COMPANY_LIST,
  fullName,
  type CompanySettings,
  type MmCompanyId,
  type ShiftItem,
  type StaffUser,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import { isNextDayTime } from '../../components/TimePicker24';
import {
  WORKER_COLOR_COUNT,
  assignDistinctThemesForRow,
  hashWorkerColorSlot,
  pickRandomShiftTheme,
} from '../../lib/colorPalette';
import { localizeDepartment } from '../../lib/i18n';
import { buildKwWeek, getIsoWeek, getIsoWeekFromIso, listKwWeeksForYear } from '../../lib/kwUtils';
import { openAdminKwSchedulePdf, openCateringDayPdf } from '../../lib/pdfExport';
import { suggestNextShiftSlot } from '../../lib/shiftConflictUtils';
import { getTodayIso } from '../Calendar/calendarUtils';
import './AktuelleEinteilungTable.css';

import type { AutoSaveBatchInfo } from './KwDienstplanBuilder';

export interface QuickAddShiftSeed {
  date: string;
  company: MmCompanyId;
  client: string;
  location: string;
  department: string;
  startTime: string;
  endTimeApprox: string;
  assignedStaffIds: string[];
  isSameDaySecondShift: boolean;
}

interface AktuelleEinteilungTableProps {
  lang: AppLanguage;
  shifts: ShiftItem[];
  /** Live auto-save status from KwDienstplanBuilder */
  autoSaveInfo?: AutoSaveBatchInfo | null;
  onSendPushNotifications?: () => void;
  onStartNewShiftSlot?: () => void;
  onAddSecondShiftSameDay?: () => void;
  onChangePlan?: () => void;
  onQuickAddShift?: (seed: QuickAddShiftSeed) => void;
  staff: StaffUser[];
  activeStaff: StaffUser[];
  settings: CompanySettings;
  showJumpToKwBtn?: boolean;
  onJumpToKwPlanner?: () => void;
  isWorkerAvailableOnDate: (userId: string, isoDate: string) => boolean;
  onEditShift: (shift: ShiftItem) => void;
  onDuplicateShift: (shift: ShiftItem) => void;
  onDeleteShift: (shiftId: string) => void;
}

const WEEKDAY_SHORT_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function normalizeVenueKey(client: string, location: string): string {
  const cleanClient = client.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanLoc = location.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${cleanClient}|${cleanLoc}`;
}

function compactWorkerName(u: StaffUser): string {
  const lastInitial = u.lastName?.trim() ? ` ${u.lastName.trim()[0]}.` : '';
  return `${u.firstName}${lastInitial}`;
}

function formatDayShort(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

export default function AktuelleEinteilungTable({
  lang,
  shifts,
  autoSaveInfo = null,
  onSendPushNotifications,
  onStartNewShiftSlot,
  onAddSecondShiftSameDay,
  onChangePlan,
  onQuickAddShift,
  staff,
  activeStaff,
  settings,
  showJumpToKwBtn = false,
  onJumpToKwPlanner,
  isWorkerAvailableOnDate,
  onEditShift,
  onDuplicateShift,
  onDeleteShift,
}: AktuelleEinteilungTableProps) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const [viewMode, setViewMode] = useState<'matrix' | 'list'>('matrix');
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState<'all' | MmCompanyId>('all');
  const [staffFilter, setStaffFilter] = useState<string>('all');

  // Guaranteed distinct color slot (0..15) per worker from curated 16-color palette
  const workerColorMap = useMemo(() => {
    const map = new Map<string, number>();
    const sorted = [...staff].sort((a, b) => fullName(a).localeCompare(fullName(b), 'de'));
    sorted.forEach((u, idx) => {
      map.set(u.id, idx % WORKER_COLOR_COUNT);
    });
    return map;
  }, [staff]);

  const getWorkerColorSlot = (u: StaffUser): number =>
    workerColorMap.get(u.id) ?? hashWorkerColorSlot(`${u.firstName}|${u.lastName}|${u.id}`);

  // Available KWs present in shifts (sorted chronologically)
  const kwSummaryList = useMemo(() => {
    const map = new Map<string, { year: number; kw: number; label: string; count: number; sortKey: string }>();
    for (const s of shifts) {
      const info = getIsoWeekFromIso(s.date);
      const key = `${info.year}-${info.kw}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          year: info.year,
          kw: info.kw,
          label: info.label,
          count: 1,
          sortKey: `${info.year}-${String(info.kw).padStart(2, '0')}`,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [shifts]);

  // Default active KW: pick the first upcoming KW with shifts, or next week
  const initialKw = useMemo(() => {
    const upcoming = [...shifts]
      .filter((s) => s.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (upcoming) {
      const info = getIsoWeekFromIso(upcoming.date);
      return { year: info.year, kw: info.kw };
    }
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 7);
    return getIsoWeek(nextDate);
  }, []);

  const [selectedKwYear, setSelectedKwYear] = useState<number>(initialKw.year);
  const [selectedKwNum, setSelectedKwNum] = useState<number>(initialKw.kw);
  const [listKwFilter, setListKwFilter] = useState<string>('all');

  // When a brand-new shift is added for a KW not currently viewed, keep user in control; ensure valid KW bounds
  const activeWeek = useMemo(() => {
    const maxKw = listKwWeeksForYear(selectedKwYear).length;
    return buildKwWeek(selectedKwYear, Math.min(Math.max(1, selectedKwNum), maxKw));
  }, [selectedKwYear, selectedKwNum]);

  // If shifts array starts empty and later loads with shifts, snap to first upcoming KW once
  const [didAutoSnap, setDidAutoSnap] = useState(shifts.length > 0);
  useEffect(() => {
    if (!didAutoSnap && shifts.length > 0) {
      const upcoming = [...shifts]
        .filter((s) => s.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      if (upcoming) {
        const info = getIsoWeekFromIso(upcoming.date);
        setSelectedKwYear(info.year);
        setSelectedKwNum(info.kw);
      }
      setDidAutoSnap(true);
    }
  }, [didAutoSnap, shifts, todayIso]);

  // Auto-snap Aktuelle Einteilung to the KW being actively auto-saved below so changes appear IMMEDIATELY!
  useEffect(() => {
    if (autoSaveInfo && autoSaveInfo.shiftCount > 0) {
      setSelectedKwYear(autoSaveInfo.kwYear);
      setSelectedKwNum(autoSaveInfo.kwNum);
    }
  }, [autoSaveInfo?.kwYear, autoSaveInfo?.kwNum, autoSaveInfo?.shiftCount]);

  const stepKw = (delta: number) => {
    let nextYear = selectedKwYear;
    let nextKw = selectedKwNum + delta;
    if (nextKw < 1) {
      nextYear -= 1;
      nextKw = listKwWeeksForYear(nextYear).length;
    } else {
      const maxThisYear = listKwWeeksForYear(nextYear).length;
      if (nextKw > maxThisYear) {
        nextYear += 1;
        nextKw = 1;
      }
    }
    setSelectedKwYear(nextYear);
    setSelectedKwNum(nextKw);
  };

  // Base filtered shifts (by search, company, worker)
  const baseFilteredShifts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...shifts]
      .filter((s) => {
        if (companyFilter !== 'all' && (s.company || 'catering') !== companyFilter) return false;
        if (staffFilter !== 'all' && !s.assignedStaffIds.includes(staffFilter)) return false;
        if (!q) return true;
        const workerText = s.assignedStaffIds
          .map((id) => staff.find((u) => u.id === id))
          .filter((u): u is StaffUser => Boolean(u))
          .map((u) => `${fullName(u)} ${u.username}`)
          .join(' ')
          .toLowerCase();
        const kwText = getIsoWeekFromIso(s.date).label.toLowerCase();
        return (
          s.client.toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          workerText.includes(q) ||
          kwText.includes(q) ||
          s.date.includes(q)
        );
      })
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  }, [shifts, staff, search, companyFilter, staffFilter]);

  // Shifts in the selected KW for the compact KW Matrix
  const activeWeekDateSet = useMemo(() => new Set(activeWeek.dates), [activeWeek.dates]);
  const matrixShifts = useMemo(
    () => baseFilteredShifts.filter((s) => activeWeekDateSet.has(s.date)),
    [baseFilteredShifts, activeWeekDateSet]
  );

  // Group matrix rows by (Client + Location + Company) so multiple days at e.g. Rainer Hotel share ONE compact row!
  const matrixVenueRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        client: string;
        location: string;
        company: MmCompanyId;
        byDate: Record<string, ShiftItem[]>;
        totalWorkers: number;
      }
    >();

    for (const s of matrixShifts) {
      const comp: MmCompanyId = s.company || 'catering';
      // Group strictly by venue (client + location) so morning & evening shifts at e.g. Rainer Hotel stay in ONE venue row!
      const key = normalizeVenueKey(s.client, s.location);
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          client: s.client,
          location: s.location,
          company: comp,
          byDate: {},
          totalWorkers: 0,
        };
        map.set(key, row);
      }
      if (!row.byDate[s.date]) row.byDate[s.date] = [];
      row.byDate[s.date].push(s);
      row.totalWorkers += s.assignedStaffIds.length;
    }

    // Sort multiple time boxes inside each venue+day cell chronologically (Morning above Afternoon above Evening)
    for (const row of map.values()) {
      for (const list of Object.values(row.byDate)) {
        list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      }
    }

    return Array.from(map.values()).sort((a, b) => a.client.localeCompare(b.client, 'de'));
  }, [matrixShifts]);

  // Shifts for the compact List view
  const listShifts = useMemo(() => {
    if (listKwFilter === 'all') return baseFilteredShifts;
    return baseFilteredShifts.filter((s) => {
      const info = getIsoWeekFromIso(s.date);
      return `${info.year}-${info.kw}` === listKwFilter;
    });
  }, [baseFilteredShifts, listKwFilter]);

  const shownShiftCount = viewMode === 'matrix' ? matrixShifts.length : listShifts.length;
  const shownAssignedCount = (viewMode === 'matrix' ? matrixShifts : listShifts).reduce(
    (sum, s) => sum + s.assignedStaffIds.length,
    0
  );

  const wdLabels = lang === 'de' ? WEEKDAY_SHORT_DE : WEEKDAY_SHORT_EN;

  const resolveWorkers = (ids: string[]): StaffUser[] =>
    ids
      .map((id) => staff.find((u) => u.id === id))
      .filter((u): u is StaffUser => Boolean(u));

  const exportShiftPdf = (s: ShiftItem) => {
    const assigned = resolveWorkers(s.assignedStaffIds);
    openCateringDayPdf({
      date: s.date,
      company: s.company || 'catering',
      client: s.client,
      location: s.location,
      contactPerson: s.contactPerson,
      contactPhone: s.contactPhone,
      dressCode: s.dressCode,
      notes: s.notes || '',
      rows: assigned.map((u) => ({
        staffName: fullName(u),
        username: u.username,
        department: s.department,
        startTime: s.startTime,
        endTimeApprox: s.endTimeApprox,
        available: isWorkerAvailableOnDate(u.id, s.date),
      })),
      settings,
      lang,
    });
  };

  const handleDownloadAdminKwPdf = () => {
    if (viewMode === 'matrix') {
      openAdminKwSchedulePdf({
        shifts: matrixShifts,
        staff,
        settings,
        lang,
        kwYear: selectedKwYear,
        kwNum: selectedKwNum,
        titleLabel: `${activeWeek.label} (${formatDayShort(activeWeek.startIso)}–${formatDayShort(activeWeek.endIso)})`,
      });
      return;
    }
    openAdminKwSchedulePdf({
      shifts: listShifts,
      staff,
      settings,
      lang,
      titleLabel:
        listKwFilter !== 'all'
          ? kwSummaryList.find((k) => `${k.year}-${k.kw}` === listKwFilter)?.label
          : lang === 'de'
            ? 'Kompletter Dienstplan'
            : 'Complete Schedule',
    });
  };

  return (
    <section className="card mm-et-card">
      {/* COMPACT TOP HEADER BAR */}
      <div className="mm-et-head">
        <div className="mm-et-head-row">
          <div className="mm-et-title-wrap">
            <h2 className="mm-et-title">
              {lang === 'de' ? 'Aktuelle Einteilung' : 'Current Schedule'}
            </h2>
            <span className="mm-et-pill">{shownShiftCount} {lang === 'de' ? 'Dienste' : 'Shifts'}</span>
            <span className="mm-et-pill mm-et-pill--green">
              {shownAssignedCount} {lang === 'de' ? 'Eingeteilt' : 'Assigned'}
            </span>
          </div>

          <div className="mm-et-head-right">
            <button
              type="button"
              className="mm-et-pdf-btn"
              disabled={shownShiftCount === 0}
              onClick={handleDownloadAdminKwPdf}
              title={lang === 'de' ? 'Aktuellen Dienstplan als PDF herunterladen' : 'Download current schedule as PDF'}
            >
              <Download size={12} aria-hidden="true" />
              <span>{lang === 'de' ? 'Dienstplan PDF' : 'Download PDF'}</span>
            </button>

            <div className="mm-et-view-switch" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'matrix'}
                className={`mm-et-view-btn ${viewMode === 'matrix' ? 'is-active' : ''}`}
                onClick={() => setViewMode('matrix')}
              >
                <LayoutGrid size={12} aria-hidden="true" />
                <span>{lang === 'de' ? 'KW-Tabelle' : 'KW Matrix'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'list'}
                className={`mm-et-view-btn ${viewMode === 'list' ? 'is-active' : ''}`}
                onClick={() => setViewMode('list')}
              >
                <List size={12} aria-hidden="true" />
                <span>{lang === 'de' ? 'Liste' : 'List'}</span>
              </button>
            </div>

            {showJumpToKwBtn && onJumpToKwPlanner && (
              <button
                type="button"
                className="btn btn--orange btn--sm mm-et-jump-btn"
                onClick={onJumpToKwPlanner}
              >
                <Plus size={13} aria-hidden="true" />
                <span>{lang === 'de' ? 'Planen' : 'Plan'}</span>
              </button>
            )}
          </div>
        </div>

        {/* COMPACT SINGLE FILTER & KW STRIP */}
        <div className="mm-et-controls">
          {viewMode === 'matrix' ? (
            <div className="mm-et-kw-nav">
              <button
                type="button"
                className="mm-et-kw-arrow"
                onClick={() => stepKw(-1)}
                aria-label={lang === 'de' ? 'Vorherige KW' : 'Previous week'}
              >
                <ChevronLeft size={13} />
              </button>
              <span className="mm-et-kw-current">
                <strong>{activeWeek.label}</strong>
                <span>
                  {formatDayShort(activeWeek.startIso)}–{formatDayShort(activeWeek.endIso)}
                </span>
              </span>
              <button
                type="button"
                className="mm-et-kw-arrow"
                onClick={() => stepKw(1)}
                aria-label={lang === 'de' ? 'Nächste KW' : 'Next week'}
              >
                <ChevronRight size={13} />
              </button>
            </div>
          ) : (
            <select
              className="ui-select mm-et-select"
              value={listKwFilter}
              onChange={(e) => setListKwFilter(e.target.value)}
              aria-label="KW Filter"
            >
              <option value="all">{lang === 'de' ? 'Alle KW' : 'All KW'}</option>
              {kwSummaryList.map((k) => (
                <option key={`${k.year}-${k.kw}`} value={`${k.year}-${k.kw}`}>
                  {k.label} ({k.year}) · {k.count}
                </option>
              ))}
            </select>
          )}

          {/* Quick 1-click KW Jump Chips for weeks that have shifts */}
          {viewMode === 'matrix' && kwSummaryList.length > 0 && (
            <div className="mm-et-kw-chips">
              {kwSummaryList.map((k) => {
                const isCur = k.year === selectedKwYear && k.kw === selectedKwNum;
                return (
                  <button
                    key={`${k.year}-${k.kw}`}
                    type="button"
                    className={`mm-et-kw-chip ${isCur ? 'is-active' : ''}`}
                    onClick={() => {
                      setSelectedKwYear(k.year);
                      setSelectedKwNum(k.kw);
                    }}
                  >
                    {k.label} <em>({k.count})</em>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mm-et-search">
            <Search size={12} aria-hidden="true" className="mm-et-search-icon" />
            <input
              type="text"
              className="ui-input"
              placeholder={lang === 'de' ? 'Ort, Kunde, Name…' : 'Place, client, name…'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="ui-select mm-et-select"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label={lang === 'de' ? 'Mitarbeiter Filter' : 'Staff Filter'}
          >
            <option value="all">{lang === 'de' ? 'Alle Mitarbeiter' : 'All Staff'}</option>
            {activeStaff
              .filter((u) => u.role !== 'admin')
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {fullName(u)}
                </option>
              ))}
          </select>

          <div className="mm-et-co-pills">
            <button
              type="button"
              className={`mm-et-co-pill ${companyFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setCompanyFilter('all')}
            >
              {lang === 'de' ? 'Alle' : 'All'}
            </button>
            {MM_COMPANY_LIST.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`mm-et-co-pill ${companyFilter === c.id ? 'is-active' : ''}`}
                onClick={() => setCompanyFilter(c.id)}
              >
                <span className="mm-et-co-dot" style={{ background: c.color }} aria-hidden="true" />
                <span>{c.shortName.replace(/^M\s*&\s*M\s*/i, '')}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== VIEW 1: COMPACT COLOR-CODED KW MATRIX TABLE ==================== */}
      {viewMode === 'matrix' ? (
        <div className="mm-et-scroll">
          {matrixVenueRows.length === 0 ? (
            <div className="mm-et-empty">
              <span>
                {lang === 'de'
                  ? `Keine Dienste in ${activeWeek.label} (${formatDayShort(activeWeek.startIso)}–${formatDayShort(activeWeek.endIso)}).`
                  : `No shifts in ${activeWeek.label} (${formatDayShort(activeWeek.startIso)}–${formatDayShort(activeWeek.endIso)}).`}
              </span>
              {kwSummaryList.length > 0 && (
                <div className="mm-et-empty-jumps">
                  {kwSummaryList.map((k) => (
                    <button
                      key={`${k.year}-${k.kw}`}
                      type="button"
                      className="mm-et-kw-chip"
                      onClick={() => {
                        setSelectedKwYear(k.year);
                        setSelectedKwNum(k.kw);
                      }}
                    >
                      {k.label} ({k.count})
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <table className="mm-et-matrix">
              <thead>
                <tr>
                  <th className="mm-et-th-venue">
                    <span className="mm-et-th-kw-tag">{activeWeek.label}</span>
                    <span>{lang === 'de' ? 'Kunde / Ort' : 'Client / Place'}</span>
                  </th>
                  {activeWeek.dates.map((iso, idx) => {
                    const isToday = iso === todayIso;
                    const dayShiftCount = matrixShifts.filter((s) => s.date === iso).length;
                    return (
                      <th key={iso} className={`mm-et-th-day ${isToday ? 'is-today' : ''}`}>
                        <span className="mm-et-th-wd">{wdLabels[idx]}</span>
                        <span className="mm-et-th-dt">{formatDayShort(iso)}</span>
                        {dayShiftCount > 0 && <span className="mm-et-th-cnt">{dayShiftCount}</span>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {matrixVenueRows.map((row) => {
                  const rowThemesByDate = assignDistinctThemesForRow(row.byDate, activeWeek.dates);
                  return (
                  <tr key={row.key} className={`mm-et-mrow mm-et-mrow--${row.company}`}>
                    <td className="mm-et-td-venue">
                      <div className="mm-et-venue-name" title={row.client}>
                        {renderMmText(row.client)}
                      </div>
                      <div className="mm-et-venue-meta">
                        <span className={`mm-et-co-tag mm-et-co-tag--${row.company}`}>
                          {row.company === 'management'
                            ? 'Management'
                            : row.company === 'foodworks'
                              ? 'Foodworks'
                              : 'Catering'}
                        </span>
                        <span className="mm-et-venue-loc" title={row.location}>
                          {row.location}
                        </span>
                      </div>
                    </td>

                    {activeWeek.dates.map((iso) => {
                      const cellShifts = row.byDate[iso] ?? [];
                      const cellThemes = rowThemesByDate[iso] ?? [];
                      const isToday = iso === todayIso;
                      const openCellQuickAdd = () => {
                        if (!onQuickAddShift) return;
                        const lastShift = cellShifts[cellShifts.length - 1];
                        const seededStaffIds =
                          cellShifts.length > 0
                            ? Array.from(new Set(cellShifts.flatMap((cs) => cs.assignedStaffIds)))
                            : staffFilter !== 'all'
                              ? [staffFilter]
                              : [];
                        const suggested = suggestNextShiftSlot([iso], seededStaffIds, shifts);
                        const fallbackDept =
                          lastShift?.department ||
                          Object.values(row.byDate)[0]?.[0]?.department ||
                          settings.departments[0] ||
                          'Service';
                        onQuickAddShift({
                          date: iso,
                          company: row.company,
                          client: row.client,
                          location: row.location,
                          department: fallbackDept,
                          startTime: suggested.startTime,
                          endTimeApprox: suggested.endTimeApprox,
                          assignedStaffIds: seededStaffIds,
                          isSameDaySecondShift: cellShifts.length > 0,
                        });
                      };

                      return (
                        <td
                          key={iso}
                          className={`mm-et-td-day ${isToday ? 'is-today' : ''} ${cellShifts.length === 0 ? 'is-empty' : ''}`}
                        >
                          {cellShifts.length === 0 ? (
                            onQuickAddShift ? (
                              <button
                                type="button"
                                className="mm-et-cell-empty-add"
                                onClick={openCellQuickAdd}
                                title={
                                  lang === 'de'
                                    ? `Dienst am ${formatDayShort(iso)} bei ${row.client} hinzufügen`
                                    : `Add shift on ${formatDayShort(iso)} at ${row.client}`
                                }
                                aria-label={
                                  lang === 'de'
                                    ? `Dienst am ${formatDayShort(iso)} hinzufügen`
                                    : `Add shift on ${formatDayShort(iso)}`
                                }
                              >
                                <span className="mm-et-dash" aria-hidden="true" />
                                <span className="mm-et-empty-plus" aria-hidden="true">
                                  <Plus size={12} />
                                </span>
                              </button>
                            ) : (
                              <span className="mm-et-dash" aria-hidden="true" />
                            )
                          ) : (
                            <div className="mm-et-cell-stack">
                              {cellShifts.map((s, sIdx) => {
                                const workers = resolveWorkers(s.assignedStaffIds);
                                const theme = cellThemes[sIdx];
                                return (
                                  <button
                                    key={s.id}
                                    type="button"
                                    className={`mm-et-slot mm-et-theme--${theme}`}
                                    onClick={() => onEditShift({ ...s })}
                                    title={`${s.client} · ${s.startTime}–${s.endTimeApprox} · ${s.department} · ${workers.map((w) => fullName(w)).join(', ')}`}
                                  >
                                    <div className="mm-et-slot-top">
                                      <span className="mm-et-slot-time">
                                        {s.startTime}–{s.endTimeApprox}
                                      </span>
                                      <span className="mm-et-slot-dept">
                                        {localizeDepartment(s.department, lang)}
                                      </span>
                                    </div>
                                    <div className="mm-et-slot-people mm-et-slot-people--vertical">
                                      {workers.length === 0 ? (
                                        <span className="mm-et-open-tag">
                                          {lang === 'de' ? 'Offen' : 'Open'}
                                        </span>
                                      ) : (
                                        workers.map((w) => {
                                          const slot = getWorkerColorSlot(w);
                                          const isHit = staffFilter === w.id;
                                          return (
                                            <span
                                              key={w.id}
                                              className={`mm-et-person mm-et-person--row mm-et-person--c${slot} ${isHit ? 'is-hit' : ''}`}
                                              title={fullName(w)}
                                            >
                                              {compactWorkerName(w)}
                                            </span>
                                          );
                                        })
                                      )}
                                    </div>
                                  </button>
                                );
                              })}

                              {onQuickAddShift && (
                                <button
                                  type="button"
                                  className="mm-et-cell-add-btn"
                                  onClick={openCellQuickAdd}
                                  title={
                                    lang === 'de'
                                      ? 'Weiteren Dienst am selben Tag hinzufügen (z.B. Abendschicht)'
                                      : 'Add another shift on the same day (e.g. evening shift)'
                                  }
                                >
                                  <Plus size={11} aria-hidden="true" />
                                  <span>{lang === 'de' ? '2. Dienst' : '2nd Shift'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* ==================== VIEW 2: ULTRA-COMPACT COLORED LIST VIEW ==================== */
        <div className="mm-et-scroll">
          {listShifts.length === 0 ? (
            <div className="mm-et-empty">
              {lang === 'de' ? 'Keine passenden Dienste gefunden.' : 'No matching shifts found.'}
            </div>
          ) : (
            <table className="mm-et-list-table">
              <thead>
                <tr>
                  <th>KW · {lang === 'de' ? 'Datum & Zeit' : 'Date & Time'}</th>
                  <th>{lang === 'de' ? 'Kunde & Ort' : 'Client & Location'}</th>
                  <th>{lang === 'de' ? 'Abteilung' : 'Dept'}</th>
                  <th>{lang === 'de' ? 'Mitarbeiter' : 'Staff'}</th>
                  <th style={{ textAlign: 'right' }}>{lang === 'de' ? 'Aktionen' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {listShifts.map((s) => {
                  const kw = getIsoWeekFromIso(s.date);
                  const comp = s.company || 'catering';
                  const theme = pickRandomShiftTheme(s);
                  const isToday = s.date === todayIso;
                  const isPast = s.date < todayIso;
                  const workers = resolveWorkers(s.assignedStaffIds);

                  return (
                    <tr
                      key={s.id}
                      className={`mm-et-lrow mm-et-mrow--${comp} ${isToday ? 'is-today' : ''} ${isPast ? 'is-past' : ''}`}
                    >
                      <td className="mm-et-lt-when">
                        <span className="mm-et-kw-mini">{kw.label}</span>
                        <strong>{formatShortDate(s.date, lang)}</strong>
                        <span className="mm-et-lt-time">
                          <Clock size={10} aria-hidden="true" />
                          {s.startTime}–{s.endTimeApprox}
                          {isNextDayTime(s.startTime, s.endTimeApprox) ? ' +1' : ''}
                        </span>
                      </td>

                      <td className="mm-et-lt-where">
                        <div className="mm-et-lt-client-row">
                          <strong>{renderMmText(s.client)}</strong>
                          <CompanyBadge company={s.company} short />
                        </div>
                        <span className="mm-et-lt-loc">
                          <MapPin size={10} aria-hidden="true" /> {renderMmText(s.location)}
                        </span>
                      </td>

                      <td className="mm-et-lt-dept">
                        <span className={`mm-et-dept-badge mm-et-theme--${theme}`}>
                          {localizeDepartment(s.department, lang)}
                        </span>
                      </td>

                      <td className="mm-et-lt-who">
                        <div className="mm-et-slot-people">
                          <span className="mm-et-count-mini">{workers.length}</span>
                          {workers.map((w) => {
                            const slot = getWorkerColorSlot(w);
                            const isHit = staffFilter === w.id;
                            return (
                              <span
                                key={w.id}
                                className={`mm-et-person mm-et-person--c${slot} ${isHit ? 'is-hit' : ''}`}
                              >
                                {fullName(w)}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      <td className="mm-et-lt-actions">
                        <div className="mm-et-act-btns">
                          {onQuickAddShift && (
                            <button
                              type="button"
                              className="mm-et-icon-btn mm-et-icon-btn--add"
                              title={lang === 'de' ? 'Weiteren Dienst am selben Tag hinzufügen' : 'Add another shift on the same day'}
                              onClick={() => {
                                const suggested = suggestNextShiftSlot([s.date], s.assignedStaffIds, shifts);
                                onQuickAddShift({
                                  date: s.date,
                                  company: s.company || 'catering',
                                  client: s.client,
                                  location: s.location,
                                  department: s.department,
                                  startTime: suggested.startTime,
                                  endTimeApprox: suggested.endTimeApprox,
                                  assignedStaffIds: [...s.assignedStaffIds],
                                  isSameDaySecondShift: true,
                                });
                              }}
                            >
                              <Plus size={12} />
                            </button>
                          )}
                          <button type="button" className="mm-et-icon-btn" title="PDF" onClick={() => exportShiftPdf(s)}>
                            <FileText size={12} />
                          </button>
                          <button type="button" className="mm-et-icon-btn" title={lang === 'de' ? 'Bearbeiten' : 'Edit'} onClick={() => onEditShift({ ...s })}>
                            <Edit3 size={12} />
                          </button>
                          <button type="button" className="mm-et-icon-btn" title={lang === 'de' ? 'Duplizieren' : 'Duplicate'} onClick={() => onDuplicateShift(s)}>
                            <Copy size={12} />
                          </button>
                          <button type="button" className="mm-et-icon-btn mm-et-icon-btn--del" title={lang === 'de' ? 'Löschen' : 'Delete'} onClick={() => onDeleteShift(s.id)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* LIVE AUTO-SAVED BAR — shows live auto-save status + Orange Push Notification Send button */}
      {(autoSaveInfo || (onSendPushNotifications && matrixShifts.length > 0)) && (
        <div
          className={`mm-et-draft-bar ${autoSaveInfo ? 'is-autosaved' : ''}`}
          role="region"
          aria-label={lang === 'de' ? 'Dienstplan Status' : 'Schedule Status'}
        >
          <div className="mm-et-draft-bar-info">
            {autoSaveInfo ? (
              <>
                <CheckCircle2 size={15} style={{ color: '#166534', flexShrink: 0 }} aria-hidden="true" />
                <span>
                  <strong>
                    {lang === 'de'
                      ? `Automatisch gespeichert · ${autoSaveInfo.shiftCount} ${autoSaveInfo.shiftCount === 1 ? 'Dienst' : 'Dienste'} (${autoSaveInfo.kwLabel})`
                      : `Auto-saved live · ${autoSaveInfo.shiftCount} ${autoSaveInfo.shiftCount === 1 ? 'shift' : 'shifts'} (${autoSaveInfo.kwLabel})`}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <BellRing size={14} style={{ color: '#e85b2a', flexShrink: 0 }} aria-hidden="true" />
                <span>
                  <strong>{activeWeek.label}</strong>{' '}
                  <span className="mm-et-draft-sub">
                    {lang === 'de'
                      ? `${matrixShifts.length} Dienste gespeichert · bereit für Push-Benachrichtigung`
                      : `${matrixShifts.length} shifts saved · ready to send push notification`}
                  </span>
                </span>
              </>
            )}
          </div>

          <div className="mm-et-draft-bar-actions">
            {autoSaveInfo && onAddSecondShiftSameDay && (
              <button
                type="button"
                className="btn btn--secondary btn--sm mm-et-second-shift-btn"
                onClick={onAddSecondShiftSameDay}
                title={
                  lang === 'de'
                    ? 'Weiteren Dienst am selben Tag für dieselben Mitarbeiter (z.B. Abendschicht) anlegen'
                    : 'Add a 2nd shift on the same day for the same staff (e.g. evening shift)'
                }
              >
                <Plus size={13} aria-hidden="true" />
                <span>{lang === 'de' ? '2. Dienst (selber Tag)' : '2nd Shift (Same Day)'}</span>
              </button>
            )}
            {autoSaveInfo && onChangePlan && (
              <button type="button" className="btn btn--secondary btn--sm" onClick={onChangePlan}>
                <Edit3 size={13} aria-hidden="true" />
                <span>{lang === 'de' ? 'Plan ändern' : 'Change Plan'}</span>
              </button>
            )}
            {autoSaveInfo && onStartNewShiftSlot && (
              <button type="button" className="btn btn--secondary btn--sm" onClick={onStartNewShiftSlot}>
                <Plus size={13} aria-hidden="true" />
                <span>{lang === 'de' ? 'Neuer Dienst' : 'New Shift'}</span>
              </button>
            )}
            {onSendPushNotifications && (
              <button
                type="button"
                className="btn btn--orange btn--sm mm-et-draft-save-btn"
                onClick={onSendPushNotifications}
              >
                <Send size={13} aria-hidden="true" />
                <span>
                  {lang === 'de' ? 'Push-Benachrichtigung senden' : 'Send Push Notification'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
