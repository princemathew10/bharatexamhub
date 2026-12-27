import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarClock, CheckCircle2, FileBadge2, FilterX, Flame } from 'lucide-react'
import FilterBar from '../components/FilterBar.jsx'
import ExamCard from '../components/ExamCard.jsx'
import {
  examMatchesMonth,
  examMatchesStatusFilter,
  getAvailableMonths,
  getExamStatus,
  getStatusCounts,
} from '../utils/examStatus.js'
import { TRACKER_STAGE_MAP } from '../utils/constants.js'
import {
  DEFAULT_FILTERS,
  parseFiltersFromParams,
  serializeFiltersToParams,
} from '../utils/urlFilters.js'

const STATUS_PRIORITY = {
  closing_soon: 0,
  open_now: 1,
  admit_card_out: 2,
  upcoming: 3,
  completed: 4,
}

export default function TimelinePage({
  exams,
  onOpenCutoffs,
  trackedMap = {},
  onToggleTrack,
}) {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(
    () => parseFiltersFromParams(searchParams, window.location.search),
    [searchParams]
  )

  const counts = useMemo(() => getStatusCounts(exams), [exams])
  const availableMonths = useMemo(() => getAvailableMonths(exams), [exams])

  const updateFilters = (patch) => {
    const next = { ...filters, ...patch }
    const params = serializeFiltersToParams(next)
    setSearchParams(params, { replace: true })
  }

  const resetFilters = () => {
    setSearchParams(serializeFiltersToParams(DEFAULT_FILTERS), { replace: true })
  }

  const filteredExams = useMemo(() => {
    const q = (filters.q || '').trim().toLowerCase()
    return exams
      .filter((exam) => {
        if (filters.category !== 'all' && exam.category !== filters.category) return false
        if (filters.level !== 'all' && exam.exam_level !== filters.level) return false
        if (!examMatchesStatusFilter(exam, filters.status)) return false
        if (!examMatchesMonth(exam, filters.month)) return false
        if (q) {
          const haystack = [
            exam.name,
            exam.short_name,
            exam.conducting_body,
            exam.category,
            exam.exam_level,
            exam.eligibility?.domicile_required,
            exam.highlights,
            exam.status_note,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          if (!haystack.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => {
        const sa = getExamStatus(a)
        const sb = getExamStatus(b)
        const pa = STATUS_PRIORITY[sa.key] ?? 9
        const pb = STATUS_PRIORITY[sb.key] ?? 9
        if (pa !== pb) return pa - pb
        const da = sa.daysLeft ?? 99999
        const db = sb.daysLeft ?? 99999
        if (da !== db) return da - db
        return a.name.localeCompare(b.name)
      })
  }, [exams, filters])

  const statTiles = [
    {
      key: 'open_now',
      label: 'Open Now',
      sub: 'Accepting applications',
      value: counts.openNow,
      icon: CheckCircle2,
      accent: 'text-[#047857]',
      activeRing: 'border-[#047857] bg-[#047857]/[0.06]',
    },
    {
      key: 'closing_soon',
      label: 'Closing < 7 Days',
      sub: 'Urgent deadlines',
      value: counts.closingSoon,
      icon: Flame,
      accent: 'text-[#C85A17]',
      activeRing: 'border-[#C85A17] bg-[#C85A17]/[0.06]',
    },
    {
      key: 'admit_card_out',
      label: 'Admit / Ongoing',
      sub: 'Hall tickets or live exam',
      value: counts.admitCardOut,
      icon: FileBadge2,
      accent: 'text-[#1B3B6F]',
      activeRing: 'border-[#1B3B6F] bg-[#1B3B6F]/[0.06]',
    },
    {
      key: 'upcoming',
      label: 'Upcoming',
      sub: 'Next cycle scheduled',
      value: counts.upcoming,
      icon: CalendarClock,
      accent: 'text-[#4B5563]',
      activeRing: 'border-[#141C2B] bg-[#F3EFE7]',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141C2B] leading-[1.12]">
            Unified Indian Exam &amp; Cutoff Tracker
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#4B5563]">
            Triangulated notifications and 3-year cutoffs across <strong>{exams.length} exams</strong> in{' '}
            <strong>12 categories</strong> — UPSC, SSC, Railways, Banking, 21 State PSCs/UTs,
            Supreme &amp; High Courts, niche Engineering/PSUs, and Teaching/TET exams.
          </p>
          {counts.completed > 0 && (
            <button
              type="button"
              id="metric-pill-completed"
              onClick={() => updateFilters({ status: filters.status === 'completed' ? 'all' : 'completed' })}
              className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filters.status === 'completed'
                  ? 'border-[#141C2B] bg-[#141C2B] text-white'
                  : 'border-[#D6CFC0] bg-white text-[#4B5563] hover:border-[#1B3B6F]/50 hover:text-[#141C2B]'
              }`}
            >
              <span className="font-mono font-bold tabular-nums">{counts.completed}</span>
              <span>completed 2026 / awaiting 2027 notice</span>
            </button>
          )}
        </div>

        {/* Clickable quick-status metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:shrink-0">
          {statTiles.map(({ key, label, value, icon: Icon, accent, activeRing }) => {
            const active = filters.status === key
            return (
              <button
                key={key}
                type="button"
                id={`metric-pill-${key}`}
                onClick={() => updateFilters({ status: active ? 'all' : key })}
                aria-pressed={active}
                className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? activeRing
                    : 'border-[#E5DFD3] bg-white hover:border-[#CFC7B7] shadow-[0_1px_2px_rgba(20,28,43,0.03)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono text-xl font-bold text-[#141C2B] tabular-nums">
                    {value}
                  </span>
                  <Icon className={`h-4 w-4 ${accent}`} />
                </div>
                <span className="mt-0.5 text-[11px] font-semibold text-[#4B5563] whitespace-nowrap">
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filter bar */}
      <FilterBar
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        availableMonths={availableMonths}
        resultCount={filteredExams.length}
        totalCount={exams.length}
      />

      {/* Cards grid */}
      {filteredExams.length > 0 ? (
        <div
          id="exams-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
        >
          {filteredExams.map((exam) => {
            const entry = trackedMap?.[exam.id]
            const stageLabel = entry ? TRACKER_STAGE_MAP[entry.stage]?.shortLabel || 'Tracked' : ''
            return (
              <ExamCard
                key={exam.id}
                exam={exam}
                onOpenCutoffs={onOpenCutoffs}
                isTracked={Boolean(entry)}
                trackedStageLabel={stageLabel}
                onToggleTrack={onToggleTrack}
              />
            )
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5DFD3] bg-white px-6 py-14 text-center">
          <FilterX className="mx-auto h-9 w-9 text-[#4B5563]/60" />
          <h2 className="mt-3 font-display text-xl font-bold text-[#141C2B]">
            No exams match these filters
          </h2>
          <p className="mt-1 text-sm text-[#4B5563]">
            Try clearing a category, month, or search term to view all {exams.length} tracked exams.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1B3B6F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#152E58]"
          >
            Show all exams
          </button>
        </div>
      )}
    </div>
  )
}
