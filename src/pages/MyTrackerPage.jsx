import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  BookmarkCheck,
  BookmarkPlus,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileJson,
  FileText,
  Info,
  ListChecks,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  CATEGORY_STYLES,
  TRACKER_CHECKLIST_ITEMS,
  TRACKER_STAGE_MAP,
  TRACKER_STAGES,
} from '../utils/constants.js'
import {
  daysBetween,
  formatDate,
  getExamStatus,
  parseISODate,
  toReferenceDay,
} from '../utils/examStatus.js'
import {
  buildGoogleCalendarUrl,
  downloadICS,
  extractCalendarEvents,
} from '../utils/calendarExport.js'
import {
  countChecklistCompleted,
  exportTrackerJSON,
  getNextMilestone,
  getUrgentTrackerAlerts,
  parseTrackerImportJSON,
} from '../utils/trackerStorage.js'

const STARTER_IDS = [
  'nabard-grade-a',
  'barc-oces',
  'cuet-pg',
  'uptet',
  'kerala-hc-assistant',
  'upsc-cse',
]

function getCountdownLabel(daysAway) {
  if (daysAway === 0) return 'Today'
  if (daysAway === 1) return 'Tomorrow'
  return `In ${daysAway}d`
}

export default function MyTrackerPage({
  exams,
  trackedMap,
  onToggleTrack,
  onUpdateTracked,
  onReplaceTracker,
  onOpenCutoffs,
}) {
  const [viewMode, setViewMode] = useState('stages') // 'stages' | 'deadlines'
  const [stageFilter, setStageFilter] = useState('all')
  const [quickQuery, setQuickQuery] = useState('')
  const [expandedCards, setExpandedCards] = useState({})
  const [importNotice, setImportNotice] = useState(null) // { type: 'ok' | 'error', text }
  const fileInputRef = useRef(null)

  const examById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams])
  const validIdsSet = useMemo(() => new Set(exams.map((e) => e.id)), [exams])

  const trackedItems = useMemo(() => {
    const today = toReferenceDay()
    const items = []
    for (const [examId, entry] of Object.entries(trackedMap || {})) {
      const exam = examById.get(examId)
      if (!exam || !entry) continue
      const next = getNextMilestone(exam, today)
      const status = getExamStatus(exam, today)
      const stageMeta = TRACKER_STAGE_MAP[entry.stage] || TRACKER_STAGE_MAP.watching
      items.push({ exam, entry, next, status, stageMeta })
    }
    return items.sort((a, b) => {
      const aDone = a.entry.stage === 'completed' ? 1 : 0
      const bDone = b.entry.stage === 'completed' ? 1 : 0
      if (aDone !== bDone) return aDone - bDone
      const da = a.next ? a.next.daysAway : 99999
      const db = b.next ? b.next.daysAway : 99999
      if (da !== db) return da - db
      return a.exam.name.localeCompare(b.exam.name)
    })
  }, [examById, trackedMap])

  const trackedExams = useMemo(() => trackedItems.map((i) => i.exam), [trackedItems])

  const stageCounts = useMemo(() => {
    const counts = Object.fromEntries(TRACKER_STAGES.map((s) => [s.key, 0]))
    for (const item of trackedItems) {
      if (counts[item.entry.stage] !== undefined) counts[item.entry.stage] += 1
    }
    return counts
  }, [trackedItems])

  const urgentAlerts = useMemo(
    () => getUrgentTrackerAlerts(exams, trackedMap),
    [exams, trackedMap]
  )
  const actionAlerts = useMemo(
    () => urgentAlerts.filter((a) => a.severity === 'critical' || a.severity === 'warning'),
    [urgentAlerts]
  )

  const upcomingEvents = useMemo(() => {
    const today = toReferenceDay()
    return extractCalendarEvents(trackedExams)
      .map((ev) => {
        const dt = parseISODate(ev.date)
        return { ...ev, daysAway: dt ? daysBetween(today, dt) : -1 }
      })
      .filter((ev) => ev.daysAway >= 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.shortName.localeCompare(b.shortName))
  }, [trackedExams])

  const visibleItems = useMemo(() => {
    if (stageFilter === 'all') return trackedItems
    return trackedItems.filter((item) => item.entry.stage === stageFilter)
  }, [trackedItems, stageFilter])

  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase()
    if (!q) return []
    return exams
      .filter((exam) => {
        const hay = [
          exam.name,
          exam.short_name,
          exam.conducting_body,
          exam.category,
          exam.eligibility?.domicile_required,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 8)
  }, [exams, quickQuery])

  const starterExams = useMemo(
    () => STARTER_IDS.map((id) => examById.get(id)).filter(Boolean),
    [examById]
  )

  const toggleExpand = (examId) => {
    setExpandedCards((prev) => ({ ...prev, [examId]: !prev[examId] }))
  }

  const handleExportICS = () => {
    const events = extractCalendarEvents(trackedExams)
    if (events.length === 0) return
    downloadICS(events, 'bharatexamhub-my-tracker.ics')
  }

  const handleBackupJSON = () => {
    const text = exportTrackerJSON(trackedMap)
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'bharatexamhub-tracker-backup.json'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const res = parseTrackerImportJSON(text, validIdsSet)
      if (!res.ok) {
        setImportNotice({ type: 'error', text: res.error })
      } else {
        onReplaceTracker(res.tracked)
        setImportNotice({ type: 'ok', text: `Restored ${res.count} tracked exam(s) from backup.` })
      }
    } catch {
      setImportNotice({ type: 'error', text: 'Could not read the selected JSON file.' })
    }
    setTimeout(() => setImportNotice(null), 4500)
  }

  return (
    <div className="space-y-6">
      {/* Header & Portable Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141C2B] leading-[1.12]">
            My Exam Tracker
          </h1>
          <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#4B5563]">
            Track every exam you are targeting from notification to final result — with stage
            checklists, personal notes, urgent deadline alerts, and targeted{' '}
            <code className="font-mono text-xs bg-[#F3EFE7] px-1.5 py-0.5 rounded">.ics</code>{' '}
            export saved privately in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <button
            type="button"
            id="tracker-export-ics-btn"
            onClick={handleExportICS}
            disabled={trackedExams.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#065F46] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export My Schedule (.ics)</span>
          </button>
          <button
            type="button"
            id="tracker-backup-json-btn"
            onClick={handleBackupJSON}
            disabled={trackedExams.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <FileJson className="h-3.5 w-3.5 text-[#1B3B6F]" />
            <span>Backup JSON</span>
          </button>
          <button
            type="button"
            id="tracker-import-json-btn"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F] transition-colors"
          >
            <Upload className="h-3.5 w-3.5 text-[#1B3B6F]" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="Import tracker backup JSON"
          />
        </div>
      </div>

      {importNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            importNotice.type === 'ok'
              ? 'border-[#047857]/25 bg-[#047857]/[0.08] text-[#065F46]'
              : 'border-[#BE123C]/25 bg-[#BE123C]/[0.08] text-[#9F1239]'
          }`}
        >
          <span>{importNotice.text}</span>
          <button type="button" onClick={() => setImportNotice(null)} aria-label="Dismiss message">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick Add Exam Search Combobox */}
      <section
        aria-label="Quick add exam to tracker"
        className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/70 p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="tracker-quick-add-input"
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder={`Quick-add from ${exams.length} exams (e.g., BARC OCES, Kerala HC, UPTET, SSC CGL, UPSC)…`}
              className="w-full rounded-lg border border-[#D6CFC0] bg-white py-2.5 pl-9 pr-8 text-sm text-[#141C2B] placeholder:text-[#4B5563]/65 focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15"
            />
            {quickQuery && (
              <button
                type="button"
                onClick={() => setQuickQuery('')}
                aria-label="Clear quick add search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4B5563] hover:text-[#141C2B]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="inline-flex rounded-lg border border-[#D6CFC0] bg-white p-0.5 shrink-0">
            <button
              type="button"
              id="tracker-mode-stages"
              onClick={() => setViewMode('stages')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'stages'
                  ? 'bg-[#1B3B6F] text-white'
                  : 'text-[#4B5563] hover:text-[#141C2B]'
              }`}
            >
              Stage Tracker ({trackedItems.length})
            </button>
            <button
              type="button"
              id="tracker-mode-deadlines"
              onClick={() => setViewMode('deadlines')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'deadlines'
                  ? 'bg-[#1B3B6F] text-white'
                  : 'text-[#4B5563] hover:text-[#141C2B]'
              }`}
            >
              Upcoming Deadlines ({upcomingEvents.length})
            </button>
          </div>
        </div>

        {quickQuery.trim() && (
          <div className="rounded-xl border border-[#E5DFD3] bg-white divide-y divide-[#E5DFD3]/70 overflow-hidden">
            {quickResults.length === 0 ? (
              <div className="px-4 py-3 text-xs text-[#4B5563]">
                No exams match &ldquo;{quickQuery}&rdquo;. Try searching by acronym, state, or body.
              </div>
            ) : (
              quickResults.map((exam) => {
                const isTracked = Boolean(trackedMap?.[exam.id])
                const catStyle = CATEGORY_STYLES[exam.category] || CATEGORY_STYLES['Higher Education']
                return (
                  <div
                    key={exam.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${catStyle.bg} ${catStyle.text}`}>
                          {exam.category}
                        </span>
                        <span className="font-semibold text-[#141C2B] truncate">{exam.name}</span>
                      </div>
                      <div className="text-[11px] text-[#4B5563] truncate">
                        {exam.conducting_body} · {getExamStatus(exam).label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTrack(exam.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        isTracked
                          ? 'border-[#047857]/30 bg-[#047857]/[0.08] text-[#065F46] hover:border-[#BE123C]/40 hover:bg-[#BE123C]/[0.08] hover:text-[#9F1239]'
                          : 'border-[#1B3B6F]/30 bg-white text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-white'
                      }`}
                    >
                      {isTracked ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>Track Exam</span>
                        </>
                      )}
                    </button>
                  </div>
                )
              })
            )}
          </div>
        )}
      </section>

      {/* Empty State */}
      {trackedItems.length === 0 ? (
        <section className="rounded-2xl border border-[#E5DFD3] bg-white p-8 sm:p-10 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1B3B6F]/[0.08] text-[#1B3B6F]">
            <BookmarkPlus className="h-7 w-7" />
          </div>
          <div className="mx-auto max-w-xl space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-[#141C2B]">
              No exams tracked yet
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Click <strong>&ldquo;Add to My Tracker&rdquo;</strong> on any exam in Explore Exams or
              Eligibility Finder, or jump-start below with active December 2026 / January 2027 exams.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {starterExams.map((ex) => (
              <button
                key={ex.id}
                type="button"
                id={`starter-track-${ex.id}`}
                onClick={() => onToggleTrack(ex.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D6CFC0] bg-[#FAF8F4] px-3.5 py-1.5 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F] hover:bg-[#1B3B6F]/[0.05] transition-colors"
              >
                <Plus className="h-3.5 w-3.5 text-[#1B3B6F]" />
                <span>{ex.short_name || ex.name}</span>
              </button>
            ))}
          </div>

          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B3B6F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#152E58] transition-colors"
            >
              <span>Explore All {exams.length} Exams</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* "Don't Miss Out" Urgent Alerts Panel */}
          {actionAlerts.length > 0 && (
            <section
              id="tracker-alerts-panel"
              aria-label="Action required alerts"
              className="rounded-2xl border border-[#C85A17]/30 bg-[#FEF3C7]/45 p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-[#9A3412]">
                <BellRing className="h-4 w-4 shrink-0" />
                <h2 className="font-display text-lg font-bold">
                  Don&apos;t Miss Out — {actionAlerts.length} Action Item
                  {actionAlerts.length === 1 ? '' : 's'}
                </h2>
              </div>
              <div className="space-y-2.5">
                {actionAlerts.map((alert) => {
                  const isCrit = alert.severity === 'critical'
                  return (
                    <div
                      key={alert.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 ${
                        isCrit ? 'border-[#C85A17]/30' : 'border-[#1B3B6F]/25'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isCrit ? (
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#C85A17]" />
                        ) : (
                          <Clock className="h-4 w-4 shrink-0 mt-0.5 text-[#1B3B6F]" />
                        )}
                        <div className="min-w-0 text-xs">
                          <div className="font-bold text-[#141C2B]">
                            {alert.exam.short_name || alert.exam.name}{' '}
                            <span
                              className={`font-semibold ${
                                isCrit ? 'text-[#9A3412]' : 'text-[#1B3B6F]'
                              }`}
                            >
                              · {alert.title}
                            </span>
                          </div>
                          <p className="text-[#4B5563] mt-0.5 leading-snug">{alert.message}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={alert.portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC0] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F]"
                        >
                          <span>Portal</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                        {alert.suggestedStage && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTracked(alert.examId, { stage: alert.suggestedStage })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors ${
                              isCrit
                                ? 'bg-[#C85A17] hover:bg-[#9A3412]'
                                : 'bg-[#1B3B6F] hover:bg-[#152E58]'
                            }`}
                          >
                            {alert.suggestedLabel}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {viewMode === 'stages' ? (
            <div className="space-y-5">
              {/* 7-Stage Pipeline Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setStageFilter('all')}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                    stageFilter === 'all'
                      ? 'border-[#141C2B] bg-[#141C2B] text-white'
                      : 'border-[#D6CFC0] bg-white text-[#4B5563] hover:text-[#141C2B]'
                  }`}
                >
                  All Tracked ({trackedItems.length})
                </button>
                {TRACKER_STAGES.map((stage) => {
                  const active = stageFilter === stage.key
                  const count = stageCounts[stage.key] || 0
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      id={`tracker-stage-filter-${stage.key}`}
                      onClick={() => setStageFilter(active ? 'all' : stage.key)}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                        active
                          ? 'border-[#1B3B6F] bg-[#1B3B6F] text-white'
                          : 'border-[#D6CFC0] bg-white text-[#4B5563] hover:border-[#1B3B6F]/50 hover:text-[#141C2B]'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${active ? 'bg-white' : stage.dotClass}`}
                      />
                      <span>{stage.shortLabel}</span>
                      <span className="opacity-80">({count})</span>
                    </button>
                  )
                })}
              </div>

              {/* Tracked Exam Cards */}
              {visibleItems.length === 0 ? (
                <div className="rounded-2xl border border-[#E5DFD3] bg-white p-8 text-center text-sm text-[#4B5563]">
                  No exams currently in the{' '}
                  <strong>{TRACKER_STAGE_MAP[stageFilter]?.label}</strong> stage.{' '}
                  <button
                    type="button"
                    onClick={() => setStageFilter('all')}
                    className="font-semibold text-[#1B3B6F] hover:underline"
                  >
                    Show all tracked exams
                  </button>
                </div>
              ) : (
                <div id="tracker-cards-list" className="space-y-4">
                  {visibleItems.map(({ exam, entry, next, status, stageMeta }) => {
                    const catStyle = CATEGORY_STYLES[exam.category] || CATEGORY_STYLES['Higher Education']
                    const checkDone = countChecklistCompleted(entry)
                    const isExpanded = Boolean(expandedCards[exam.id])
                    const nextStageObj = TRACKER_STAGES.find((s) => s.order === stageMeta.order + 1)

                    return (
                      <article
                        key={exam.id}
                        id={`tracked-card-${exam.id}`}
                        className="rounded-2xl border border-[#E5DFD3] bg-white p-5 space-y-4 shadow-[0_1px_2px_rgba(20,28,43,0.03)]"
                      >
                        {/* Top row */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
                                {exam.category}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stageMeta.badgeClass}`}
                              >
                                {stageMeta.label}
                              </span>
                              <span className="rounded-full border border-[#E5DFD3] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                                {status.label}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-[#141C2B] leading-snug">
                              {exam.name}
                            </h3>
                            <p className="text-xs text-[#4B5563]">{exam.conducting_body}</p>
                          </div>

                          <div className="shrink-0 sm:text-right rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-3 py-2">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
                              Next Milestone
                            </div>
                            {next ? (
                              <>
                                <div className="font-mono text-xs font-bold text-[#1B3B6F] tabular-nums">
                                  {getCountdownLabel(next.daysAway)} · {formatDate(next.event.date)}
                                </div>
                                <div className="text-[11px] text-[#4B5563]">
                                  {next.event.eventLabel}
                                </div>
                              </>
                            ) : (
                              <div className="text-xs font-medium text-[#4B5563]">
                                {exam.status_note ? 'See status note' : 'Dates awaited'}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Interactive 7-Stage Progress Stepper */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5563]">
                            <span className="font-semibold">
                              Application Stage ({stageMeta.order + 1} / {TRACKER_STAGES.length}):{' '}
                              <span className="font-normal">{stageMeta.description}</span>
                            </span>
                            {nextStageObj && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTracked(exam.id, { stage: nextStageObj.key })
                                }
                                className="inline-flex items-center gap-1 font-semibold text-[#1B3B6F] hover:underline"
                              >
                                <span>Advance to {nextStageObj.shortLabel}</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
                            {TRACKER_STAGES.map((st) => {
                              const isCurrent = st.key === entry.stage
                              const isDone = st.order < stageMeta.order
                              return (
                                <button
                                  key={st.key}
                                  type="button"
                                  onClick={() => onUpdateTracked(exam.id, { stage: st.key })}
                                  aria-pressed={isCurrent}
                                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold transition-all ${
                                    isCurrent
                                      ? 'border-[#1B3B6F] bg-[#1B3B6F] text-white shadow-xs'
                                      : isDone
                                        ? 'border-[#047857]/25 bg-[#047857]/[0.08] text-[#065F46] hover:border-[#047857]'
                                        : 'border-[#E5DFD3] bg-[#FAF8F4] text-[#4B5563] hover:border-[#1B3B6F]/50 hover:text-[#141C2B]'
                                  }`}
                                >
                                  <span
                                    className={`h-2 w-2 shrink-0 rounded-full ${
                                      isCurrent
                                        ? 'bg-white'
                                        : isDone
                                          ? 'bg-[#047857]'
                                          : 'bg-[#D6CFC0]'
                                    }`}
                                  />
                                  <span className="truncate">{st.shortLabel}</span>
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        {/* Expandable Checklist, Roll/App No & Personal Notes */}
                        <div className="rounded-xl border border-[#E5DFD3]/90 bg-[#FAF8F4]/70 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => toggleExpand(exam.id)}
                            aria-expanded={isExpanded}
                            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#141C2B] hover:bg-[#F3EFE7] transition-colors"
                          >
                            <span className="inline-flex items-center gap-2">
                              <ListChecks className="h-4 w-4 text-[#1B3B6F]" />
                              <span>
                                Checklist ({checkDone}/{TRACKER_CHECKLIST_ITEMS.length})
                                {entry.applicationNo ? ` · App No: ${entry.applicationNo}` : ''}
                                {entry.notes ? ' · Has notes' : ''}
                              </span>
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-[#4B5563]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#4B5563]" />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="border-t border-[#E5DFD3] p-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-white">
                              <div className="space-y-2">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
                                  Stage Checklist
                                </div>
                                <div className="space-y-1.5">
                                  {TRACKER_CHECKLIST_ITEMS.map((item) => (
                                    <label
                                      key={item.key}
                                      className="flex items-center gap-2 text-xs text-[#141C2B] cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={Boolean(entry.checklist?.[item.key])}
                                        onChange={(e) =>
                                          onUpdateTracked(exam.id, {
                                            checklist: { [item.key]: e.target.checked },
                                          })
                                        }
                                        className="h-4 w-4 rounded border-[#D6CFC0] accent-[#047857]"
                                      />
                                      <span
                                        className={
                                          entry.checklist?.[item.key]
                                            ? 'line-through text-[#4B5563]'
                                            : ''
                                        }
                                      >
                                        {item.label}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-3">
                                <div>
                                  <label
                                    htmlFor={`appno-${exam.id}`}
                                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] mb-1"
                                  >
                                    Application / Registration / Roll No.
                                  </label>
                                  <input
                                    id={`appno-${exam.id}`}
                                    type="text"
                                    value={entry.applicationNo || ''}
                                    onChange={(e) =>
                                      onUpdateTracked(exam.id, { applicationNo: e.target.value })
                                    }
                                    placeholder="e.g., 2610045219 (stored locally)"
                                    className="w-full rounded-lg border border-[#D6CFC0] bg-[#FAF8F4] px-3 py-1.5 font-mono text-xs text-[#141C2B] focus:border-[#1B3B6F] focus:bg-white focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor={`notes-${exam.id}`}
                                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] mb-1"
                                  >
                                    Personal Prep &amp; Exam Center Notes
                                  </label>
                                  <textarea
                                    id={`notes-${exam.id}`}
                                    rows={3}
                                    value={entry.notes || ''}
                                    onChange={(e) =>
                                      onUpdateTracked(exam.id, { notes: e.target.value })
                                    }
                                    placeholder="Target score, weak sections, center reporting time, photo/ID reminders…"
                                    className="w-full rounded-lg border border-[#D6CFC0] bg-[#FAF8F4] px-3 py-2 text-xs text-[#141C2B] focus:border-[#1B3B6F] focus:bg-white focus:outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Actions footer */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#4B5563]">
                            <a
                              href={exam.official_portal_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 hover:text-[#1B3B6F]"
                            >
                              <span>Portal</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                            <a
                              href={exam.official_notification_pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-[#1B3B6F]"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>PDF</span>
                            </a>
                            {next && (
                              <a
                                href={buildGoogleCalendarUrl(next.event)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#047857] hover:underline"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                                <span>+ Google Cal</span>
                              </a>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenCutoffs(exam)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3 py-1.5 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F] transition-colors"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              <span>Cutoffs &amp; Details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleTrack(exam.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#BE123C]/25 bg-[#BE123C]/[0.06] px-3 py-1.5 text-xs font-semibold text-[#9F1239] hover:bg-[#BE123C]/15 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove from Tracker</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Chronological Upcoming Deadlines Sub-View */
            <section aria-label="Upcoming milestones for tracked exams" className="space-y-3">
              {upcomingEvents.length === 0 ? (
                <div className="rounded-2xl border border-[#E5DFD3] bg-white p-8 text-center text-sm text-[#4B5563]">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-[#047857] mb-2" />
                  No upcoming dated milestones for your tracked exams right now. Monitor their
                  official portals for next-cycle notices.
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E5DFD3] bg-white divide-y divide-[#E5DFD3]/70 overflow-hidden">
                  {upcomingEvents.map((ev) => {
                    const catStyle = CATEGORY_STYLES[ev.category] || CATEGORY_STYLES['Higher Education']
                    const urgent = ev.daysAway <= 7
                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5"
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <div className="w-28 shrink-0">
                            <div className="font-mono text-xs font-bold text-[#141C2B] tabular-nums">
                              {formatDate(ev.date)}
                            </div>
                            <span
                              className={`inline-block mt-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                                urgent
                                  ? 'bg-[#C85A17]/12 text-[#9A3412]'
                                  : 'bg-[#F3EFE7] text-[#4B5563]'
                              }`}
                            >
                              {getCountdownLabel(ev.daysAway)}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${catStyle.bg} ${catStyle.text}`}
                              >
                                {ev.category}
                              </span>
                              <span className="text-xs font-medium text-[#4B5563]">
                                {ev.eventLabel}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenCutoffs(ev.exam)}
                              className="text-left text-sm font-bold text-[#141C2B] hover:text-[#1B3B6F] truncate block max-w-full"
                            >
                              {ev.examName}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => downloadICS([ev], `${ev.examId}-${ev.eventType}.ics`)}
                            className="rounded-lg border border-[#D6CFC0] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#141C2B] hover:border-[#047857]"
                          >
                            .ics
                          </button>
                          <a
                            href={buildGoogleCalendarUrl(ev)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-[#1B3B6F] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#152E58]"
                          >
                            Google Cal
                          </a>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}

      <p className="flex items-start gap-2 rounded-xl border border-[#E5DFD3] bg-[#F3EFE7]/50 px-4 py-3 text-xs text-[#4B5563]">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#1B3B6F]" />
        <span>
          Your tracker, application numbers, and notes stay strictly in your browser&apos;s{' '}
          <code className="font-mono text-[11px]">localStorage</code> — no login required. Use{' '}
          <strong>Backup JSON</strong> to move your tracker across devices.
        </span>
      </p>
    </div>
  )
}
