import { NavLink } from 'react-router-dom'
import { BookmarkCheck, Compass, ListFilter, RefreshCw } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/', label: 'Explore Exams', icon: ListFilter, end: true },
  { to: '/tracker', label: 'My Exam Tracker', icon: BookmarkCheck, showBadge: true },
  { to: '/eligibility', label: 'Eligibility Finder', icon: Compass },
]

function formatShortUpdated(isoStr) {
  if (!isoStr) return 'Baseline'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return 'Updated'
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export default function Navbar({
  lastUpdatedIso,
  examCount,
  trackedCount = 0,
  urgentAlertCount = 0,
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DFD3] bg-[#FAF8F4]/95 backdrop-blur-md">
      <div className="tricolor-hairline" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <NavLink
            to="/"
            id="nav-brand-link"
            className="flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B6F] rounded-lg"
          >
            <img
              src="./favicon.svg"
              alt="BharatExamHub emblem"
              className="h-9 w-9 shrink-0 rounded-lg shadow-xs"
              width="36"
              height="36"
            />
            <div className="leading-tight">
              <div className="font-display text-lg font-bold tracking-tight text-[#141C2B]">
                BharatExamHub
              </div>
              <div className="hidden sm:block text-[11px] font-medium text-[#4B5563]">
                Indian Exam &amp; Cutoff Tracker
              </div>
            </div>
          </NavLink>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end, showBadge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                id={`nav-desktop-${label.toLowerCase().replace(/\s+/g, '-')}`}
                className={({ isActive }) =>
                  `relative flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#1B3B6F] bg-[#1B3B6F]/[0.07]'
                      : 'text-[#4B5563] hover:text-[#141C2B] hover:bg-[#F3EFE7]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                    {showBadge && trackedCount > 0 && (
                      <span
                        id="nav-tracker-count-desktop"
                        className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white ${
                          urgentAlertCount > 0 ? 'bg-[#C85A17]' : 'bg-[#1B3B6F]'
                        }`}
                        title={
                          urgentAlertCount > 0
                            ? `${urgentAlertCount} action-needed alert(s)`
                            : `${trackedCount} tracked exam(s)`
                        }
                      >
                        {trackedCount}
                      </span>
                    )}
                    {isActive && (
                      <span className="absolute inset-x-3 -bottom-[11px] h-[2px] rounded-full bg-[#1B3B6F]" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#E5DFD3] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#4B5563] shadow-[0_1px_2px_rgba(20,28,43,0.03)] tabular-nums"
              title="Dataset synced semi-weekly via GitHub Actions PR review"
            >
              <RefreshCw className="h-3 w-3 text-[#047857]" />
              <span>{formatShortUpdated(lastUpdatedIso)}</span>
              {examCount > 0 && (
                <>
                  <span className="text-[#D6CFC0]">·</span>
                  <span className="text-[#141C2B] font-semibold">{examCount} exams</span>
                </>
              )}
            </span>
            <span className="sm:hidden inline-flex items-center gap-1 rounded-full border border-[#E5DFD3] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#4B5563] tabular-nums">
              {examCount} exams
            </span>
          </div>
        </div>

        {/* Mobile navigation strip — zero-click access on phones */}
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-2.5 pt-0.5 no-scrollbar"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end, showBadge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              id={`nav-mobile-${label.toLowerCase().replace(/\s+/g, '-')}`}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1B3B6F] text-white'
                    : 'bg-[#F3EFE7] text-[#4B5563] hover:text-[#141C2B]'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {showBadge && trackedCount > 0 && (
                <span
                  className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white ${
                    urgentAlertCount > 0 ? 'bg-[#C85A17]' : 'bg-[#047857]'
                  }`}
                >
                  {trackedCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  )
}
