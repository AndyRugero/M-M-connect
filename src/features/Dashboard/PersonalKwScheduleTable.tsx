import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Download, History, MapPin } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import type { MmCompanyId, ShiftItem } from '../../types/mmTypes';
import { renderMmText } from '../../components/MmBrand';
import { isNextDayTime } from '../../components/TimePicker24';
import { localizeDepartment } from '../../lib/i18n';
import { buildKwWeek, getIsoWeek, getIsoWeekFromIso, listKwWeeksForYear } from '../../lib/kwUtils';
import { getTodayIso } from '../Calendar/calendarUtils';
import './PersonalKwScheduleTable.css';

interface PersonalKwScheduleTableProps {
  lang: AppLanguage;
  shifts: ShiftItem[];
  selectedShiftId: string | null;
  confirmedShiftIds?: Set<string>;
  onSelectShiftForMap: (shift: ShiftItem, scrollToMap?: boolean) => void;
  onOpenFullCalendar: () => void;
  onDownloadPdf: (subset?: ShiftItem[], label?: string) => void;
}

const WEEKDAY_SHORT_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getDepartmentTone(dept: string): 'kitchen' | 'specialty' | 'service' | 'logistics' | 'neutral' {
  const d = dept.toLowerCase();
  if (d.includes('halal') || d.includes('patisserie') || d.includes('bäckerei') || d.includes('pre-cut') || d.includes('pat')) {
    return 'specialty';
  }
  if (d.includes('küche') || d.includes('koch') || d.includes('produktion') || d.includes('kantine')) {
    return 'kitchen';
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
    return 'service';
  }
  if (d.includes('logistik') || d.includes('fahrer') || d.includes('abwasch') || d.includes('lager') || d.includes('aufbau') || d.includes('dispatch')) {
    return 'logistics';
  }
  return 'neutral';
}

function normalizeVenueKey(client: string, location: string): string {
  const cleanClient = client.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanLoc = location.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${cleanClient}|${cleanLoc}`;
}

function formatDayShort(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

export default function PersonalKwScheduleTable({
  lang,
  shifts,
  selectedShiftId,
  confirmedShiftIds,
  onSelectShiftForMap,
  onOpenFullCalendar,
  onDownloadPdf,
}: PersonalKwScheduleTableProps) {
  const todayIso = useMemo(() => getTodayIso(), []);

  // All KWs where this worker has at least one shift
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

  // Pick the first upcoming KW with shifts (or next week)
  const initialKw = useMemo(() => {
    const upcoming = [...shifts]
      .filter((s) => s.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (upcoming) {
      const info = getIsoWeekFromIso(upcoming.date);
      return { year: info.year, kw: info.kw };
    }
    if (shifts.length > 0) {
      const first = [...shifts].sort((a, b) => a.date.localeCompare(b.date))[0];
      const info = getIsoWeekFromIso(first.date);
      return { year: info.year, kw: info.kw };
    }
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 7);
    return getIsoWeek(nextDate);
  }, []);

  const [selectedKwYear, setSelectedKwYear] = useState<number>(initialKw.year);
  const [selectedKwNum, setSelectedKwNum] = useState<number>(initialKw.kw);
  const [mobileDayFilter, setMobileDayFilter] = useState<string | null>(null);

  const activeWeek = useMemo(() => {
    const maxKw = listKwWeeksForYear(selectedKwYear).length;
    return buildKwWeek(selectedKwYear, Math.min(Math.max(1, selectedKwNum), maxKw));
  }, [selectedKwYear, selectedKwNum]);

  useEffect(() => {
    setMobileDayFilter(null);
  }, [selectedKwYear, selectedKwNum]);

  // If shifts load later, snap once to the first upcoming KW
  const [didSnap, setDidSnap] = useState(shifts.length > 0);
  useEffect(() => {
    if (!didSnap && shifts.length > 0) {
      const upcoming = [...shifts]
        .filter((s) => s.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? shifts[0];
      if (upcoming) {
        const info = getIsoWeekFromIso(upcoming.date);
        setSelectedKwYear(info.year);
        setSelectedKwNum(info.kw);
      }
      setDidSnap(true);
    }
  }, [didSnap, shifts, todayIso]);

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

  const activeWeekDateSet = useMemo(() => new Set(activeWeek.dates), [activeWeek.dates]);
  const weekShifts = useMemo(
    () =>
      shifts
        .filter((s) => activeWeekDateSet.has(s.date))
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)),
    [shifts, activeWeekDateSet]
  );

  // Group worker's week shifts by venue so multiple days or time slots at one place stay in one clean row
  const venueRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        client: string;
        location: string;
        company: MmCompanyId;
        byDate: Record<string, ShiftItem[]>;
      }
    >();

    for (const s of weekShifts) {
      const comp: MmCompanyId = s.company || 'catering';
      const key = normalizeVenueKey(s.client, s.location);
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          client: s.client,
          location: s.location,
          company: comp,
          byDate: {},
        };
        map.set(key, row);
      }
      if (!row.byDate[s.date]) row.byDate[s.date] = [];
      row.byDate[s.date].push(s);
    }

    for (const row of map.values()) {
      for (const list of Object.values(row.byDate)) {
        list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      }
    }

    return Array.from(map.values()).sort((a, b) => a.client.localeCompare(b.client, 'de'));
  }, [weekShifts]);

  const wdLabels = lang === 'de' ? WEEKDAY_SHORT_DE : WEEKDAY_SHORT_EN;

  const mobileVisibleShifts = useMemo(() => {
    if (!mobileDayFilter) return weekShifts;
    return weekShifts.filter((s) => s.date === mobileDayFilter);
  }, [weekShifts, mobileDayFilter]);

  return (
    <section className="card mm-pkw-card" aria-label={lang === 'de' ? 'Mein Dienstplan' : 'My Dienstplan'}>
      {/* ULTRA-COMPACT SINGLE-ROW HEADER — minimal vertical height so the calendar dominates */}
      <div className="mm-pkw-head">
        <div className="mm-pkw-head-inline">
          <div className="mm-pkw-left-group">
            <h2 className="mm-pkw-title">
              {lang === 'de' ? 'Mein Dienstplan' : 'My Dienstplan'}
            </h2>

            <div className="mm-pkw-kw-nav">
              <button
                type="button"
                className="mm-pkw-kw-arrow"
                onClick={() => stepKw(-1)}
                aria-label={lang === 'de' ? 'Vorherige KW' : 'Previous week'}
              >
                <ChevronLeft size={13} />
              </button>
              <span className="mm-pkw-kw-current">
                <strong>{activeWeek.label}</strong>
                <span>
                  {formatDayShort(activeWeek.startIso)}–{formatDayShort(activeWeek.endIso)}
                </span>
              </span>
              <button
                type="button"
                className="mm-pkw-kw-arrow"
                onClick={() => stepKw(1)}
                aria-label={lang === 'de' ? 'Nächste KW' : 'Next week'}
              >
                <ChevronRight size={13} />
              </button>
            </div>

            {kwSummaryList.length > 0 && (
              <div className="mm-pkw-kw-chips">
                {kwSummaryList.map((k) => {
                  const isCur = k.year === selectedKwYear && k.kw === selectedKwNum;
                  return (
                    <button
                      key={`${k.year}-${k.kw}`}
                      type="button"
                      className={`mm-pkw-kw-chip ${isCur ? 'is-active' : ''}`}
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
          </div>

          <div className="mm-pkw-head-actions">
            <button
              type="button"
              className="mm-pkw-pdf-btn"
              disabled={shifts.length === 0}
              title={lang === 'de' ? 'Dienstplan als PDF herunterladen' : 'Download schedule as PDF'}
              onClick={() =>
                onDownloadPdf(
                  weekShifts.length > 0 ? weekShifts : shifts,
                  `${activeWeek.label} (${formatDayShort(activeWeek.startIso)}–${formatDayShort(activeWeek.endIso)})`
                )
              }
            >
              <Download size={12} aria-hidden="true" />
              <span>{lang === 'de' ? 'PDF' : 'PDF'}</span>
            </button>
            <button
              type="button"
              className="mm-pkw-cal-btn"
              onClick={onOpenFullCalendar}
            >
              <History size={12} aria-hidden="true" />
              <span>{lang === 'de' ? 'Verlauf' : 'History'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* PHONE FULL-FIT 7-DAY KW CALENDAR (<= 719px — ALL 7 DAYS FIT 100% WIDTH, ZERO CUTOFF) */}
      <div className="mm-pkw-mobile">
        <div className="mm-pkw-mob-strip" role="tablist" aria-label={activeWeek.label}>
          {activeWeek.dates.map((iso, idx) => {
            const dayShifts = weekShifts.filter((s) => s.date === iso);
            const isToday = iso === todayIso;
            const isActiveDay = mobileDayFilter === iso;
            const hasShifts = dayShifts.length > 0;
            const allDone =
              hasShifts && dayShifts.every((s) => Boolean(confirmedShiftIds?.has(s.id)));
            return (
              <button
                key={iso}
                type="button"
                role="tab"
                aria-selected={isActiveDay}
                className={`mm-pkw-mob-day ${hasShifts ? 'has-shift' : ''} ${isToday ? 'is-today' : ''} ${isActiveDay ? 'is-active' : ''} ${allDone ? 'is-done' : ''}`}
                onClick={() => {
                  const nextFilter = isActiveDay ? null : iso;
                  setMobileDayFilter(nextFilter);
                  if (nextFilter && dayShifts[0]) {
                    onSelectShiftForMap(dayShifts[0], false);
                  }
                }}
              >
                <span className="mm-pkw-mob-wd">{wdLabels[idx]}</span>
                <span className="mm-pkw-mob-num">{iso.slice(8, 10)}</span>
                {hasShifts ? (
                  <span className="mm-pkw-mob-time">{dayShifts[0].startTime}</span>
                ) : (
                  <span className="mm-pkw-mob-empty-dot" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {mobileDayFilter && (
          <div className="mm-pkw-mob-filter-bar">
            <span>
              {activeWeek.label} · {formatDayShort(mobileDayFilter)}
            </span>
            <button
              type="button"
              className="mm-pkw-mob-reset"
              onClick={() => setMobileDayFilter(null)}
            >
              {lang === 'de' ? 'Ganze Woche' : 'Full Week'}
            </button>
          </div>
        )}

        {mobileVisibleShifts.length === 0 ? (
          <div className="mm-pkw-empty">
            <span>
              {mobileDayFilter
                ? lang === 'de'
                  ? `Kein Dienst am ${formatDayShort(mobileDayFilter)}.`
                  : `No shift on ${formatDayShort(mobileDayFilter)}.`
                : lang === 'de'
                  ? `Keine Dienste in ${activeWeek.label}.`
                  : `No shifts in ${activeWeek.label}.`}
            </span>
            {!mobileDayFilter && kwSummaryList.length > 0 && (
              <div className="mm-pkw-empty-jumps">
                {kwSummaryList.map((k) => (
                  <button
                    key={`${k.year}-${k.kw}`}
                    type="button"
                    className="mm-pkw-kw-chip"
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
          <div className="mm-pkw-mob-list">
            {mobileVisibleShifts.map((s) => {
              const comp: MmCompanyId = s.company || 'catering';
              const tone = getDepartmentTone(s.department);
              const isSelected = selectedShiftId === s.id;
              const isConfirmed = Boolean(confirmedShiftIds?.has(s.id));
              const dayIdx = activeWeek.dates.indexOf(s.date);
              const dayLabel = dayIdx >= 0 ? `${wdLabels[dayIdx]} ${formatDayShort(s.date)}` : formatDayShort(s.date);

              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  className={`mm-pkw-mob-card mm-pkw-mob-card--${comp} mm-pkw-slot--${tone} ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => onSelectShiftForMap(s, false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectShiftForMap(s, false);
                    }
                  }}
                >
                  <div className="mm-pkw-mob-card-top">
                    <div className="mm-pkw-mob-card-when">
                      <span className="mm-pkw-mob-day-badge">{dayLabel}</span>
                      <span className="mm-pkw-mob-hours">
                        {s.startTime}–{s.endTimeApprox}
                        {isNextDayTime(s.startTime, s.endTimeApprox) ? ' +1' : ''}
                      </span>
                      {isConfirmed && (
                        <span
                          className="mm-pkw-done-dot"
                          title={lang === 'de' ? 'Bestätigt' : 'Confirmed'}
                        >
                          <Check size={9} strokeWidth={3} aria-hidden="true" />
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`mm-pkw-map-btn ${isSelected ? 'is-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectShiftForMap(s, true);
                      }}
                    >
                      <MapPin size={10} aria-hidden="true" />
                      <span>{lang === 'de' ? 'Karte' : 'Map'}</span>
                    </button>
                  </div>

                  <div className="mm-pkw-mob-card-main">
                    <strong className="mm-pkw-mob-client">{renderMmText(s.client)}</strong>
                    <div className="mm-pkw-mob-meta">
                      <span className={`mm-pkw-co-tag mm-pkw-co-tag--${comp}`}>
                        {comp === 'management' ? 'Mgmt' : comp === 'foodworks' ? 'Foodworks' : 'Catering'}
                      </span>
                      <span className="mm-pkw-mob-dept">{localizeDepartment(s.department, lang)}</span>
                      <span className="mm-pkw-mob-loc">{s.location}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* DESKTOP / TABLET FULL-WIDTH 7-DAY KW MATRIX (>= 720px) */}
      <div className="mm-pkw-scroll mm-pkw-desktop">
        {venueRows.length === 0 ? (
          <div className="mm-pkw-empty">
            <span>
              {lang === 'de'
                ? `Keine Dienste in ${activeWeek.label} (${formatDayShort(activeWeek.startIso)}–${formatDayShort(activeWeek.endIso)}).`
                : `No shifts in ${activeWeek.label} (${formatDayShort(activeWeek.startIso)}–${formatDayShort(activeWeek.endIso)}).`}
            </span>
            {kwSummaryList.length > 0 && (
              <div className="mm-pkw-empty-jumps">
                {kwSummaryList.map((k) => (
                  <button
                    key={`${k.year}-${k.kw}`}
                    type="button"
                    className="mm-pkw-kw-chip"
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
          <table className="mm-pkw-matrix">
            <thead>
              <tr>
                <th className="mm-pkw-th-venue">
                  <span className="mm-pkw-th-kw">{activeWeek.label}</span>
                  <span>{lang === 'de' ? 'Kunde / Ort' : 'Client / Place'}</span>
                </th>
                {activeWeek.dates.map((iso, idx) => {
                  const isToday = iso === todayIso;
                  const count = weekShifts.filter((s) => s.date === iso).length;
                  return (
                    <th key={iso} className={`mm-pkw-th-day ${isToday ? 'is-today' : ''}`}>
                      <span className="mm-pkw-th-wd">{wdLabels[idx]}</span>
                      <span className="mm-pkw-th-dt">{formatDayShort(iso)}</span>
                      {count > 0 && <span className="mm-pkw-th-cnt">{count}</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {venueRows.map((row) => (
                <tr key={row.key} className={`mm-pkw-row mm-pkw-row--${row.company}`}>
                  <td className="mm-pkw-td-venue">
                    <div className="mm-pkw-venue-name" title={row.client}>
                      {renderMmText(row.client)}
                    </div>
                    <div className="mm-pkw-venue-meta">
                      <span className={`mm-pkw-co-tag mm-pkw-co-tag--${row.company}`}>
                        {row.company === 'management'
                          ? 'Management'
                          : row.company === 'foodworks'
                            ? 'Foodworks'
                            : 'Catering'}
                      </span>
                      <span className="mm-pkw-venue-loc" title={row.location}>
                        {row.location}
                      </span>
                    </div>
                  </td>

                  {activeWeek.dates.map((iso) => {
                    const cellShifts = row.byDate[iso] ?? [];
                    const isToday = iso === todayIso;
                    return (
                      <td
                        key={iso}
                        className={`mm-pkw-td-day ${isToday ? 'is-today' : ''} ${cellShifts.length === 0 ? 'is-empty' : ''}`}
                      >
                        {cellShifts.length === 0 ? (
                          <span className="mm-pkw-dash" aria-hidden="true" />
                        ) : (
                          <div className="mm-pkw-cell-stack">
                            {cellShifts.map((s) => {
                              const tone = getDepartmentTone(s.department);
                              const isSelected = selectedShiftId === s.id;
                              const isConfirmed = Boolean(confirmedShiftIds?.has(s.id));
                              return (
                                  <div
                                    key={s.id}
                                    role="button"
                                    tabIndex={0}
                                    className={`mm-pkw-slot mm-pkw-slot--${tone} ${isSelected ? 'is-selected' : ''} ${isConfirmed ? 'is-confirmed' : ''}`}
                                    onClick={() => onSelectShiftForMap(s, false)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        onSelectShiftForMap(s, false);
                                      }
                                    }}
                                  >
                                    <div className="mm-pkw-slot-time-row">
                                      <span className="mm-pkw-slot-time">
                                        {s.startTime}–{s.endTimeApprox}
                                        {isNextDayTime(s.startTime, s.endTimeApprox) ? ' +1' : ''}
                                      </span>
                                      {isConfirmed && (
                                        <span
                                          className="mm-pkw-done-dot"
                                          title={lang === 'de' ? 'Check-In/Out bestätigt' : 'Check-In/Out confirmed'}
                                        >
                                          <Check size={9} strokeWidth={3} aria-hidden="true" />
                                        </span>
                                      )}
                                    </div>
                                    <div className="mm-pkw-slot-dept">
                                      {localizeDepartment(s.department, lang)}
                                    </div>
                                    <button
                                      type="button"
                                      className={`mm-pkw-map-btn ${isSelected ? 'is-active' : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectShiftForMap(s, true);
                                      }}
                                      title={`${lang === 'de' ? 'Standort & Route anzeigen' : 'Show location & directions'}: ${s.location}`}
                                    >
                                      <MapPin size={10} aria-hidden="true" />
                                      <span>{lang === 'de' ? 'Karte' : 'Map'}</span>
                                    </button>
                                  </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
