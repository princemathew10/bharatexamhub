import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react'
import {
  CATEGORY_OPTIONS,
  CATEGORY_STYLES,
  INDIAN_STATES_UTS,
  QUALIFICATION_OPTIONS,
  STREAM_OPTIONS,
  TRACKER_STAGE_MAP,
} from '../utils/constants.js'
import { evaluateEligibility } from '../utils/eligibility.js'
import { formatDate } from '../utils/examStatus.js'

const DEFAULT_PROFILE = {
  dob: '2001-05-15',
  category: 'OBC',
  isPwBD: false,
  isExServicemen: false,
  domicile: 'Gujarat',
  qualification: "Bachelor's Degree (Graduation)",
  stream: 'Engineering',
  percentage: '68',
  isFinalYear: false,
}

const SAMPLE_PROFILES = [
  {
    label: 'B.Tech Graduate (OBC, Gujarat)',
    profile: {
      dob: '2001-05-15',
      category: 'OBC',
      isPwBD: false,
      isExServicemen: false,
      domicile: 'Gujarat',
      qualification: "Bachelor's Degree (Graduation)",
      stream: 'Engineering',
      percentage: '68',
      isFinalYear: false,
    },
  },
  {
    label: 'Final-Year B.Com (UR, Maharashtra)',
    profile: {
      dob: '2005-03-10',
      category: 'UR',
      isPwBD: false,
      isExServicemen: false,
      domicile: 'Maharashtra',
      qualification: "Bachelor's Degree (Graduation)",
      stream: 'Commerce',
      percentage: '62',
      isFinalYear: true,
    },
  },
  {
    label: 'Class 12 Science Student (SC)',
    profile: {
      dob: '2009-02-18',
      category: 'SC',
      isPwBD: false,
      isExServicemen: false,
      domicile: 'Uttar Pradesh',
      qualification: 'Class 12 / 10+2',
      stream: 'Science',
      percentage: '78',
      isFinalYear: true,
    },
  },
  {
    label: 'Class 10 Pass (UR, Bihar)',
    profile: {
      dob: '2006-08-10',
      category: 'UR',
      isPwBD: false,
      isExServicemen: false,
      domicile: 'Bihar',
      qualification: 'Class 10 / Matriculation',
      stream: 'Arts',
      percentage: '65',
      isFinalYear: false,
    },
  },
]

function RuleBadgeIcon({ status }) {
  if (status === 'pass') return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#047857]" />
  if (status === 'conditional') return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
  return <XCircle className="h-3.5 w-3.5 shrink-0 text-[#BE123C]" />
}

function ResultCard({
  item,
  onOpenCutoffs,
  variant,
  isTracked = false,
  trackedStageLabel = '',
  onToggleTrack,
}) {
  const { exam, result } = item
  const catStyle = CATEGORY_STYLES[exam.category] || CATEGORY_STYLES['Higher Education']
  const badgeClasses =
    variant === 'eligible'
      ? 'border-[#047857]/25 bg-[#047857]/[0.08] text-[#065F46]'
      : variant === 'conditional'
        ? 'border-[#B45309]/25 bg-[#FEF3C7]/70 text-[#92400E]'
        : 'border-[#BE123C]/20 bg-[#BE123C]/[0.06] text-[#9F1239]'

  const badgeText =
    variant === 'eligible'
      ? '100% Eligible'
      : variant === 'conditional'
        ? 'Conditionally Eligible'
        : 'Not Eligible'

  return (
    <article
      id={`elig-card-${exam.id}`}
      className={`rounded-xl border bg-white p-4 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(20,28,43,0.03)] ${
        isTracked ? 'border-[#047857]/45 ring-1 ring-[#047857]/15' : 'border-[#E5DFD3]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${catStyle.bg} ${catStyle.text}`}>
              {exam.category}
            </span>
            <span className="rounded-full bg-[#F3EFE7] px-2 py-0.5 text-[10px] font-medium text-[#4B5563]">
              {exam.exam_level}
            </span>
            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClasses}`}>
              {badgeText}
            </span>
            {isTracked && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#047857]/25 bg-[#047857]/[0.08] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                <BookmarkCheck className="h-3 w-3" />
                <span>{trackedStageLabel || 'Tracked'}</span>
              </span>
            )}
          </div>
          <h3 className="text-base font-bold text-[#141C2B] leading-snug">{exam.name}</h3>
          <p className="text-xs text-[#4B5563] mt-0.5">{exam.conducting_body}</p>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
            Calculated Age
          </div>
          <div className="font-mono text-sm font-bold text-[#141C2B] tabular-nums">
            {result.ageInfo && !result.ageInfo.invalid ? result.ageInfo.formatted : '—'}
          </div>
          <div className="font-mono text-[10px] text-[#4B5563] tabular-nums">
            as of {formatDate(result.referenceDateStr)}
            {result.usedFallbackRef ? ' (est.)' : ''}
          </div>
        </div>
      </div>

      {/* Conditional reason highlight pills */}
      {variant === 'conditional' && result.conditionalReasons.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {result.conditionalReasons.map((r) => (
            <span
              key={r.key}
              className="rounded-md border border-[#B45309]/20 bg-[#FEF3C7]/45 px-2 py-0.5 text-[11px] font-semibold text-[#92400E]"
            >
              {r.label}
            </span>
          ))}
        </div>
      )}

      {/* Rule-by-rule breakdown */}
      <ul className="divide-y divide-[#E5DFD3]/60 border-t border-[#E5DFD3] pt-2 text-xs">
        {result.rules.map((rule) => (
          <li key={rule.key} className="flex items-start gap-2 py-1.5">
            <RuleBadgeIcon status={rule.status} />
            <div className="min-w-0 leading-snug">
              <span className="font-semibold text-[#141C2B]">{rule.label}: </span>
              <span className="text-[#4B5563]">{rule.detail}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
          Deadline: {formatDate(exam.important_dates?.apply_end)}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {onToggleTrack && (
            <button
              type="button"
              onClick={() => onToggleTrack(exam.id)}
              aria-pressed={isTracked}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                isTracked
                  ? 'border-[#047857]/30 bg-[#047857]/[0.08] text-[#065F46] hover:border-[#BE123C]/40 hover:bg-[#BE123C]/[0.08] hover:text-[#9F1239]'
                  : 'border-[#1B3B6F]/30 bg-white text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-white'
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
            onClick={() => onOpenCutoffs(exam)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B3B6F]/25 bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-white transition-colors"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Cutoffs &amp; Details</span>
          </button>
        </div>
      </div>
    </article>
  )
}

export default function EligibilityPage({
  exams,
  onOpenCutoffs,
  trackedMap = {},
  onToggleTrack,
}) {
  const [profile, setProfile] = useState(DEFAULT_PROFILE)
  const [showNotEligible, setShowNotEligible] = useState(false)

  const update = (patch) => setProfile((prev) => ({ ...prev, ...patch }))

  const results = useMemo(() => {
    const eligible = []
    const conditional = []
    const notEligible = []

    for (const exam of exams) {
      const result = evaluateEligibility(exam, profile)
      const entry = { exam, result }
      if (result.verdict === 'eligible') eligible.push(entry)
      else if (result.verdict === 'conditional') conditional.push(entry)
      else notEligible.push(entry)
    }

    return { eligible, conditional, notEligible }
  }, [exams, profile])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141C2B]">
          Smart Eligibility Finder
        </h1>
        <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#4B5563]">
          Check exact calendar age against each exam&apos;s unique{' '}
          <code className="font-mono text-xs bg-[#F3EFE7] px-1.5 py-0.5 rounded">
            age_cutoff_reference_date
          </code>
          , reservation relaxations, state domicile rules, academic stream requirements, and
          final-year eligibility in real time.
        </p>
      </div>

      {/* Quick sample profile pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[#4B5563]">Try sample profile:</span>
        {SAMPLE_PROFILES.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => setProfile(sample.profile)}
            className="rounded-full border border-[#D6CFC0] bg-white px-3 py-1 text-xs font-medium text-[#141C2B] hover:border-[#1B3B6F] hover:text-[#1B3B6F] transition-colors"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {/* Profile input layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Candidate eligibility profile"
          className="lg:col-span-4 rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/75 p-5 space-y-4 lg:sticky lg:top-20"
        >
          <h2 className="font-display text-xl font-bold text-[#141C2B]">Your Profile</h2>

          <div>
            <label htmlFor="elig-dob" className="block text-xs font-semibold text-[#4B5563] mb-1">
              Date of Birth
            </label>
            <input
              id="elig-dob"
              type="date"
              value={profile.dob}
              onChange={(e) => update({ dob: e.target.value })}
              className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 font-mono text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="elig-category" className="block text-xs font-semibold text-[#4B5563] mb-1">
                Category
              </label>
              <select
                id="elig-category"
                value={profile.category}
                onChange={(e) => update({ category: e.target.value })}
                className="w-full rounded-lg border border-[#D6CFC0] bg-white px-2.5 py-2 text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="elig-percentage" className="block text-xs font-semibold text-[#4B5563] mb-1">
                Aggregate %
              </label>
              <input
                id="elig-percentage"
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={profile.percentage}
                onChange={(e) => update({ percentage: e.target.value })}
                placeholder="e.g. 68"
                className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 font-mono text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141C2B] cursor-pointer">
              <input
                id="elig-pwbd"
                type="checkbox"
                checked={profile.isPwBD}
                onChange={(e) => update({ isPwBD: e.target.checked })}
                className="h-4 w-4 rounded border-[#D6CFC0] accent-[#1B3B6F]"
              />
              <span>PwBD</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141C2B] cursor-pointer">
              <input
                id="elig-exsm"
                type="checkbox"
                checked={profile.isExServicemen}
                onChange={(e) => update({ isExServicemen: e.target.checked })}
                className="h-4 w-4 rounded border-[#D6CFC0] accent-[#1B3B6F]"
              />
              <span>Ex-Servicemen</span>
            </label>
          </div>

          <div>
            <label htmlFor="elig-domicile" className="block text-xs font-semibold text-[#4B5563] mb-1">
              Domicile State / UT
            </label>
            <select
              id="elig-domicile"
              value={profile.domicile}
              onChange={(e) => update({ domicile: e.target.value })}
              className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
            >
              {INDIAN_STATES_UTS.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="elig-qualification" className="block text-xs font-semibold text-[#4B5563] mb-1">
              Highest Qualification
            </label>
            <select
              id="elig-qualification"
              value={profile.qualification}
              onChange={(e) => update({ qualification: e.target.value })}
              className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
            >
              {QUALIFICATION_OPTIONS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="elig-stream" className="block text-xs font-semibold text-[#4B5563] mb-1">
              Academic Stream
            </label>
            <select
              id="elig-stream"
              value={profile.stream}
              onChange={(e) => update({ stream: e.target.value })}
              className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none"
            >
              {STREAM_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[#D6CFC0] bg-white p-3 text-xs cursor-pointer">
            <input
              id="elig-final-year"
              type="checkbox"
              checked={profile.isFinalYear}
              onChange={(e) => update({ isFinalYear: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-[#D6CFC0] accent-[#1B3B6F]"
            />
            <span>
              <strong className="block text-[#141C2B]">Currently in Final Year / Appearing</strong>
              <span className="text-[#4B5563]">
                Flags exams allowing provisional applications as Conditionally Eligible.
              </span>
            </span>
          </label>

          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[#4B5563]">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#1B3B6F]" />
            <span>
              All calculations run privately inside your browser; zero personal data leaves your device.
            </span>
          </p>
        </section>

        {/* Results column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Summary counts bar */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#047857]/25 bg-[#047857]/[0.07] px-4 py-3">
              <div className="font-mono text-2xl font-bold text-[#065F46] tabular-nums">
                {results.eligible.length}
              </div>
              <div className="text-xs font-semibold text-[#065F46]">100% Eligible</div>
            </div>
            <div className="rounded-xl border border-[#B45309]/25 bg-[#FEF3C7]/60 px-4 py-3">
              <div className="font-mono text-2xl font-bold text-[#92400E] tabular-nums">
                {results.conditional.length}
              </div>
              <div className="text-xs font-semibold text-[#92400E]">Conditionally Eligible</div>
            </div>
            <div className="rounded-xl border border-[#E5DFD3] bg-white px-4 py-3">
              <div className="font-mono text-2xl font-bold text-[#4B5563] tabular-nums">
                {results.notEligible.length}
              </div>
              <div className="text-xs font-semibold text-[#4B5563]">Not Eligible</div>
            </div>
          </div>

          {/* 100% Eligible section */}
          <section id="section-fully-eligible" aria-labelledby="heading-fully-eligible" className="space-y-3">
            <h2
              id="heading-fully-eligible"
              className="flex items-center gap-2 font-display text-2xl font-bold text-[#141C2B]"
            >
              <CheckCircle2 className="h-5 w-5 text-[#047857]" />
              <span>100% Eligible ({results.eligible.length})</span>
            </h2>
            {results.eligible.length === 0 ? (
              <div className="rounded-xl border border-[#E5DFD3] bg-white p-6 text-sm text-[#4B5563]">
                No exams passed all rules unconditionally for this profile. Check the{' '}
                <strong>Conditionally Eligible</strong> list below (for example, if you selected
                Final Year or a specific stream).
              </div>
            ) : (
              <div className="space-y-3">
                {results.eligible.map((item) => {
                  const entry = trackedMap?.[item.exam.id]
                  const stageLabel = entry ? TRACKER_STAGE_MAP[entry.stage]?.shortLabel || 'Tracked' : ''
                  return (
                    <ResultCard
                      key={item.exam.id}
                      item={item}
                      variant="eligible"
                      onOpenCutoffs={onOpenCutoffs}
                      isTracked={Boolean(entry)}
                      trackedStageLabel={stageLabel}
                      onToggleTrack={onToggleTrack}
                    />
                  )
                })}
              </div>
            )}
          </section>

          {/* Conditionally Eligible section */}
          <section id="section-conditionally-eligible" aria-labelledby="heading-conditionally-eligible" className="space-y-3">
            <h2
              id="heading-conditionally-eligible"
              className="flex items-center gap-2 font-display text-2xl font-bold text-[#141C2B]"
            >
              <AlertTriangle className="h-5 w-5 text-[#B45309]" />
              <span>Conditionally Eligible ({results.conditional.length})</span>
            </h2>
            {results.conditional.length === 0 ? (
              <div className="rounded-xl border border-[#E5DFD3] bg-white p-5 text-sm text-[#4B5563]">
                No conditional matches for the current profile.
              </div>
            ) : (
              <div className="space-y-3">
                {results.conditional.map((item) => {
                  const entry = trackedMap?.[item.exam.id]
                  const stageLabel = entry ? TRACKER_STAGE_MAP[entry.stage]?.shortLabel || 'Tracked' : ''
                  return (
                    <ResultCard
                      key={item.exam.id}
                      item={item}
                      variant="conditional"
                      onOpenCutoffs={onOpenCutoffs}
                      isTracked={Boolean(entry)}
                      trackedStageLabel={stageLabel}
                      onToggleTrack={onToggleTrack}
                    />
                  )
                })}
              </div>
            )}
          </section>

          {/* Not Eligible collapsible section */}
          {results.notEligible.length > 0 && (
            <section className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/50 overflow-hidden">
              <button
                type="button"
                id="toggle-not-eligible-btn"
                onClick={() => setShowNotEligible((prev) => !prev)}
                aria-expanded={showNotEligible}
                className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left hover:bg-[#F3EFE7] transition-colors"
              >
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-[#BE123C]" />
                  <span className="font-display text-lg font-bold text-[#141C2B]">
                    Not Eligible ({results.notEligible.length})
                  </span>
                  <span className="text-xs text-[#4B5563]">
                    — see exact rule-by-rule exclusions
                  </span>
                </div>
                {showNotEligible ? (
                  <ChevronUp className="h-4 w-4 text-[#4B5563]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#4B5563]" />
                )}
              </button>

              {showNotEligible && (
                <div className="border-t border-[#E5DFD3] p-4 space-y-3">
                  {results.notEligible.map((item) => {
                    const entry = trackedMap?.[item.exam.id]
                    const stageLabel = entry ? TRACKER_STAGE_MAP[entry.stage]?.shortLabel || 'Tracked' : ''
                    return (
                      <ResultCard
                        key={item.exam.id}
                        item={item}
                        variant="not_eligible"
                        onOpenCutoffs={onOpenCutoffs}
                        isTracked={Boolean(entry)}
                        trackedStageLabel={stageLabel}
                        onToggleTrack={onToggleTrack}
                      />
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
