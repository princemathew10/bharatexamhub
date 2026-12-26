export const DEFAULT_FILTERS = {
  q: '',
  category: 'all',
  level: 'all',
  status: 'all',
  month: 'all',
}

/**
 * Parse filter state from HashRouter URLSearchParams with optional fallback to window.location.search.
 */
export function parseFiltersFromParams(searchParams, windowSearch = '') {
  const read = (key) => {
    const fromHash = searchParams?.get?.(key)
    if (fromHash !== null && fromHash !== undefined && fromHash !== '') return fromHash
    if (windowSearch) {
      const wp = new URLSearchParams(windowSearch)
      const fromWin = wp.get(key)
      if (fromWin) return fromWin
    }
    return null
  }

  return {
    q: read('q') || '',
    category: read('category') || 'all',
    level: read('level') || 'all',
    status: read('status') || 'all',
    month: read('month') || 'all',
  }
}

export function serializeFiltersToParams(filters) {
  const params = new URLSearchParams()
  const q = (filters?.q || '').trim()
  if (q) params.set('q', q)
  if (filters?.category && filters.category !== 'all') params.set('category', filters.category)
  if (filters?.level && filters.level !== 'all') params.set('level', filters.level)
  if (filters?.status && filters.status !== 'all') params.set('status', filters.status)
  if (filters?.month && filters.month !== 'all') params.set('month', filters.month)
  return params
}

/**
 * Build a GitHub Pages-safe HashRouter share URL retaining base subpath.
 */
export function buildShareableUrl(filters, locationLike = window.location) {
  const params = serializeFiltersToParams(filters)
  const query = params.toString()
  const base = `${locationLike.origin}${locationLike.pathname}`
  return `${base}#/${query ? `?${query}` : ''}`
}

export function countActiveFilters(filters) {
  let count = 0
  if (filters?.q?.trim()) count += 1
  if (filters?.category && filters.category !== 'all') count += 1
  if (filters?.level && filters.level !== 'all') count += 1
  if (filters?.status && filters.status !== 'all') count += 1
  if (filters?.month && filters.month !== 'all') count += 1
  return count
}
