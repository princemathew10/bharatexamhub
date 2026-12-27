import {
  daysBetween,
  formatDate,
  getExamStatus,
  isClosingSoon,
  isOpenNow,
  parseISODate,
  toReferenceDay,
} from './examStatus.js'
import { extractCalendarEvents } from './calendarExport.js'
import { TRACKER_CHECKLIST_ITEMS, TRACKER_STAGE_MAP, TRACKER_STAGES } from './constants.js'

export const TRACKER_STORAGE_KEY = 'bharatexamhub.my_tracker.v1'

export const DEFAULT_CHECKLIST = Object.freeze(
  Object.fromEntries(TRACKER_CHECKLIST_ITEMS.map((item) => [item.key, false]))
)

const VALID_STAGE_KEYS = new Set(TRACKER_STAGES.map((s) => s.key))

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 }

export function createTrackerEntry(
  examId,
  initialStage = 'watching',
  nowIso = new Date().toISOString()
) {
  const safeStage = VALID_STAGE_KEYS.has(initialStage) ? initialStage : 'watching'
  return {
    examId,
    stage: safeStage,
    addedAtIso: nowIso,
    updatedAtIso: nowIso,
    applicationNo: '',
    notes: '',
    checklist: { ...DEFAULT_CHECKLIST },
  }
}

export function sanitizeTrackerMap(raw, validExamIdsSet = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const cleaned = {}
  const nowIso = new Date().toISOString()

  for (const [key, val] of Object.entries(raw)) {
    if (typeof key !== 'string' || !key) continue
    if (validExamIdsSet && !validExamIdsSet.has(key)) continue
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue

    const examId = typeof val.examId === 'string' && val.examId ? val.examId : key
    if (validExamIdsSet && !validExamIdsSet.has(examId)) continue

    const stage = VALID_STAGE_KEYS.has(val.stage) ? val.stage : 'watching'
    const checklist = { ...DEFAULT_CHECKLIST }
    if (val.checklist && typeof val.checklist === 'object') {
      for (const item of TRACKER_CHECKLIST_ITEMS) {
        checklist[item.key] = Boolean(val.checklist[item.key])
      }
    }

    cleaned[examId] = {
      examId,
      stage,
      addedAtIso: typeof val.addedAtIso === 'string' ? val.addedAtIso : nowIso,
      updatedAtIso: typeof val.updatedAtIso === 'string' ? val.updatedAtIso : nowIso,
      applicationNo: typeof val.applicationNo === 'string' ? val.applicationNo.slice(0, 80) : '',
      notes: typeof val.notes === 'string' ? val.notes.slice(0, 1200) : '',
      checklist,
    }
  }
  return cleaned
}

export function loadTrackedExams(storage = globalThis?.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return {}
  try {
    const rawText = storage.getItem(TRACKER_STORAGE_KEY)
    if (!rawText) return {}
    const parsed = JSON.parse(rawText)
    // Support either bare map or versioned wrapper { tracked: {...} }
    const candidate = parsed && typeof parsed === 'object' && parsed.tracked ? parsed.tracked : parsed
    return sanitizeTrackerMap(candidate)
  } catch {
    return {}
  }
}

export function saveTrackedExams(map, storage = globalThis?.localStorage) {
  if (!storage || typeof storage.setItem !== 'function') return false
  try {
    storage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(sanitizeTrackerMap(map)))
    return true
  } catch {
    return false
  }
}

export function addExamToTracker(
  map = {},
  examId,
  initialStage = 'watching',
  nowIso = new Date().toISOString()
) {
  if (!examId) return map
  if (map[examId]) return map
  return {
    ...map,
    [examId]: createTrackerEntry(examId, initialStage, nowIso),
  }
}

export function removeExamFromTracker(map = {}, examId) {
  if (!examId || !map[examId]) return map
  const next = { ...map }
  delete next[examId]
  return next
}

export function updateTrackerEntry(
  map = {},
  examId,
  patch = {},
  nowIso = new Date().toISOString()
) {
  if (!examId) return map
  const existing = map[examId] || createTrackerEntry(examId, 'watching', nowIso)
  const nextStage =
    patch.stage !== undefined && VALID_STAGE_KEYS.has(patch.stage)
      ? patch.stage
      : existing.stage
  const nextChecklist = patch.checklist
    ? { ...existing.checklist, ...patch.checklist }
    : existing.checklist

  // Ensure checklist contains only known boolean keys
  const sanitizedChecklist = { ...DEFAULT_CHECKLIST }
  for (const item of TRACKER_CHECKLIST_ITEMS) {
    sanitizedChecklist[item.key] = Boolean(nextChecklist[item.key])
  }

  return {
    ...map,
    [examId]: {
      ...existing,
      stage: nextStage,
      applicationNo:
        patch.applicationNo !== undefined
          ? String(patch.applicationNo).slice(0, 80)
          : existing.applicationNo,
      notes:
        patch.notes !== undefined
          ? String(patch.notes).slice(0, 1200)
          : existing.notes,
      checklist: sanitizedChecklist,
      updatedAtIso: nowIso,
    },
  }
}

export function countChecklistCompleted(entry) {
  if (!entry?.checklist) return 0
  return TRACKER_CHECKLIST_ITEMS.reduce(
    (sum, item) => sum + (entry.checklist[item.key] ? 1 : 0),
    0
  )
}

export function getNextMilestone(exam, referenceDate = new Date()) {
  if (!exam) return null
  const today = toReferenceDay(referenceDate)
  const events = extractCalendarEvents([exam])
  for (const event of events) {
    const dt = parseISODate(event.date)
    if (!dt) continue
    if (dt >= today) {
      return { event, daysAway: daysBetween(today, dt) }
    }
  }
  return null
}

/**
 * Derive prioritized "Don't Miss Out" action alerts for tracked exams.
 */
export function getUrgentTrackerAlerts(exams = [], trackerMap = {}, referenceDate = new Date()) {
  const alerts = []
  const today = toReferenceDay(referenceDate)
  const examById = new Map(exams.map((e) => [e.id, e]))

  for (const [examId, entry] of Object.entries(trackerMap || {})) {
    const exam = examById.get(examId)
    if (!exam || !entry) continue
    if (entry.stage === 'completed') continue

    const stageMeta = TRACKER_STAGE_MAP[entry.stage] || TRACKER_STAGE_MAP.watching
    const status = getExamStatus(exam, today)

    // 1. Critical: application window is open/closing soon, still marked "watching"
    if (isOpenNow(exam, today) && entry.stage === 'watching') {
      const closingSoon = isClosingSoon(exam, today)
      const applyEnd = parseISODate(exam.important_dates?.apply_end)
      const dl = applyEnd ? daysBetween(today, applyEnd) : status.daysLeft
      const dlText =
        dl === 0 ? 'closes today' : dl === 1 ? 'closes tomorrow' : `closes in ${dl}d`
      alerts.push({
        id: `${exam.id}-apply-alert`,
        examId: exam.id,
        exam,
        entry,
        severity: 'critical',
        title: closingSoon ? 'Closing Soon — Not Applied Yet' : 'Application Open — Action Needed',
        message: `Application ${dlText} (${formatDate(exam.important_dates?.apply_end)}) and is still marked "${stageMeta.shortLabel}".`,
        daysAway: dl ?? 0,
        suggestedStage: 'applied',
        suggestedLabel: 'Mark Applied',
        portalUrl: exam.official_portal_url,
      })
      continue
    }

    // 2. Warning: admit card released or exam ongoing, still before "admit_card" stage
    if (status.key === 'admit_card_out' && stageMeta.order < TRACKER_STAGE_MAP.admit_card.order) {
      alerts.push({
        id: `${exam.id}-admit-alert`,
        examId: exam.id,
        exam,
        entry,
        severity: 'warning',
        title: status.label === 'Exam Ongoing' ? 'Exam Ongoing — Download Hall Ticket' : 'Admit Card Live',
        message: `${status.label} (${status.countdown}). Confirm your exam city, shift & hall ticket now.`,
        daysAway: status.daysLeft ?? 0,
        suggestedStage: 'admit_card',
        suggestedLabel: 'Mark Admit Card Ready',
        portalUrl: exam.official_portal_url,
      })
      continue
    }

    // 3. Info: any upcoming milestone within the next 14 days
    const next = getNextMilestone(exam, today)
    if (next && next.daysAway >= 0 && next.daysAway <= 14) {
      const when =
        next.daysAway === 0
          ? 'today'
          : next.daysAway === 1
            ? 'tomorrow'
            : `in ${next.daysAway}d`
      alerts.push({
        id: `${exam.id}-milestone-${next.event.eventType}`,
        examId: exam.id,
        exam,
        entry,
        severity: 'info',
        title: next.event.eventLabel,
        message: `${next.event.eventLabel} ${when} (${formatDate(next.event.date)}).`,
        daysAway: next.daysAway,
        suggestedStage: null,
        suggestedLabel: null,
        portalUrl: exam.official_portal_url,
      })
    }
  }

  return alerts.sort(
    (a, b) =>
      (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9) ||
      a.daysAway - b.daysAway ||
      a.exam.name.localeCompare(b.exam.name)
  )
}

export function exportTrackerJSON(trackerMap = {}) {
  return JSON.stringify(
    {
      app: 'BharatExamHub',
      schema: 'my_tracker.v1',
      exported_at_iso: new Date().toISOString(),
      tracked: sanitizeTrackerMap(trackerMap),
    },
    null,
    2
  )
}

export function parseTrackerImportJSON(jsonText, validExamIdsSet = null) {
  let parsed
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please select a BharatExamHub tracker backup.' }
  }
  const candidate =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.tracked
      ? parsed.tracked
      : parsed

  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'Backup JSON does not contain valid tracked exam records.' }
  }

  const sanitized = sanitizeTrackerMap(candidate, validExamIdsSet)
  const count = Object.keys(sanitized).length
  if (count === 0) {
    return { ok: false, error: 'No matching tracked exams found in this backup file.' }
  }
  return { ok: true, tracked: sanitized, count }
}
