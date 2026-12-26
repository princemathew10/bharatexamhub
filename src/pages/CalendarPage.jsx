import { useMemo, useState } from 'react'
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
} from 'lucide-react'
import CalendarEventModal from '../components/CalendarEventModal.jsx'
import { CATEGORY_STYLES, DATE_EVENT_META, EXAM_CATEGORIES } from '../utils/constants.js'
import { formatDate, formatMonthKey } from '../utils/examStatus.js'
import {
  buildGoogleCalendarUrl,
  downloadICS,
  extractCalendarEvents,
} from '../utils/calendarExport.js'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function toMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`
}

function buildMonthCells(year, monthIndex) {
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const cells = []
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export default function CalendarPage({ exams, onOpenCutoffs }) {
  const todayStr = useMemo(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  }, [])

  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'agenda'
  const [cursorYear, setCursorYear] = useState(() => new Date().getFullYear())
  const [cursorMonth, setCursorMonth] = useState(() => new Date().getMonth())
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [eventTypeFilter, setEventTypeFilter] = useState('all')
  const [selectedDay, setSelectedDay] = useState(todayStr)
  const [activeEvent, setActiveEvent] = useState(null)

  const allEvents = useMemo(() => extractCalendarEvents(exams), [exams])

  const filteredEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false
      if (eventTypeFilter !== 'all' && ev.eventType !== eventTypeFilter) return false
      return true
    })
  }, [allEvents, categoryFilter, eventTypeFilter])

  const eventsByDate = useMemo(() => {
    const map = new Map()
    for (const ev of filteredEvents) {
      if (!map.has(ev.date)) map.set(ev.date, [])
      map.get(ev.date).push(ev)
    }
    return map
  }, [filteredEvents])

  const activeMonthKey = toMonthKey(cursorYear, cursorMonth)
  const monthCells = useMemo(() => buildMonthCells(cursorYear, cursorMonth), [cursorYear, cursorMonth])

  const monthEventCount = useMemo(
    () => filteredEvents.filter((ev) => ev.date.startsWith(activeMonthKey)).length,
    [filteredEvents, activeMonthKey]
  )

  const quickJumpMonths = useMemo(() => {
    const counts = new Map()
    for (const ev of filteredEvents) {
      const mk = ev.date.slice(0, 7)
      counts.set(mk, (counts.get(mk) || 0) + 1)
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(0, 6)
  }, [filteredEvents])

  const agendaByMonth = useMemo(() => {
    const groups = new Map()
    for (const ev of filteredEvents) {
      const mk = ev.date.slice(0, 7)
      if (!groups.has(mk)) groups.set(mk, [])
      groups.get(mk).push(ev)
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [filteredEvents])

  const shiftMonth = (delta) => {
    let nextMonth = cursorMonth + delta
    let nextYear = cursorYear
    if (nextMonth < 0) {
      nextMonth = 11
      nextYear -= 1
    } else if (nextMonth > 11) {
      nextMonth = 0
      nextYear += 1
    }
    setCursorYear(nextYear)
    setCursorMonth(nextMonth)
  }

  const jumpToMonthKey = (mk) => {
    const [y, m] = mk.split('-').map(Number)
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      setCursorYear(y)
      setCursorMonth(m - 1)
      const firstEv = filteredEvents.find((ev) => ev.date.startsWith(mk))
      if (firstEv) setSelectedDay(firstEv.date)
    }
  }

  const selectedDayEvents = eventsByDate.get(selectedDay) || []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141C2B]">
            Interactive Exam Calendar
          </h1>
          <p className="mt-2 text-sm text-[#4B5563] max-w-2xl">
            Application deadlines, admit card drops, and exam dates color-coded by category. Export
            any event or your filtered schedule as an <code className="font-mono text-xs">.ics</code>{' '}
            file or add straight to Google Calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex rounded-lg border border-[#D6CFC0] bg-white p-0.5"
          >
            <button
              type="button"
              id="calendar-view-grid"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#1B3B6F] text-white'
                  : 'text-[#4B5563] hover:text-[#141C2B]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Month Grid</span>
            </button>
            <button
              type="button"
              id="calendar-view-agenda"
              onClick={() => setViewMode('agenda')}
              aria-pressed={viewMode === 'agenda'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'agenda'
                  ? 'bg-[#1B3B6F] text-white'
                  : 'text-[#4B5563] hover:text-[#141C2B]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Agenda</span>
            </button>
          </div>

          <button
            type="button"
            id="export-filtered-ics-btn"
            onClick={() => downloadICS(filteredEvents, 'bharatexamhub-filtered.ics')}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#047857]/30 bg-[#047857] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#065F46] disabled:opacity-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Filtered .ics ({filteredEvents.length})</span>
          </button>
        </div>
      </div>

      {/* Filters & Category color legend */}
      <section className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="cal-category-select" className="text-xs font-semibold text-[#4B5563]">
              Category:
            </label>
            <select
              id="cal-category-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#D6CFC0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {EXAM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="cal-type-select" className="text-xs font-semibold text-[#4B5563]">
              Event Type:
            </label>
            <select
              id="cal-type-select"
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="rounded-lg border border-[#D6CFC0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
            >
              <option value="all">All Milestones</option>
              {Object.entries(DATE_EVENT_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          {viewMode === 'grid' && quickJumpMonths.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              <span className="text-[11px] font-medium text-[#4B5563]">Jump:</span>
              {quickJumpMonths.map(([mk, count]) => (
                <button
                  key={mk}
                  type="button"
                  onClick={() => jumpToMonthKey(mk)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors ${
                    mk === activeMonthKey
                      ? 'border-[#1B3B6F] bg-[#1B3B6F] text-white'
                      : 'border-[#D6CFC0] bg-white text-[#4B5563] hover:text-[#141C2B]'
                  }`}
                >
                  {formatMonthKey(mk).slice(0, 3)} {mk.slice(2, 4)} ({count})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category dot legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#E5DFD3] pt-2.5 text-[11px] text-[#4B5563]">
          {EXAM_CATEGORIES.map((cat) => (
            <span key={cat} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${CATEGORY_STYLES[cat]?.dot}`} />
              <span>{cat}</span>
            </span>
          ))}
        </div>
      </section>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Monthly Grid */}
          <div className="xl:col-span-9 rounded-2xl border border-[#E5DFD3] bg-white overflow-hidden shadow-[0_1px_2px_rgba(20,28,43,0.03)]">
            {/* Month toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] bg-[#FAF8F4] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarIcon className="h-4 w-4 shrink-0 text-[#1B3B6F]" />
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#141C2B] whitespace-nowrap">
                  {formatMonthKey(activeMonthKey)}
                </h2>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-[#F3EFE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563] tabular-nums">
                  {monthEventCount} events
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  id="calendar-prev-month"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="rounded-lg border border-[#D6CFC0] bg-white p-1.5 text-[#141C2B] hover:bg-[#F3EFE7]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  id="calendar-today-btn"
                  onClick={() => {
                    const now = new Date()
                    setCursorYear(now.getFullYear())
                    setCursorMonth(now.getMonth())
                    setSelectedDay(todayStr)
                  }}
                  className="rounded-lg border border-[#D6CFC0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141C2B] hover:bg-[#F3EFE7]"
                >
                  Today
                </button>
                <button
                  type="button"
                  id="calendar-next-month"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="rounded-lg border border-[#D6CFC0] bg-white p-1.5 text-[#141C2B] hover:bg-[#F3EFE7]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Weekday header */}
            <div className="grid grid-cols-7 border-b border-[#E5DFD3] bg-[#F3EFE7]/50 text-center text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-2">
                  {wd}
                </div>
              ))}
            </div>

            {/* Calendar cells */}
            <div className="grid grid-cols-7 divide-x divide-y divide-[#E5DFD3]/70">
              {monthCells.map((dateStr, idx) => {
                if (!dateStr) {
                  return <div key={`empty-${idx}`} className="min-h-[72px] sm:min-h-[104px] bg-[#FAF8F4]/50" />
                }
                const dayNum = Number(dateStr.slice(8, 10))
                const dayEvents = eventsByDate.get(dateStr) || []
                const isToday = dateStr === todayStr
                const isSelected = dateStr === selectedDay

                return (
                  <div
                    key={dateStr}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedDay(dateStr)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedDay(dateStr)
                      }
                    }}
                    className={`min-h-[72px] sm:min-h-[104px] p-1.5 sm:p-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#1B3B6F]/[0.06] ring-1 ring-inset ring-[#1B3B6F]/40'
                        : 'bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums ${
                          isToday
                            ? 'bg-[#C85A17] text-white'
                            : 'text-[#141C2B]'
                        }`}
                      >
                        {dayNum}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="sm:hidden font-mono text-[10px] font-bold text-[#1B3B6F]">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    {/* Mobile dots */}
                    <div className="flex flex-wrap gap-1 sm:hidden">
                      {dayEvents.slice(0, 4).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-2 w-2 rounded-full ${CATEGORY_STYLES[ev.category]?.dot}`}
                        />
                      ))}
                    </div>

                    {/* Desktop/tablet event chips */}
                    <div className="hidden sm:flex flex-col gap-1">
                      {dayEvents.slice(0, 3).map((ev) => {
                        const style = CATEGORY_STYLES[ev.category] || CATEGORY_STYLES['Higher Education']
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedDay(dateStr)
                              setActiveEvent(ev)
                            }}
                            className={`w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] font-semibold transition-opacity hover:opacity-80 ${style.bg} ${style.text}`}
                            title={`${ev.shortName} — ${ev.eventLabel}`}
                          >
                            {ev.shortName} · {ev.eventShort}
                          </button>
                        )
                      })}
                      {dayEvents.length > 3 && (
                        <span className="text-[10px] font-medium text-[#4B5563] px-1">
                          +{dayEvents.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Selected Day Inspector */}
          <aside className="xl:col-span-3 rounded-2xl border border-[#E5DFD3] bg-white p-4 sm:p-5 h-fit space-y-3">
            <div className="border-b border-[#E5DFD3] pb-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
                Selected Date
              </div>
              <div className="mt-0.5 font-display text-lg font-bold text-[#141C2B] tabular-nums">
                {formatDate(selectedDay)}
              </div>
            </div>

            {selectedDayEvents.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#4B5563] py-4">
                No tracked exam milestones on this day. Click a highlighted date or switch to{' '}
                <button
                  type="button"
                  onClick={() => setViewMode('agenda')}
                  className="font-semibold text-[#1B3B6F] hover:underline"
                >
                  Agenda view
                </button>{' '}
                to browse all upcoming dates.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {selectedDayEvents.map((ev) => {
                  const style = CATEGORY_STYLES[ev.category] || CATEGORY_STYLES['Higher Education']
                  return (
                    <li
                      key={ev.id}
                      className="rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text}`}>
                          {ev.category}
                        </span>
                        <span className="text-[10px] font-semibold text-[#4B5563]">
                          {ev.eventShort}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveEvent(ev)}
                        className="block text-left text-xs font-bold text-[#141C2B] hover:text-[#1B3B6F] leading-snug"
                      >
                        {ev.shortName} — {ev.eventLabel}
                      </button>
                      <div className="flex items-center gap-3 pt-1 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => downloadICS([ev], `${ev.examId}-${ev.eventType}.ics`)}
                          className="text-[#047857] hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="h-3 w-3" />
                          .ics
                        </button>
                        <a
                          href={buildGoogleCalendarUrl(ev)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1B3B6F] hover:underline inline-flex items-center gap-1"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          Google
                        </a>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </aside>
        </div>
      ) : (
        /* Chronological Agenda View */
        <div id="calendar-agenda-view" className="space-y-6">
          {agendaByMonth.length === 0 ? (
            <div className="rounded-2xl border border-[#E5DFD3] bg-white p-10 text-center text-sm text-[#4B5563]">
              No scheduled milestones match the selected category or event type.
            </div>
          ) : (
            agendaByMonth.map(([monthKey, monthEvents]) => (
              <section key={monthKey} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-2">
                  <h2 className="font-display text-xl font-bold text-[#141C2B]">
                    {formatMonthKey(monthKey)}
                  </h2>
                  <span className="font-mono text-xs text-[#4B5563] tabular-nums">
                    {monthEvents.length} milestone{monthEvents.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#E5DFD3] bg-white divide-y divide-[#E5DFD3]/70">
                  {monthEvents.map((ev) => {
                    const style = CATEGORY_STYLES[ev.category] || CATEGORY_STYLES['Higher Education']
                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF8F4]/70 transition-colors"
                      >
                        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                          <div className="w-24 shrink-0 font-mono text-xs font-bold text-[#141C2B] tabular-nums">
                            {formatDate(ev.date)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                                {ev.category}
                              </span>
                              <span className="text-[11px] font-semibold text-[#4B5563]">
                                {ev.eventLabel}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveEvent(ev)}
                              className="text-left text-sm font-bold text-[#141C2B] hover:text-[#1B3B6F] truncate block max-w-full"
                            >
                              {ev.examName}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => downloadICS([ev], `${ev.examId}-${ev.eventType}.ics`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141C2B] hover:border-[#047857]/60 hover:text-[#047857]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>.ics</span>
                          </button>
                          <a
                            href={buildGoogleCalendarUrl(ev)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1B3B6F] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#152E58]"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Google Cal</span>
                          </a>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      <CalendarEventModal
        event={activeEvent}
        onClose={() => setActiveEvent(null)}
        onOpenCutoffs={onOpenCutoffs}
      />
    </div>
  )
}
