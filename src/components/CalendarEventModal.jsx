import { useEffect } from 'react'
import {
  ArrowUpRight,
  CalendarPlus,
  Download,
  FileText,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { CATEGORY_STYLES } from '../utils/constants.js'
import { formatDate } from '../utils/examStatus.js'
import { buildGoogleCalendarUrl, downloadICS } from '../utils/calendarExport.js'

export default function CalendarEventModal({ event, onClose, onOpenCutoffs }) {
  useEffect(() => {
    if (!event) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [event, onClose])

  if (!event) return null

  const catStyle = CATEGORY_STYLES[event.category] || CATEGORY_STYLES['Higher Education']

  return (
    <div
      id="calendar-event-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-[#141C2B]/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E5DFD3] bg-white p-5 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
                {event.category}
              </span>
              <span className="rounded-full bg-[#F3EFE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#141C2B]">
                {event.eventLabel}
              </span>
            </div>
            <h2
              id="calendar-modal-title"
              className="font-display text-xl font-bold text-[#141C2B] leading-snug"
            >
              {event.examName}
            </h2>
            <p className="mt-1 text-xs text-[#4B5563]">{event.conductingBody}</p>
          </div>
          <button
            type="button"
            id="close-calendar-modal-btn"
            onClick={onClose}
            aria-label="Close event dialog"
            className="rounded-lg border border-[#E5DFD3] p-1.5 text-[#4B5563] hover:bg-[#F3EFE7] hover:text-[#141C2B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-[#4B5563]">Scheduled Date</span>
          <span className="font-mono text-sm font-bold text-[#141C2B] tabular-nums">
            {formatDate(event.date)}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            id="modal-download-ics-btn"
            onClick={() => downloadICS([event], `${event.examId}-${event.eventType}.ics`)}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#047857]/30 bg-[#047857]/[0.08] px-3.5 py-2.5 text-xs font-semibold text-[#065F46] hover:bg-[#047857]/15 transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Download .ics</span>
          </button>
          <a
            id="modal-google-calendar-link"
            href={buildGoogleCalendarUrl(event)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B3B6F] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#152E58] transition-colors"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>Add to Google Calendar</span>
          </a>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] pt-4 text-xs">
          <div className="flex items-center gap-3">
            <a
              href={event.notificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#4B5563] hover:text-[#1B3B6F]"
            >
              <FileText className="h-3.5 w-3.5" />
              Notification PDF
            </a>
            <a
              href={event.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-[#4B5563] hover:text-[#1B3B6F]"
            >
              Portal
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
          <button
            type="button"
            id="modal-view-cutoffs-btn"
            onClick={() => {
              onClose()
              onOpenCutoffs(event.exam)
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-[#1B3B6F] hover:underline"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>View Cutoffs &amp; Details</span>
          </button>
        </div>
      </div>
    </div>
  )
}
