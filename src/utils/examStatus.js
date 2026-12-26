const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/**
 * Safely parse YYYY-MM-DD into a UTC-midnight Date to avoid local timezone off-by-one shifts.
 */
export function parseISODate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const d = new Date(Date.UTC(year, month - 1, day))
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null
  }
  return d
}

/**
 * Normalize any Date object or YYYY-MM-DD string to a UTC-midnight Date representing its calendar day.
 */
export function toReferenceDay(referenceDate = new Date()) {
  if (typeof referenceDate === 'string') {
    return parseISODate(referenceDate) ?? toReferenceDay(new Date())
  }
  return new Date(
    Date.UTC(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate()
    )
  )
}

export function daysBetween(startDay, endDay) {
  const MS_PER_DAY = 86_400_000
  return Math.round((endDay.getTime() - startDay.getTime()) / MS_PER_DAY)
}

export function formatDate(dateStr, fallback = 'TBA') {
  const d = parseISODate(dateStr)
  if (!d) return fallback
  const day = String(d.getUTCDate()).padStart(2, '0')
  const mon = MONTH_NAMES[d.getUTCMonth()]
  const yr = d.getUTCFullYear()
  return `${day} ${mon} ${yr}`
}

export function formatMonthKey(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey || '')
  if (!match) return monthKey || ''
  const year = match[1]
  const monthIdx = Number(match[2]) - 1
  if (monthIdx < 0 || monthIdx > 11) return monthKey
  return `${MONTH_NAMES_FULL[monthIdx]} ${year}`
}

export function formatISOTimestamp(isoStr) {
  if (!isoStr) return 'Unknown'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return isoStr
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }) + ' · ' + d.toISOString().slice(11, 16) + ' UTC'
}

export function isOpenNow(exam, referenceDate = new Date()) {
  const today = toReferenceDay(referenceDate)
  const applyStart = parseISODate(exam?.important_dates?.apply_start)
  const applyEnd = parseISODate(exam?.important_dates?.apply_end)
  return Boolean(applyStart && applyEnd && today >= applyStart && today <= applyEnd)
}

export function isClosingSoon(exam, referenceDate = new Date()) {
  if (!isOpenNow(exam, referenceDate)) return false
  const today = toReferenceDay(referenceDate)
  const applyEnd = parseISODate(exam?.important_dates?.apply_end)
  const daysLeft = daysBetween(today, applyEnd)
  return daysLeft >= 0 && daysLeft < 7
}

export function getExamStatus(exam, referenceDate = new Date()) {
  const today = toReferenceDay(referenceDate)
  const dates = exam?.important_dates || {}
  const applyStart = parseISODate(dates.apply_start)
  const applyEnd = parseISODate(dates.apply_end)
  const admitCard = parseISODate(dates.admit_card_date)
  const prelims = parseISODate(dates.prelims_date)
  const examEnd = parseISODate(dates.exam_end_date) || prelims
  const mains = parseISODate(dates.mains_date)

  // 1. Currently open application window
  if (applyStart && applyEnd && today >= applyStart && today <= applyEnd) {
    const daysLeft = daysBetween(today, applyEnd)
    if (daysLeft < 7) {
      return {
        key: 'closing_soon',
        label: 'Closing Soon',
        countdown:
          daysLeft === 0
            ? 'Closes today'
            : daysLeft === 1
              ? 'Closes tomorrow'
              : `Closes in ${daysLeft}d`,
        daysLeft,
        urgency: 'high',
      }
    }
    return {
      key: 'open_now',
      label: 'Open Now',
      countdown: `${daysLeft} days left`,
      daysLeft,
      urgency: 'open',
    }
  }

  // 2. Admit card live / multi-day prelims exam ongoing
  if (admitCard && today >= admitCard && examEnd && today <= examEnd) {
    const isOngoing = Boolean(prelims && today >= prelims && today <= examEnd)
    const daysToTarget = prelims && today < prelims
      ? daysBetween(today, prelims)
      : daysBetween(today, examEnd)
    return {
      key: 'admit_card_out',
      label: isOngoing ? 'Exam Ongoing' : 'Admit Card Out',
      countdown: isOngoing
        ? daysToTarget === 0
          ? 'Last day today'
          : `Ends in ${daysToTarget}d`
        : daysToTarget === 0
          ? 'Exam today'
          : daysToTarget === 1
            ? 'Exam tomorrow'
            : `Exam in ${daysToTarget}d`,
      daysLeft: daysToTarget,
      urgency: 'admit',
    }
  }

  // 3. Imminent Mains after Prelims (admit card already released, <= 10 days to Mains)
  if (prelims && today > prelims && mains && today <= mains) {
    const daysToMains = daysBetween(today, mains)
    if (admitCard && today >= admitCard && daysToMains <= 10) {
      return {
        key: 'admit_card_out',
        label: 'Admit Card Out',
        countdown:
          daysToMains === 0
            ? 'Mains today'
            : daysToMains === 1
              ? 'Mains tomorrow'
              : `Mains in ${daysToMains}d`,
        daysLeft: daysToMains,
        urgency: 'admit',
      }
    }
    return {
      key: 'upcoming',
      label: 'Upcoming Mains',
      countdown: `Mains in ${daysToMains}d`,
      daysLeft: daysToMains,
      urgency: 'upcoming',
    }
  }

  // 4. Upcoming application opening
  if (applyStart && today < applyStart) {
    const daysToOpen = daysBetween(today, applyStart)
    return {
      key: 'upcoming',
      label: 'Upcoming',
      countdown:
        daysToOpen === 1
          ? 'Opens tomorrow'
          : `Opens in ${daysToOpen}d`,
      daysLeft: daysToOpen,
      urgency: 'upcoming',
    }
  }

  // 5. Registration closed, waiting for upcoming Prelims/CBT
  if (prelims && today < prelims) {
    const daysToExam = daysBetween(today, prelims)
    return {
      key: 'upcoming',
      label: 'Upcoming',
      countdown:
        applyEnd && today > applyEnd
          ? `Reg. Closed · Exam in ${daysToExam}d`
          : `Exam in ${daysToExam}d`,
      daysLeft: daysToExam,
      urgency: 'upcoming',
    }
  }

  // 6. Future mains with no prelims date
  if (mains && today < mains) {
    const daysToMains = daysBetween(today, mains)
    return {
      key: 'upcoming',
      label: 'Upcoming',
      countdown: `Mains in ${daysToMains}d`,
      daysLeft: daysToMains,
      urgency: 'upcoming',
    }
  }

  return {
    key: 'completed',
    label: 'Next Cycle Awaited',
    countdown: exam?.status_note ? 'See status note' : 'Awaiting 2027 notice',
    daysLeft: null,
    urgency: 'muted',
  }
}

export function examMatchesStatusFilter(exam, statusFilter, referenceDate = new Date()) {
  if (!statusFilter || statusFilter === 'all') return true
  if (statusFilter === 'open_now') return isOpenNow(exam, referenceDate)
  if (statusFilter === 'closing_soon') return isClosingSoon(exam, referenceDate)
  return getExamStatus(exam, referenceDate).key === statusFilter
}

export function examMatchesMonth(exam, monthKey) {
  if (!monthKey || monthKey === 'all') return true
  const dates = exam?.important_dates || {}
  const keys = [
    'notification_date',
    'apply_start',
    'apply_end',
    'admit_card_date',
    'prelims_date',
    'exam_end_date',
    'mains_date',
    'interview_date',
  ]
  return keys.some((key) => typeof dates[key] === 'string' && dates[key].startsWith(monthKey))
}

export function getAvailableMonths(exams = []) {
  const keys = [
    'notification_date',
    'apply_start',
    'apply_end',
    'admit_card_date',
    'prelims_date',
    'exam_end_date',
    'mains_date',
    'interview_date',
  ]
  const set = new Set()
  for (const exam of exams) {
    const dates = exam?.important_dates || {}
    for (const key of keys) {
      if (typeof dates[key] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dates[key])) {
        set.add(dates[key].slice(0, 7))
      }
    }
  }
  return Array.from(set)
    .sort()
    .map((value) => ({ value, label: formatMonthKey(value) }))
}

export function getStatusCounts(exams = [], referenceDate = new Date()) {
  let openNow = 0
  let closingSoon = 0
  let admitCardOut = 0
  let upcoming = 0
  let completed = 0
  for (const exam of exams) {
    if (isOpenNow(exam, referenceDate)) openNow += 1
    if (isClosingSoon(exam, referenceDate)) closingSoon += 1
    const st = getExamStatus(exam, referenceDate).key
    if (st === 'admit_card_out') admitCardOut += 1
    if (st === 'upcoming') upcoming += 1
    if (st === 'completed') completed += 1
  }
  return { total: exams.length, openNow, closingSoon, admitCardOut, upcoming, completed }
}
