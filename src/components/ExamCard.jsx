import {
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  CheckCircle,
  Clock,
  FileText,
  Hourglass,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { CATEGORY_STYLES } from '../utils/constants.js'
import { formatDate, getExamStatus } from '../utils/examStatus.js'

function getStatusBadgeClasses(urgency) {
  switch (urgency) {
    case 'high':
      return 'bg-[#C85A17]/12 text-[#9A3412] border-[#C85A17]/25'
    case 'open':
      return 'bg-[#047857]/10 text-[#065F46] border-[#047857]/20'
    case 'admit':
      return 'bg-[#1B3B6F]/10 text-[#1B3B6F] border-[#1B3B6F]/20'
    case 'upcoming':
      return 'bg-[#F3EFE7] text-[#334155] border-[#D6CFC0]'
    default:
      return 'bg-[#F3EFE7]/70 text-[#4B5563] border-[#E5DFD3]'
  }
}

function VerificationPill({ exam }) {
  const status = exam.verification?.status || 'Tentative Calendar'
  if (status === 'Verified Official') {
    return (
      <a
        href={exam.official_notification_pdf_url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-full border border-[#047857]/25 bg-[#047857]/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46] hover:bg-[#047857]/15 transition-colors"
        title="Verified Official — open official notification / portal"
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        <span>Verified Official</span>
      </a>
    )
  }
  if (status === 'Triangulated Coaching Sources') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-[#0369A1]/25 bg-[#0369A1]/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#075985]"
        title="Triangulated across multiple coaching portals (Testbook, Adda247, CareerPower, etc.)"
      >
        <CheckCircle className="h-3 w-3" />
        <span>Triangulated</span>
      </span>
    )
  }
  if (status === 'Notification Awaited') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-[#94A3B8]/35 bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
        title="No active notification open right now; awaiting next cycle release"
      >
        <Hourglass className="h-3 w-3" />
        <span>Notice Awaited</span>
      </span>
    )
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-[#B45309]/25 bg-[#FEF3C7]/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]"
      title="Projected based on official annual calendar / prior cycle"
    >
      <Clock className="h-3 w-3" />
      <span>Tentative Calendar</span>
    </span>
  )
}

export default function ExamCard({
  exam,
  onOpenCutoffs,
  isTracked = false,
  trackedStageLabel = '',
  onToggleTrack,
}) {
  const status = getExamStatus(exam)
  const catStyle = CATEGORY_STYLES[exam.category] || CATEGORY_STYLES['Higher Education']
  const dates = exam.important_dates || {}
  const elig = exam.eligibility || {}
  const latestCutoff = [...(exam.historical_cutoffs || [])].sort((a, b) => b.year - a.year)[0]

  const ageLabel =
    elig.min_age === null && elig.max_age_ur === null
      ? 'No Age Limit'
      : elig.min_age === null
        ? `Up to ${elig.max_age_ur} yrs`
        : elig.max_age_ur === null
          ? `${elig.min_age}+ yrs`
          : `${elig.min_age}–${elig.max_age_ur} yrs`

  const applyWindow =
    dates.apply_start && dates.apply_end
      ? `${formatDate(dates.apply_start).slice(0, 6)} – ${formatDate(dates.apply_end)}`
      : 'TBA'

  const examDateText =
    dates.prelims_date && dates.exam_end_date && dates.exam_end_date !== dates.prelims_date
      ? `${formatDate(dates.prelims_date).slice(0, 6)} – ${formatDate(dates.exam_end_date)}`
      : formatDate(dates.prelims_date)

  const cutoffText =
    latestCutoff && latestCutoff.category_cutoffs?.UR !== null
      ? `${latestCutoff.category_cutoffs.UR}${latestCutoff.score_unit === 'percentile' ? '%ile' : ` / ${latestCutoff.total_marks}`}`
      : 'Varies'

  return (
    <article
      id={`exam-card-${exam.id}`}
      className={`group flex h-full flex-col rounded-xl border bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(20,28,43,0.03)] transition-all duration-150 hover:shadow-[0_6px_20px_rgba(20,28,43,0.06)] ${
        isTracked
          ? 'border-[#047857]/45 ring-1 ring-[#047857]/15'
          : 'border-[#E5DFD3] hover:border-[#CFC7B7]'
      }`}
    >
      {/* Top badges row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
            {exam.category}
          </span>
          <span className="inline-flex items-center rounded-full border border-[#E5DFD3] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
            {exam.exam_level}
          </span>
          {isTracked && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#047857]/25 bg-[#047857]/[0.08] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
              <BookmarkCheck className="h-3 w-3" />
              <span>{trackedStageLabel || 'Tracked'}</span>
            </span>
          )}
        </div>

        <VerificationPill exam={exam} />
      </div>

      {/* Exam title + conducting body */}
      <div className="mb-3">
        <h2 className="text-[17px] font-bold leading-snug text-[#141C2B] group-hover:text-[#1B3B6F] transition-colors">
          {exam.name}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#4B5563]">{exam.conducting_body}</p>
      </div>

      {/* Status + countdown strip */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClasses(
            status.urgency
          )}`}
        >
          <span>{status.label}</span>
        </span>
        <span className="font-mono text-xs font-medium text-[#4B5563] tabular-nums">
          {status.countdown}
        </span>
      </div>

      {/* Concise real-world status note */}
      {exam.status_note && (
        <p className="mb-3 text-xs leading-snug text-[#4B5563] bg-[#FAF8F4] border border-[#E5DFD3]/70 rounded-lg px-2.5 py-1.5">
          {exam.status_note}
        </p>
      )}

      {/* Key dates summary strip */}
      <dl className="grid grid-cols-3 gap-2 border-y border-[#E5DFD3]/80 py-3 mb-3 text-left">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
            Apply Window
          </dt>
          <dd className="mt-0.5 font-mono text-[11px] font-medium text-[#141C2B] tabular-nums leading-tight">
            {applyWindow}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
            Prelims / Exam
          </dt>
          <dd className="mt-0.5 font-mono text-[11px] font-medium text-[#141C2B] tabular-nums leading-tight">
            {examDateText}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
            Age (UR)
          </dt>
          <dd className="mt-0.5 font-mono text-[11px] font-medium text-[#141C2B] tabular-nums leading-tight">
            {ageLabel}
          </dd>
        </div>
      </dl>

      {/* Latest cutoff preview */}
      <div className="mb-4 flex items-center justify-between gap-2 text-xs">
        <span className="text-[#4B5563] truncate">
          {latestCutoff ? `${latestCutoff.year} UR Cutoff (${latestCutoff.stage})` : 'Cutoff Data'}
        </span>
        <span className="shrink-0 font-mono font-semibold text-[#141C2B] tabular-nums">
          {cutoffText}
        </span>
      </div>

      {/* Footer links + primary drawer trigger */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-3 text-xs font-medium text-[#4B5563]">
          <a
            href={exam.official_notification_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#1B3B6F] transition-colors"
            title="Open official notification PDF"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>PDF</span>
          </a>
          <a
            href={exam.syllabus_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#1B3B6F] transition-colors"
            title="Open official syllabus"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Syllabus</span>
          </a>
          <a
            href={exam.official_portal_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 hover:text-[#1B3B6F] transition-colors"
            title="Visit official exam portal"
          >
            <span>Portal</span>
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleTrack && (
            <button
              type="button"
              id={`track-btn-${exam.id}`}
              onClick={() => onToggleTrack(exam.id)}
              aria-pressed={isTracked}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B6F] ${
                isTracked
                  ? 'border-[#047857]/30 bg-[#047857]/[0.08] text-[#065F46] hover:border-[#BE123C]/40 hover:bg-[#BE123C]/[0.08] hover:text-[#9F1239]'
                  : 'border-[#1B3B6F]/30 bg-white text-[#1B3B6F] hover:bg-[#1B3B6F]/[0.06]'
              }`}
            >
              {isTracked ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  <span>Remove from Tracker</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>Add to My Tracker</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            id={`open-cutoffs-${exam.id}`}
            onClick={() => onOpenCutoffs(exam)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B3B6F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#152E58] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B6F] transition-colors"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Cutoffs &amp; Details</span>
          </button>
        </div>
      </div>
    </article>
  )
}
