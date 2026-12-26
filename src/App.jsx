import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AlertCircle, GitBranch, RefreshCw, ShieldCheck } from 'lucide-react'
import Navbar from './components/Navbar.jsx'
import CutoffDrawer from './components/CutoffDrawer.jsx'
import TimelinePage from './pages/TimelinePage.jsx'
import CalendarPage from './pages/CalendarPage.jsx'
import EligibilityPage from './pages/EligibilityPage.jsx'

const ROUTE_TITLES = {
  '/': 'BharatExamHub — Unified Indian Exam & Cutoff Tracker',
  '/calendar': 'Exam Calendar & .ics Export — BharatExamHub',
  '/eligibility': 'Smart Eligibility Finder — BharatExamHub',
}

export default function App() {
  const location = useLocation()
  const [dataset, setDataset] = useState({ exams: [], last_updated_iso: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedExam, setSelectedExam] = useState(null)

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

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#141C2B]">
      <Navbar lastUpdatedIso={dataset.last_updated_iso} examCount={dataset.exams.length} />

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
                />
              }
            />
            <Route
              path="/calendar"
              element={
                <CalendarPage
                  exams={dataset.exams}
                  onOpenCutoffs={setSelectedExam}
                />
              }
            />
            <Route
              path="/eligibility"
              element={
                <EligibilityPage
                  exams={dataset.exams}
                  onOpenCutoffs={setSelectedExam}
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
              govt/NTA/IBPS PDFs. Always cross-verify final details on the official portal before applying.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <span className="font-mono text-[11px] tabular-nums">
              Schema v{dataset.schema_version || '1.0.0'}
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

      <CutoffDrawer exam={selectedExam} onClose={() => setSelectedExam(null)} />
    </div>
  )
}
