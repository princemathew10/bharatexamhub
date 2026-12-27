import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  parseISODate,
  getExamStatus,
  isOpenNow,
  isClosingSoon,
  examMatchesStatusFilter,
  examMatchesMonth,
  getStatusCounts,
} from '../src/utils/examStatus.js'
import {
  calculateExactAge,
  isAtLeastAge,
  isWithinMaxAge,
  evaluateEligibility,
} from '../src/utils/eligibility.js'
import {
  extractCalendarEvents,
  buildICSString,
  buildGoogleCalendarUrl,
} from '../src/utils/calendarExport.js'
import {
  parseFiltersFromParams,
  serializeFiltersToParams,
  buildShareableUrl,
} from '../src/utils/urlFilters.js'
import {
  addExamToTracker,
  removeExamFromTracker,
  updateTrackerEntry,
  loadTrackedExams,
  saveTrackedExams,
  getUrgentTrackerAlerts,
  exportTrackerJSON,
  parseTrackerImportJSON,
  countChecklistCompleted,
} from '../src/utils/trackerStorage.js'

const examsData = JSON.parse(
  readFileSync(new URL('../public/data/exams.json', import.meta.url), 'utf-8')
)
const exams = examsData.exams
const findExam = (id) => exams.find((e) => e.id === id)

test('parseISODate handles valid and invalid calendar dates safely', () => {
  const d = parseISODate('2026-12-30')
  assert.equal(d.getUTCFullYear(), 2026)
  assert.equal(d.getUTCMonth(), 11)
  assert.equal(d.getUTCDate(), 30)
  assert.equal(parseISODate('2026-02-30'), null)
  assert.equal(parseISODate('not-a-date'), null)
})

test('fact-checked 115-exam statuses calibrated accurately for 2026-12-27', () => {
  const ref = '2026-12-27'
  const counts = getStatusCounts(exams, ref)
  assert.equal(counts.total, 115)
  assert.equal(counts.openNow, 12)
  assert.equal(counts.closingSoon, 5)
  assert.equal(counts.admitCardOut, 8)
  assert.equal(counts.upcoming, 28)
  assert.equal(counts.completed, 67)

  // Verify Courts & Judiciary category exists with 15 exams
  const courtExams = exams.filter((e) => e.category === 'Courts & Judiciary')
  assert.equal(courtExams.length, 15)
  assert.equal(findExam('sci-jca').category, 'Courts & Judiciary')
  assert.equal(findExam('allahabad-hc-ro-aro').category, 'Courts & Judiciary')

  // Verify corrected closed/awaited exams are NEVER shown as Open Now
  for (const closedId of ['sbi-po', 'nicl-ao', 'niacl-ao', 'gpsc-class-1-2', 'uppsc-pcs']) {
    const ex = findExam(closedId)
    assert.ok(ex, `Missing ${closedId}`)
    assert.equal(isOpenNow(ex, ref), false, `${closedId} must NOT be open now`)
    assert.equal(isClosingSoon(ex, ref), false, `${closedId} must NOT be closing soon`)
    assert.equal(getExamStatus(ex, ref).key, 'completed', `${closedId} should be completed/awaited`)
  }

  // Verify genuinely open exams on 27 Dec 2026 (original + niche courts/engg/teaching)
  for (const openId of [
    'nabard-grade-a',
    'cuet-pg',
    'mppsc-sse',
    'uiic-assistant',
    'kerala-hc-assistant',
    'uppsc-pcs-j',
    'barc-oces',
    'bhel-et-st',
    'bel-trainee-engineer',
    'bihar-bseidc-ae-je',
    'uptet',
    'otet',
  ]) {
    assert.equal(isOpenNow(findExam(openId), ref), true, `${openId} should be open now`)
    assert.equal(examMatchesStatusFilter(findExam(openId), 'open_now', ref), true)
  }

  // Verify closing-soon (< 7d) exams
  for (const soonId of ['bhel-et-st', 'otet', 'uptet', 'bihar-bseidc-ae-je', 'uppsc-pcs-j']) {
    assert.equal(isClosingSoon(findExam(soonId), ref), true, `${soonId} should be closing soon`)
  }

  // Verify ongoing / admit card out exams
  assert.equal(getExamStatus(findExam('ssc-chsl'), ref).label, 'Exam Ongoing')
  assert.equal(getExamStatus(findExam('htet'), ref).label, 'Exam Ongoing')
  assert.equal(getExamStatus(findExam('upessc-tgt'), ref).key, 'admit_card_out')
  assert.equal(getExamStatus(findExam('ibps-clerk'), ref).key, 'admit_card_out')
  assert.equal(getExamStatus(findExam('xat'), ref).key, 'admit_card_out')
  assert.equal(getExamStatus(findExam('csir-ugc-net'), ref).label, 'Exam Ongoing')
  assert.equal(getExamStatus(findExam('upsc-cse'), ref).key, 'upcoming')
  assert.equal(examMatchesMonth(findExam('upsc-cse'), '2027-05'), true)
  assert.equal(examMatchesMonth(findExam('upsc-cse'), '2026-12'), false)
})

test('calculateExactAge handles leap years and exact birthday boundaries', () => {
  const exact32 = calculateExactAge('1995-08-01', '2027-08-01')
  assert.equal(exact32.years, 32)
  assert.equal(exact32.months, 0)
  assert.equal(exact32.days, 0)
  assert.equal(isWithinMaxAge(exact32, 32), true)

  const over32 = calculateExactAge('1995-07-31', '2027-08-01')
  assert.equal(over32.years, 32)
  assert.equal(over32.months, 0)
  assert.equal(over32.days, 1)
  assert.equal(isWithinMaxAge(over32, 32), false)

  const leapAge = calculateExactAge('2000-02-29', '2024-02-29')
  assert.equal(leapAge.years, 24)
  assert.equal(leapAge.months, 0)
  assert.equal(leapAge.days, 0)
  assert.equal(isAtLeastAge(leapAge, 21), true)

  const futureDob = calculateExactAge('2030-01-01', '2026-12-27')
  assert.equal(futureDob.invalid, true)
})

test('evaluateEligibility supports Class 10, Law, Engineering, and State PSC domicile rules', () => {
  const tenPass = {
    dob: '2006-05-15',
    category: 'UR',
    isPwBD: false,
    isExServicemen: false,
    domicile: 'Bihar',
    qualification: 'Class 10 / Matriculation',
    stream: 'Arts',
    percentage: '70',
    isFinalYear: false,
  }
  assert.equal(evaluateEligibility(findExam('ssc-mts'), tenPass).verdict, 'eligible')
  assert.equal(evaluateEligibility(findExam('ssc-gd'), tenPass).verdict, 'eligible')
  assert.equal(evaluateEligibility(findExam('rrb-group-d'), tenPass).verdict, 'eligible')
  assert.equal(evaluateEligibility(findExam('sci-court-attendant'), tenPass).verdict, 'eligible')
  assert.equal(evaluateEligibility(findExam('upsc-cse'), tenPass).verdict, 'not_eligible')
  assert.equal(evaluateEligibility(findExam('uppsc-pcs-j'), tenPass).verdict, 'not_eligible')

  const grad = {
    dob: '2001-05-15',
    category: 'OBC',
    isPwBD: false,
    isExServicemen: false,
    domicile: 'Madhya Pradesh',
    qualification: "Bachelor's Degree (Graduation)",
    stream: 'Engineering',
    percentage: '68',
    isFinalYear: false,
  }
  assert.equal(evaluateEligibility(findExam('mppsc-sse'), grad).verdict, 'eligible')
  assert.equal(evaluateEligibility(findExam('upsc-cse'), grad).verdict, 'eligible')
  const barcRes = evaluateEligibility(findExam('barc-oces'), grad)
  assert.equal(barcRes.verdict, 'conditional')
  assert.equal(barcRes.rules.find((r) => r.key === 'age').status, 'pass')
  assert.equal(barcRes.rules.find((r) => r.key === 'qualification').status, 'pass')

  // Out-of-state applicant on MPPSC gets conditional UR treatment
  const mpOut = evaluateEligibility(findExam('mppsc-sse'), { ...grad, domicile: 'Gujarat' })
  assert.equal(mpOut.verdict, 'conditional')
  assert.equal(mpOut.isOutOfState, true)
  assert.equal(mpOut.effectiveCategory, 'UR')

  // Final year provisional on UPSC vs ineligible on IBPS PO
  const fy = { ...grad, isFinalYear: true }
  assert.equal(evaluateEligibility(findExam('upsc-cse'), fy).verdict, 'conditional')
  assert.equal(evaluateEligibility(findExam('ibps-po'), fy).verdict, 'not_eligible')
  assert.equal(evaluateEligibility(findExam('nabard-grade-a'), fy).verdict, 'not_eligible')

  // Percentage thresholds
  assert.equal(evaluateEligibility(findExam('rbi-grade-b'), { ...grad, category: 'UR', percentage: '54' }).verdict, 'not_eligible')
  assert.equal(evaluateEligibility(findExam('rbi-grade-b'), { ...grad, category: 'SC', percentage: '54' }).verdict, 'conditional')
})

test('calendarExport produces valid RFC 5545 .ics and Google Calendar URLs', () => {
  const events = extractCalendarEvents([findExam('nabard-grade-a')])
  assert.ok(events.length >= 5)
  const ics = buildICSString(events)
  assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'))
  assert.ok(ics.includes('BEGIN:VEVENT\r\n'))
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270111\r\n'))
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270112\r\n'))
  assert.ok(ics.includes('TRIGGER:-P3D\r\n'))
  assert.ok(ics.includes('END:VCALENDAR\r\n'))

  const deadlineEv = events.find((e) => e.eventType === 'apply_end')
  const gcalUrl = buildGoogleCalendarUrl(deadlineEv)
  assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?'))
  assert.ok(gcalUrl.includes('dates=20270111%2F20270112'))
})

test('urlFilters round-trip serialization preserves GitHub Pages base path', () => {
  const filters = {
    q: 'BARC',
    category: 'Courts & Judiciary',
    level: 'State',
    status: 'open_now',
    month: 'all',
  }
  const params = serializeFiltersToParams(filters)
  assert.equal(params.has('month'), false)
  const parsed = parseFiltersFromParams(params)
  assert.deepEqual(parsed, filters)

  const shareUrl = buildShareableUrl(filters, {
    origin: 'https://princemathew10.github.io',
    pathname: '/bharatexamhub/',
  })
  assert.ok(shareUrl.startsWith('https://princemathew10.github.io/bharatexamhub/#/?'))
  assert.ok(shareUrl.includes('category=Courts+%26+Judiciary'))
})

test('trackerStorage handles CRUD, persistence, urgent alerts, and JSON backup round-trip', () => {
  const ref = '2026-12-27'
  const store = new Map()
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  }

  let map = loadTrackedExams(mockStorage)
  assert.deepEqual(map, {})

  map = addExamToTracker(map, 'bhel-et-st', 'watching', '2026-12-27T01:00:00Z')
  map = addExamToTracker(map, 'upessc-tgt', 'applied', '2026-12-27T01:00:00Z')
  assert.equal(Object.keys(map).length, 2)

  // Duplicate add is a no-op
  assert.equal(addExamToTracker(map, 'bhel-et-st'), map)

  // Critical alert for closing-soon unapplied exam, warning alert for admit-card-live exam
  const alertsBefore = getUrgentTrackerAlerts(exams, map, ref)
  assert.equal(alertsBefore[0].examId, 'bhel-et-st')
  assert.equal(alertsBefore[0].severity, 'critical')
  const tgtAlert = alertsBefore.find((a) => a.examId === 'upessc-tgt')
  assert.equal(tgtAlert.severity, 'warning')

  // Marking bhel-et-st as applied clears critical alert; updating checklist & notes works
  map = updateTrackerEntry(map, 'bhel-et-st', {
    stage: 'applied',
    applicationNo: 'BHEL2026-119',
    notes: 'Mock test target 80+',
    checklist: { notification_read: true, form_submitted: true },
  })
  assert.equal(countChecklistCompleted(map['bhel-et-st']), 2)
  const alertsAfter = getUrgentTrackerAlerts(exams, map, ref)
  assert.equal(alertsAfter.some((a) => a.examId === 'bhel-et-st' && a.severity === 'critical'), false)

  // Persistence round-trip
  assert.equal(saveTrackedExams(map, mockStorage), true)
  const reloaded = loadTrackedExams(mockStorage)
  assert.equal(reloaded['bhel-et-st'].applicationNo, 'BHEL2026-119')
  assert.equal(reloaded['bhel-et-st'].stage, 'applied')

  // Backup JSON export / import round-trip with valid ID filtering
  const jsonText = exportTrackerJSON(reloaded)
  const validSet = new Set(exams.map((e) => e.id))
  const imported = parseTrackerImportJSON(jsonText, validSet)
  assert.equal(imported.ok, true)
  assert.equal(imported.count, 2)
  assert.equal(parseTrackerImportJSON('{not json', validSet).ok, false)

  // Removal
  map = removeExamFromTracker(map, 'upessc-tgt')
  assert.equal(Object.keys(map).length, 1)
  assert.equal(map['upessc-tgt'], undefined)
})
