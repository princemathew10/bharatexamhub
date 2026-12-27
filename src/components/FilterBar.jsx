import { useState } from 'react'
import { Check, RotateCcw, Search, Share2, X } from 'lucide-react'
import { EXAM_CATEGORIES, STATUS_FILTER_OPTIONS } from '../utils/constants.js'
import { buildShareableUrl, countActiveFilters } from '../utils/urlFilters.js'

export default function FilterBar({
  filters,
  onChange,
  onReset,
  availableMonths,
  resultCount,
  totalCount,
}) {
  const [shareStatus, setShareStatus] = useState('idle') // 'idle' | 'copied' | 'error'
  const [lastShareUrl, setLastShareUrl] = useState('')
  const activeCount = countActiveFilters(filters)

  const handleShare = async () => {
    const url = buildShareableUrl(filters)
    setLastShareUrl(url)
    // Sync URL hash parameters visibly before copying
    try {
      await navigator.clipboard.writeText(url)
      setShareStatus('copied')
    } catch {
      // Fallback for restricted clipboard environments
      const ta = document.createElement('textarea')
      ta.value = url
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        setShareStatus('copied')
      } catch {
        setShareStatus('error')
      } finally {
        document.body.removeChild(ta)
      }
    }
    setTimeout(() => setShareStatus('idle'), 3000)
  }

  return (
    <section
      aria-label="Filter examinations"
      className="rounded-2xl border border-[#E5DFD3] bg-[#F3EFE7]/70 p-4 sm:p-5 space-y-4"
    >
      {/* Top row: Search, Level, Status, Month, Share */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
        <div className="md:col-span-4">
          <label
            htmlFor="exam-search-input"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] mb-1.5"
          >
            Search Exams
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="exam-search-input"
              type="search"
              value={filters.q}
              onChange={(e) => onChange({ q: e.target.value })}
              placeholder="UPSC, High Court, BARC, UPTET, SSC MTS, State PSC…"
              className="w-full rounded-lg border border-[#D6CFC0] bg-white py-2 pl-9 pr-8 text-sm text-[#141C2B] placeholder:text-[#4B5563]/65 focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15 transition"
            />
            {filters.q && (
              <button
                type="button"
                onClick={() => onChange({ q: '' })}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#4B5563] hover:text-[#141C2B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="exam-level-select"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] mb-1.5"
          >
            Exam Level
          </label>
          <div
            id="exam-level-group"
            role="group"
            aria-label="Exam level"
            className="grid grid-cols-3 rounded-lg border border-[#D6CFC0] bg-white p-0.5"
          >
            {[
              { value: 'all', label: 'All' },
              { value: 'National', label: 'Nat.' },
              { value: 'State', label: 'State' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                id={`level-btn-${opt.value.toLowerCase()}`}
                onClick={() => onChange({ level: opt.value })}
                aria-pressed={filters.level === opt.value}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  filters.level === opt.value
                    ? 'bg-[#1B3B6F] text-white'
                    : 'text-[#4B5563] hover:text-[#141C2B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="exam-status-select"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] mb-1.5"
          >
            Application Status
          </label>
          <select
            id="exam-status-select"
            value={filters.status}
            onChange={(e) => onChange({ status: e.target.value })}
            className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15 transition"
          >
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="exam-month-select"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] mb-1.5"
          >
            Active Month
          </label>
          <select
            id="exam-month-select"
            value={filters.month}
            onChange={(e) => onChange({ month: e.target.value })}
            className="w-full rounded-lg border border-[#D6CFC0] bg-white px-3 py-2 text-sm text-[#141C2B] focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15 transition"
          >
            <option value="all">All Months</option>
            {availableMonths.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar md:flex-wrap md:overflow-visible md:pb-0">
        <button
          type="button"
          id="category-chip-all"
          onClick={() => onChange({ category: 'all' })}
          aria-pressed={filters.category === 'all'}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
            filters.category === 'all'
              ? 'border-[#141C2B] bg-[#141C2B] text-white'
              : 'border-[#D6CFC0] bg-white text-[#4B5563] hover:border-[#141C2B]/40 hover:text-[#141C2B]'
          }`}
        >
          All Categories
        </button>
        {EXAM_CATEGORIES.map((cat) => {
          const active = filters.category === cat
          const slug = cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')
          return (
            <button
              key={cat}
              type="button"
              id={`category-chip-${slug}`}
              onClick={() => onChange({ category: active ? 'all' : cat })}
              aria-pressed={active}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#1B3B6F] bg-[#1B3B6F] text-white'
                  : 'border-[#D6CFC0] bg-white text-[#4B5563] hover:border-[#1B3B6F]/50 hover:text-[#141C2B]'
              }`}
            >
              {cat}
            </button>
          )
        })}
      </div>

      {/* Action footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] pt-3">
        <div className="flex items-center gap-3 text-xs text-[#4B5563] tabular-nums">
          <span>
            Showing <strong className="text-[#141C2B]">{resultCount}</strong> of{' '}
            <strong className="text-[#141C2B]">{totalCount}</strong> exams
          </span>
          {activeCount > 0 && (
            <button
              type="button"
              id="reset-filters-btn"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[#C85A17] hover:bg-[#C85A17]/10 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset ({activeCount})</span>
            </button>
          )}
        </div>

        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            id="share-filtered-view-btn"
            onClick={handleShare}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all shadow-[0_1px_2px_rgba(20,28,43,0.04)] ${
              shareStatus === 'copied'
                ? 'border-[#047857] bg-[#047857] text-white'
                : 'border-[#1B3B6F]/25 bg-white text-[#1B3B6F] hover:border-[#1B3B6F] hover:bg-[#1B3B6F]/[0.04]'
            }`}
          >
            {shareStatus === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Shareable Link Copied!</span>
              </>
            ) : shareStatus === 'error' ? (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Link Ready Below</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share Filtered View</span>
              </>
            )}
          </button>
          {shareStatus !== 'idle' && lastShareUrl && (
            <span
              id="shared-url-preview"
              className="max-w-[300px] sm:max-w-[420px] truncate font-mono text-[10px] text-[#4B5563]"
              title={lastShareUrl}
            >
              {lastShareUrl}
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
