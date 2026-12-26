import { DATE_EVENT_META } from './constants.js'
import { parseISODate } from './examStatus.js'

const EVENT_ORDER = [
  'apply_start',
  'apply_end',
  'admit_card_date',
  'prelims_date',
  'exam_end_date',
  'mains_date',
  'interview_date',
]

function toCompactDate(dateObj) {
  const y = dateObj.getUTCFullYear()
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getUTCDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function addOneDay(dateObj) {
  const next = new Date(dateObj.getTime())
  next.setUTCDate(next.getUTCDate() + 1)
  return next
}

function escapeICSText(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

export function extractCalendarEvents(exams = []) {
  const events = []
  for (const exam of exams) {
    const dates = exam?.important_dates || {}
    for (const eventType of EVENT_ORDER) {
      const dateStr = dates[eventType]
      if (!dateStr || !parseISODate(dateStr)) continue
      const meta = DATE_EVENT_META[eventType]
      events.push({
        id: `${exam.id}-${eventType}-${dateStr}`,
        examId: exam.id,
        examName: exam.name,
        shortName: exam.short_name || exam.name,
        conductingBody: exam.conducting_body,
        category: exam.category,
        examLevel: exam.exam_level,
        eventType,
        eventLabel: meta.label,
        eventShort: meta.short,
        eventColor: meta.color,
        date: dateStr,
        officialUrl: exam.official_portal_url,
        notificationUrl: exam.official_notification_pdf_url,
        verificationStatus: exam.verification?.status || 'Tentative Calendar',
        exam,
      })
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.shortName.localeCompare(b.shortName))
}

/**
 * Generate RFC 5545 compliant .ics calendar content with CRLF line endings and 3-day reminders.
 */
export function buildICSString(events = []) {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BharatExamHub//Unified Indian Exam Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:BharatExamHub Exam Schedule',
  ]

  for (const ev of events) {
    const startObj = parseISODate(ev.date)
    if (!startObj) continue
    const endObj = addOneDay(startObj)
    const summary = `${ev.shortName} — ${ev.eventLabel}`
    const description = [
      `Exam: ${ev.examName}`,
      `Conducting Body: ${ev.conductingBody}`,
      `Category: ${ev.category} (${ev.examLevel})`,
      `Status: ${ev.verificationStatus}`,
      `Official Portal: ${ev.officialUrl}`,
      `Notification PDF: ${ev.notificationUrl}`,
    ].join('\n')

    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@bharatexamhub.org`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${toCompactDate(startObj)}`,
      `DTEND;VALUE=DATE:${toCompactDate(endObj)}`,
      `SUMMARY:${escapeICSText(summary)}`,
      `DESCRIPTION:${escapeICSText(description)}`,
      `CATEGORIES:${escapeICSText(ev.category)}`,
      `URL:${ev.officialUrl}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeICSText(`Reminder: ${summary} in 3 days`)}`,
      'TRIGGER:-P3D',
      'END:VALARM',
      'END:VEVENT'
    )
  }

  lines.push('END:VCALENDAR', '')
  return lines.join('\r\n')
}

export function downloadICS(events = [], filename = 'bharatexamhub-schedule.ics') {
  const icsContent = buildICSString(events)
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function buildGoogleCalendarUrl(event) {
  const startObj = parseISODate(event?.date)
  if (!startObj) return '#'
  const endObj = addOneDay(startObj)
  const dates = `${toCompactDate(startObj)}/${toCompactDate(endObj)}`
  const title = `${event.shortName} — ${event.eventLabel}`
  const details = `${event.examName} (${event.conductingBody})\nStatus: ${event.verificationStatus}\nOfficial Portal: ${event.officialUrl}\nNotification: ${event.notificationUrl}`

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates,
    details,
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
