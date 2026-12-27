import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  CalendarPlus,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react'
import { CATEGORY_STYLES, TRACKER_STAGES } from '../utils/constants.js'
import { formatDate, formatISOTimestamp, getExamStatus } from '../utils/examStatus.js'
import {
  buildGoogleCalendarUrl,
  downloadICS,
  extractCalendarEvents,
} from '../utils/calendarExport.js'

const DATE_LABELS = [
  ['notification_date', 'Official Notification'],
  ['apply_start', 'Application Opens'],
  ['apply_end', 'Application Deadline'],
  ['admit_card_date', 'Admit Card Release'],
  ['prelims_date', 'Prelims / CBT Exam'],
  ['exam_end_date', 'Exam Window Ends'],
  ['mains_date', 'Mains / Phase-II'],
  ['interview_date', 'Interview / Counselling'],
  ['age_cutoff_reference_date', 'Age Cutoff Reference'],
]

function formatScore(val, unit) {
  if (val === null || val === undefined) return '—'
  if (unit === 'percentile') return `${val}%`
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '')
}

export default function CutoffDrawer({
  exam,
  onClose,
  trackedEntry = null,
  onToggleTrack,
  onUpdateTracked,
}) {
  const [hashCopied, setHashCopied] = useState(false)

  useEffect(() => {
    if (!exam) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [exam, onClose])

  if (!exam) return null

  const isVerified = exam.verification?.status === 'Verified Official'
  const status = getExamStatus(exam)
  const catStyle = CATEGORY_STYLES[exam.category] || CATEGORY_STYLES['Higher Education']
  const elig = exam.eligibility || {}
  const relax = elig.age_relaxations || {}
  const sortedCutoffs = [...(exam.historical_cutoffs || [])].sort((a, b) => b.year - a.year)
  const examEvents = extractCalendarEvents([exam])
  const keyDeadlineEvent =
    examEvents.find((e) => e.eventType === 'apply_end') ||
    examEvents.find((e) => e.eventType === 'prelims_date') ||
    examEvents[0]

  const copyHash = async () => {
    const hash = exam.verification?.source_pdf_hash
    if (!hash) return
    try {
      await navigator.clipboard.writeText(hash)
      setHashCopied(true)
      setTimeout(() => setHashCopied(false), 2000)
    } catch {
      // ignore clipboard errors silently
    }
  }

  return (
    <div
      id="cutoff-drawer-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cutoff-drawer-title"
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[#141C2B]/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside
        id="cutoff-drawer-panel"
        className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#FAF8F4] shadow-2xl animate-drawer-in border-l border-[#E5DFD3]"
      >
        {/* Sticky header */}
        <div className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-[#E5DFD3] bg-[#FFFFFF] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
                {exam.category}
              </span>
              <span className="rounded-full border border-[#E5DFD3] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                {exam.exam_level}
              </span>
              <span className="rounded-full bg-[#F3EFE7] px-2 py-0.5 text-[11px] font-medium text-[#141C2B]">
                {status.label} · {status.countdown}
              </span>
            </div>
            <h2
              id="cutoff-drawer-title"
              className="font-display text-xl sm:text-2xl font-bold leading-tight text-[#141C2B]"
            >
              {exam.name}
            </h2>
            <p className="mt-0.5 text-sm text-[#4B5563]">{exam.conducting_body}</p>
          </div>
          <button
            type="button"
            id="close-cutoff-drawer-btn"
            onClick={onClose}
            aria-label="Close exam details drawer"
            className="shrink-0 rounded-lg border border-[#E5DFD3] bg-[#FAF8F4] p-2 text-[#4B5563] hover:bg-[#F3EFE7] hover:text-[#141C2B] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6">
          {/* Verification provenance banner */}
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              exam.verification?.status === 'Verified Official'
                ? 'border-[#047857]/25 bg-[#047857]/[0.06] text-[#065F46]'
                : exam.verification?.status === 'Triangulated Coaching Sources'
                  ? 'border-[#0369A1]/25 bg-[#0369A1]/[0.06] text-[#075985]'
                  : exam.verification?.status === 'Notification Awaited'
                    ? 'border-[#94A3B8]/35 bg-[#F1F5F9] text-[#334155]'
                    : 'border-[#B45309]/25 bg-[#FEF3C7]/50 text-[#92400E]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold">
                {isVerified ? (
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                ) : (
                  <Clock className="h-4 w-4 shrink-0" />
                )}
                <span>{exam.verification?.status}</span>
              </div>
              <span className="font-mono text-[11px] tabular-nums opacity-85">
                Checked: {formatISOTimestamp(exam.verification?.last_checked_iso)}
              </span>
            </div>
            {exam.status_note && (
              <p className="mt-2 border-t border-current/15 pt-2 font-medium leading-snug">
                {exam.status_note}
              </p>
            )}
            {exam.verification?.source_pdf_hash && (
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-current/15 pt-2">
                <span className="font-mono text-[10px] truncate opacity-85">
                  PDF SHA-256: {exam.verification.source_pdf_hash.slice(0, 20)}…
                  {exam.verification.source_pdf_hash.slice(-8)}
                </span>
                <button
                  type="button"
                  onClick={copyHash}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold hover:bg-[#047857]/10 transition-colors"
                >
                  {hashCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {hashCopied ? 'Copied' : 'Copy hash'}
                </button>
              </div>
            )}
            {Array.isArray(exam.verification?.sources_checked) && exam.verification.sources_checked.length > 0 && (
              <div className="mt-2 border-t border-current/15 pt-2">
                <span className="font-semibold block mb-1">Sources Triangulated:</span>
                <div className="flex flex-wrap gap-1.5">
                  {exam.verification.sources_checked.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 rounded bg-white/75 border border-current/20 px-2 py-0.5 text-[11px] font-medium hover:underline"
                    >
                      <span>{src.name}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {exam.highlights && (
            <p className="text-sm leading-relaxed text-[#4B5563]">{exam.highlights}</p>
          )}

          {/* Direct official resources + quick tracker & calendar export */}
          <div className="space-y-2.5">
            {onToggleTrack && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5DFD3] bg-white px-3 py-2.5">
                <button
                  type="button"
                  id="drawer-track-toggle-btn"
                  onClick={() => onToggleTrack(exam.id)}
                  aria-pressed={Boolean(trackedEntry)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    trackedEntry
                      ? 'border-[#047857]/30 bg-[#047857]/[0.08] text-[#065F46] hover:border-[#BE123C]/40 hover:bg-[#BE123C]/[0.08] hover:text-[#9F1239]'
                      : 'border-[#1B3B6F] bg-[#1B3B6F] text-white hover:bg-[#152E58]'
                  }`}
                >
                  {trackedEntry ? (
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
                {trackedEntry && onUpdateTracked && (
                  <div className="flex items-center gap-2 ml-auto">
                    <label htmlFor="drawer-stage-select" className="text-[11px] font-semibold text-[#4B5563]">
                      Stage:
                    </label>
                    <select
                      id="drawer-stage-select"
                      value={trackedEntry.stage}
                      onChange={(e) => onUpdateTracked(exam.id, { stage: e.target.value })}
                      className="rounded-lg border border-[#D6CFC0] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
                    >
                      {TRACKER_STAGES.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <a
                href={exam.official_portal_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B3B6F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#152E58] transition-colors"
              >
                <span>Official Portal</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href={exam.official_notification_pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F]/50 transition-colors"
              >
                <FileText className="h-3.5 w-3.5 text-[#C85A17]" />
                <span>Notification PDF</span>
              </a>
              <a
                href={exam.syllabus_pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F]/50 transition-colors"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1B3B6F]" />
                <span>Syllabus</span>
              </a>
              {examEvents.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadICS(examEvents, `${exam.id}-dates.ics`)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-xs font-semibold text-[#141C2B] hover:border-[#047857]/50 transition-colors"
                >
                  <Download className="h-3.5 w-3.5 text-[#047857]" />
                  <span>.ics Schedule</span>
                </button>
              )}
              {keyDeadlineEvent && (
                <a
                  href={buildGoogleCalendarUrl(keyDeadlineEvent)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-xs font-semibold text-[#141C2B] hover:border-[#1B3B6F]/50 transition-colors"
                >
                  <CalendarPlus className="h-3.5 w-3.5 text-[#1B3B6F]" />
                  <span>Google Calendar</span>
                </a>
              )}
            </div>
          </div>

          {/* Multi-year category-wise cutoff table */}
          <section aria-labelledby="cutoff-table-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="cutoff-table-heading"
                className="font-display text-lg font-bold text-[#141C2B]"
              >
                Multi-Year Category Cutoffs
              </h3>
              <span className="text-[11px] font-medium text-[#4B5563]">
                Past {sortedCutoffs.length} cycles
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E5DFD3] bg-white subtle-scroll">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD3] bg-[#F3EFE7]/80 text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
                    <th className="px-3 py-2.5">Year / Stage</th>
                    <th className="px-2.5 py-2.5 text-right">Max</th>
                    <th className="px-2.5 py-2.5 text-right text-[#141C2B]">UR</th>
                    <th className="px-2.5 py-2.5 text-right">OBC</th>
                    <th className="px-2.5 py-2.5 text-right">EWS</th>
                    <th className="px-2.5 py-2.5 text-right">SC</th>
                    <th className="px-2.5 py-2.5 text-right">ST</th>
                    <th className="px-2.5 py-2.5 text-right">PwBD</th>
                    <th className="px-2.5 py-2.5 text-center">Src</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]/70 font-mono tabular-nums">
                  {sortedCutoffs.map((row) => {
                    const c = row.category_cutoffs || {}
                    const pct =
                      c.UR !== null && row.total_marks > 0
                        ? Math.min(100, Math.max(4, (c.UR / row.total_marks) * 100))
                        : 0
                    return (
                      <tr key={`${row.year}-${row.stage}`} className="hover:bg-[#FAF8F4]/70">
                        <td className="px-3 py-3 font-sans">
                          <div className="font-bold text-[#141C2B]">{row.year}</div>
                          <div className="text-[11px] text-[#4B5563] leading-tight">{row.stage}</div>
                          {pct > 0 && (
                            <div className="mt-1.5 h-1 w-24 rounded-full bg-[#E5DFD3] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#1B3B6F]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-3 text-right text-[#4B5563]">
                          {row.score_unit === 'percentile' ? '100%ile' : row.total_marks}
                        </td>
                        <td className="px-2.5 py-3 text-right font-semibold text-[#1B3B6F]">
                          {formatScore(c.UR, row.score_unit)}
                        </td>
                        <td className="px-2.5 py-3 text-right text-[#141C2B]">
                          {formatScore(c.OBC, row.score_unit)}
                        </td>
                        <td className="px-2.5 py-3 text-right text-[#141C2B]">
                          {formatScore(c.EWS, row.score_unit)}
                        </td>
                        <td className="px-2.5 py-3 text-right text-[#141C2B]">
                          {formatScore(c.SC, row.score_unit)}
                        </td>
                        <td className="px-2.5 py-3 text-right text-[#141C2B]">
                          {formatScore(c.ST, row.score_unit)}
                        </td>
                        <td className="px-2.5 py-3 text-right text-[#4B5563]">
                          {formatScore(c.PwBD, row.score_unit)}
                        </td>
                        <td className="px-2.5 py-3 text-center">
                          <a
                            href={row.cutoff_source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View official cutoff source for ${row.year}`}
                            className="inline-flex items-center justify-center rounded p-1 text-[#4B5563] hover:bg-[#1B3B6F]/10 hover:text-[#1B3B6F]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Complete important dates schedule */}
          <section aria-labelledby="dates-schedule-heading" className="space-y-3">
            <h3
              id="dates-schedule-heading"
              className="font-display text-lg font-bold text-[#141C2B]"
            >
              Important Dates Schedule
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#E5DFD3] bg-[#E5DFD3]">
              {DATE_LABELS.map(([key, label]) => (
                <div key={key} className="bg-white px-4 py-3 flex items-center justify-between gap-2">
                  <dt className="text-xs font-medium text-[#4B5563]">{label}</dt>
                  <dd className="font-mono text-xs font-semibold text-[#141C2B] tabular-nums">
                    {formatDate(exam.important_dates?.[key], 'Not Applicable / TBA')}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Eligibility rules snapshot */}
          <section aria-labelledby="eligibility-snapshot-heading" className="space-y-3 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="eligibility-snapshot-heading"
                className="font-display text-lg font-bold text-[#141C2B]"
              >
                Eligibility Criteria
              </h3>
              <Link
                to="/eligibility"
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B3B6F] hover:underline"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Check in Eligibility Finder</span>
              </Link>
            </div>

            <div className="rounded-xl border border-[#E5DFD3] bg-white p-4 space-y-3 text-xs leading-relaxed">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-[#E5DFD3]/70">
                <div>
                  <span className="text-[#4B5563] block mb-0.5">Age Limit (UR)</span>
                  <span className="font-mono font-semibold text-[#141C2B] tabular-nums">
                    {elig.min_age === null && elig.max_age_ur === null
                      ? 'No age limit'
                      : elig.min_age === null
                        ? `Up to ${elig.max_age_ur} years`
                        : elig.max_age_ur === null
                          ? `${elig.min_age} years & above`
                          : `${elig.min_age} to ${elig.max_age_ur} years`}
                  </span>
                </div>
                <div>
                  <span className="text-[#4B5563] block mb-0.5">Age Relaxations (Years)</span>
                  <span className="font-mono font-medium text-[#141C2B] tabular-nums">
                    OBC +{relax.obc ?? 0} · SC/ST +{relax.sc_st ?? 0} · PwBD +{relax.pwbd ?? 0} · Ex-SM +{relax.ex_servicemen ?? 0}
                  </span>
                </div>
                <div>
                  <span className="text-[#4B5563] block mb-0.5">Minimum Percentage</span>
                  <span className="font-medium text-[#141C2B]">
                    {elig.min_percentage_ur === null
                      ? 'Pass marks only (no % floor)'
                      : `${elig.min_percentage_ur}% UR/OBC · ${elig.min_percentage_reserved ?? elig.min_percentage_ur}% SC/ST/PwBD`}
                  </span>
                </div>
                <div>
                  <span className="text-[#4B5563] block mb-0.5">Final-Year Students</span>
                  <span className="font-semibold text-[#141C2B]">
                    {elig.final_year_eligible ? 'Eligible (Provisional)' : 'Not Eligible'}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[#4B5563] block mb-1">Allowed Qualifications</span>
                <div className="flex flex-wrap gap-1.5">
                  {(elig.allowed_degrees || []).map((deg) => (
                    <span
                      key={deg}
                      className="rounded-md border border-[#E5DFD3] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#141C2B]"
                    >
                      {deg}
                    </span>
                  ))}
                </div>
              </div>

              {elig.domicile_required && (
                <div className="text-[#92400E] bg-[#FEF3C7]/50 border border-[#B45309]/20 rounded-lg px-3 py-2">
                  <strong>State Domicile:</strong> Reservation benefits apply to{' '}
                  <strong>{elig.domicile_required}</strong> domicile holders; out-of-state applicants
                  may apply under General (UR) norms where permitted.
                </div>
              )}

              {elig.stream_conditional_note && (
                <p className="text-[#4B5563]">
                  <strong className="text-[#141C2B]">Note:</strong> {elig.stream_conditional_note}
                </p>
              )}

              {exam.exam_mode && (
                <p className="text-[#4B5563]">
                  <strong className="text-[#141C2B]">Exam Mode:</strong> {exam.exam_mode}
                  {exam.vacancies_approx ? ` · Approx. ${exam.vacancies_approx.toLocaleString('en-IN')} vacancies` : ''}
                </p>
              )}
            </div>
          </section>
        </div>
      </aside>
    </div>
  )
}
