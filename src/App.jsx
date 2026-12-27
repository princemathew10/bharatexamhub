import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AlertCircle, GitBranch, RefreshCw, ShieldCheck, Undo2, X } from 'lucide-react'
import Navbar from './components/Navbar.jsx'
import CutoffDrawer from './components/CutoffDrawer.jsx'
import TimelinePage from './pages/TimelinePage.jsx'
import MyTrackerPage from './pages/MyTrackerPage.jsx'
import EligibilityPage from './pages/EligibilityPage.jsx'
import {
  TRACKER_STORAGE_KEY,
  addExamToTracker,
  getUrgentTrackerAlerts,
  loadTrackedExams,
  removeExamFromTracker,
  saveTrackedExams,
  updateTrackerEntry,
} from './utils/trackerStorage.js'

const ROUTE_TITLES = {
  '/': 'Explore Exams — BharatExamHub',
  '/tracker': 'My Exam Tracker — BharatExamHub',
  '/eligibility': 'Smart Eligibility Finder — BharatExamHub',
}

export default function App() {
  const location = useLocation()
  const [dataset, setDataset] = useState({ exams: [], last_updated_iso: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedExam, setSelectedExam] = useState(null)
  const [trackedMap, setTrackedMap] = useState(() => loadTrackedExams())
  const [undoToast, setUndoToast] = useState(null) // { examId, name, entry }
  const toastTimerRef = useRef(null)

  const loadExams = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // import.meta.env.BASE_URL resolves relative './' properly on GitHub Pages subpaths
      const res = await fetch(`${import.meta.env.BASE_URL}data/exams.json`, {
        cache: 'no-cache',
      })
      if (!res.ok) {
        throw new Error(`Failed to fetch exams.json (HTTP ${res.status})`)
      }
      const json = await res.json()
      if (!Array.isArray(json.exams)) {
        throw new Error('Malformed exams.json payload: expected "exams" array.')
      }
      setDataset(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load exam dataset.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadExams()
  }, [loadExams])

  useEffect(() => {
    document.title = ROUTE_TITLES[location.pathname] || ROUTE_TITLES['/']
  }, [location.pathname])

  // Persist tracker state in localStorage whenever it changes
  useEffect(() => {
    saveTrackedExams(trackedMap)
  }, [trackedMap])

  // Sync tracker across browser tabs
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === TRACKER_STORAGE_KEY) {
        setTrackedMap(loadTrackedExams())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const handleToggleTrack = useCallback(
    (examId) => {
      setTrackedMap((prev) => {
        if (prev[examId]) {
          const removedEntry = prev[examId]
          const examObj = dataset.exams.find((e) => e.id === examId)
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
          setUndoToast({
            examId,
            name: examObj?.short_name || examObj?.name || 'Exam',
            entry: removedEntry,
          })
          toastTimerRef.current = setTimeout(() => setUndoToast(null), 5000)
          return removeExamFromTracker(prev, examId)
        }
        setUndoToast(null)
        return addExamToTracker(prev, examId)
      })
    },
    [dataset.exams]
  )

  const handleUndoRemove = useCallback(() => {
    if (!undoToast) return
    const { examId, entry } = undoToast
    setTrackedMap((prev) => ({ ...prev, [examId]: entry }))
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setUndoToast(null)
  }, [undoToast])

  const handleUpdateTracked = useCallback((examId, patch) => {
    setTrackedMap((prev) => updateTrackerEntry(prev, examId, patch))
  }, [])

  const handleReplaceTracker = useCallback((nextMap) => {
    setTrackedMap(nextMap || {})
  }, [])

  const trackedCount = useMemo(() => {
    if (!dataset.exams.length) return Object.keys(trackedMap).length
    const valid = new Set(dataset.exams.map((e) => e.id))
    return Object.keys(trackedMap).filter((id) => valid.has(id)).length
  }, [dataset.exams, trackedMap])

  const urgentAlertCount = useMemo(() => {
    if (!dataset.exams.length) return 0
    return getUrgentTrackerAlerts(dataset.exams, trackedMap).filter(
      (a) => a.severity === 'critical' || a.severity === 'warning'
    ).length
  }, [dataset.exams, trackedMap])

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#141C2B]">
      <Navbar
        lastUpdatedIso={dataset.last_updated_iso}
        examCount={dataset.exams.length}
        trackedCount={trackedCount}
        urgentAlertCount={urgentAlertCount}
      />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {loading ? (
          <div aria-busy="true" aria-label="Loading exam data" className="space-y-6">
            <div className="h-24 w-full max-w-2xl rounded-xl bg-[#F3EFE7] animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-3 animate-pulse"
                >
                  <div className="h-5 w-1/2 rounded bg-[#F3EFE7]" />
                  <div className="h-6 w-4/5 rounded bg-[#F3EFE7]" />
                  <div className="h-4 w-2/5 rounded bg-[#F3EFE7]" />
                  <div className="h-14 w-full rounded bg-[#FAF8F4] mt-6" />
                </div>
              ))}
            </div>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-2xl border border-[#C85A17]/30 bg-white p-6 text-center shadow-xs"
          >
            <AlertCircle className="mx-auto h-9 w-9 text-[#C85A17]" />
            <h1 className="mt-3 font-display text-xl font-bold text-[#141C2B]">
              Could not load exam dataset
            </h1>
            <p className="mt-1.5 text-sm text-[#4B5563]">{error}</p>
            <button
              type="button"
              onClick={loadExams}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1B3B6F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#152E58]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <Routes>
            <Route
              path="/"
              element={
                <TimelinePage
                  exams={dataset.exams}
                  onOpenCutoffs={setSelectedExam}
                  trackedMap={trackedMap}
                  onToggleTrack={handleToggleTrack}
                />
              }
            />
            <Route
              path="/tracker"
              element={
                <MyTrackerPage
                  exams={dataset.exams}
                  trackedMap={trackedMap}
                  onToggleTrack={handleToggleTrack}
                  onUpdateTracked={handleUpdateTracked}
                  onReplaceTracker={handleReplaceTracker}
                  onOpenCutoffs={setSelectedExam}
                />
              }
            />
            <Route path="/calendar" element={<Navigate to="/tracker" replace />} />
            <Route
              path="/eligibility"
              element={
                <EligibilityPage
                  exams={dataset.exams}
                  onOpenCutoffs={setSelectedExam}
                  trackedMap={trackedMap}
                  onToggleTrack={handleToggleTrack}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>

      <footer className="border-t border-[#E5DFD3] bg-[#F3EFE7]/50 mt-12">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#4B5563]">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#141C2B]">
              <ShieldCheck className="h-4 w-4 text-[#047857]" />
              <span>BharatExamHub · Open Public Reference</span>
            </div>
            <p>
              Dates and cutoffs are verified semi-weekly via automated PR checks against official
              govt/court/NTA/IBPS notices &amp; triangulated sources. Always cross-verify final details before applying.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <span className="font-mono text-[11px] tabular-nums">
              Schema v{dataset.schema_version || '1.2.0'}
            </span>
            <a
              href="./data/exams.json"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#1B3B6F] hover:underline"
            >
              Raw JSON
            </a>
            <span className="inline-flex items-center gap-1 text-[#4B5563]">
              <GitBranch className="h-3.5 w-3.5" />
              GitHub Pages Ready
            </span>
          </div>
        </div>
      </footer>

      <CutoffDrawer
        exam={selectedExam}
        onClose={() => setSelectedExam(null)}
        trackedEntry={selectedExam ? trackedMap[selectedExam.id] || null : null}
        onToggleTrack={handleToggleTrack}
        onUpdateTracked={handleUpdateTracked}
      />

      {undoToast && (
        <div
          id="tracker-undo-toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-xl bg-[#141C2B] px-4 py-2.5 text-xs font-medium text-white shadow-xl"
        >
          <span>Removed <strong>{undoToast.name}</strong> from My Tracker</span>
          <button
            type="button"
            onClick={handleUndoRemove}
            className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25 transition-colors"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={() => setUndoToast(null)}
            aria-label="Dismiss notification"
            className="text-white/70 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
