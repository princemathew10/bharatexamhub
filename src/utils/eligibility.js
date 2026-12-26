import { parseISODate, formatDate, daysBetween } from './examStatus.js'

/**
 * Compute exact calendar age (years, months, days) as of referenceDateStr (YYYY-MM-DD).
 * Handles varying month lengths and leap years accurately.
 */
export function calculateExactAge(dobStr, referenceDateStr) {
  const dob = parseISODate(dobStr)
  const ref = parseISODate(referenceDateStr)
  if (!dob || !ref) return null
  if (dob > ref) {
    return {
      years: 0,
      months: 0,
      days: 0,
      totalDays: -daysBetween(ref, dob),
      invalid: true,
      formatted: 'Invalid DOB',
    }
  }

  let years = ref.getUTCFullYear() - dob.getUTCFullYear()
  let months = ref.getUTCMonth() - dob.getUTCMonth()
  let days = ref.getUTCDate() - dob.getUTCDate()

  if (days < 0) {
    // Days in the calendar month immediately preceding ref
    const prevMonthLastDay = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 0)).getUTCDate()
    days += prevMonthLastDay
    months -= 1
  }

  if (months < 0) {
    months += 12
    years -= 1
  }

  return {
    years,
    months,
    days,
    totalDays: daysBetween(dob, ref),
    invalid: false,
    formatted: `${years}y ${months}m ${days}d`,
  }
}

export function isAtLeastAge(age, minYears) {
  if (!age || age.invalid) return false
  return age.years >= minYears
}

export function isWithinMaxAge(age, maxYears) {
  if (!age || age.invalid) return false
  return age.years < maxYears || (age.years === maxYears && age.months === 0 && age.days === 0)
}

function deriveEarnedDegrees(qualification, stream) {
  const degrees = new Set()
  if (!qualification) return degrees

  // Every tier builds on Class 10 / Matriculation
  degrees.add('10th / Matriculation')
  if (qualification === 'Class 10 / Matriculation') {
    return degrees
  }

  // Class 12 and above
  degrees.add('10+2 / Class 12')

  if (qualification === '3-Year Engineering Diploma') {
    degrees.add('Diploma (3-Year Engineering)')
    return degrees
  }

  if (qualification === "Bachelor's Degree (Graduation)" || qualification === "Master's Degree (Postgraduation)") {
    degrees.add('Graduate (Any Discipline)')
    if (stream === 'Engineering') degrees.add('B.Tech / B.E.')
    if (stream === 'Science') degrees.add('B.Sc / Integrated M.Sc')
    if (stream === 'Commerce') degrees.add('B.Com / BBA / Finance')
    if (stream === 'Law') degrees.add('LL.B / Integrated Law')
    if (stream === 'Medical') degrees.add('MBBS / BDS / Allied Medical')
  }

  if (qualification === "Master's Degree (Postgraduation)") {
    degrees.add("Postgraduate (Master's)")
  }

  if (qualification === 'CA / CS / CMA (Professional)') {
    degrees.add('CA / CS / CMA')
    degrees.add('Graduate (Any Discipline)')
    degrees.add('B.Com / BBA / Finance')
  }

  return degrees
}

/**
 * Evaluate a user profile against an exam's eligibility schema.
 * Returns { verdict: 'eligible' | 'conditional' | 'not_eligible', ageInfo, rules, conditionalReasons, failingReasons }
 */
export function evaluateEligibility(exam, profile) {
  const elig = exam?.eligibility || {}
  const dates = exam?.important_dates || {}
  const relax = elig.age_relaxations || { obc: 0, sc_st: 0, pwbd: 0, ex_servicemen: 0 }

  const isOutOfState = Boolean(
    elig.domicile_required &&
    profile.domicile &&
    profile.domicile !== elig.domicile_required
  )

  // Effective reservation category (State PSCs treat out-of-state applicants as UR)
  const effectiveCategory = isOutOfState ? 'UR' : (profile.category || 'UR')
  const isReservedForPct =
    effectiveCategory === 'SC' || effectiveCategory === 'ST' || (!isOutOfState && profile.isPwBD)

  const rules = []

  // 1. AGE RULE
  const refDateStr = dates.age_cutoff_reference_date || '2027-08-01'
  const ageInfo = profile.dob ? calculateExactAge(profile.dob, refDateStr) : null
  const usedFallbackRef = !dates.age_cutoff_reference_date

  let ageBonus = 0
  const bonusParts = []
  if (!isOutOfState) {
    if (effectiveCategory === 'OBC' && relax.obc > 0) {
      ageBonus += relax.obc
      bonusParts.push(`+${relax.obc}y OBC`)
    } else if ((effectiveCategory === 'SC' || effectiveCategory === 'ST') && relax.sc_st > 0) {
      ageBonus += relax.sc_st
      bonusParts.push(`+${relax.sc_st}y ${effectiveCategory}`)
    }
    if (profile.isPwBD && relax.pwbd > 0) {
      ageBonus += relax.pwbd
      bonusParts.push(`+${relax.pwbd}y PwBD`)
    }
    if (profile.isExServicemen && relax.ex_servicemen > 0) {
      ageBonus += relax.ex_servicemen
      bonusParts.push(`+${relax.ex_servicemen}y Ex-SM`)
    }
  }

  const effectiveMaxAge = elig.max_age_ur !== null && elig.max_age_ur !== undefined
    ? elig.max_age_ur + ageBonus
    : null

  if (elig.min_age === null && elig.max_age_ur === null) {
    rules.push({
      key: 'age',
      label: 'Age Limit',
      status: 'pass',
      detail: `No minimum or maximum age limit${ageInfo && !ageInfo.invalid ? ` (your age: ${ageInfo.formatted})` : ''}.`,
    })
  } else if (!ageInfo || ageInfo.invalid) {
    rules.push({
      key: 'age',
      label: 'Age Limit',
      status: 'fail',
      detail: 'Enter a valid Date of Birth to evaluate age limits.',
    })
  } else {
    const minOk = elig.min_age === null || isAtLeastAge(ageInfo, elig.min_age)
    const maxOk = effectiveMaxAge === null || isWithinMaxAge(ageInfo, effectiveMaxAge)
    const refLabel = usedFallbackRef ? `${formatDate(refDateStr)} (est.)` : formatDate(refDateStr)
    const limitText = `${elig.min_age ?? 'No min'}–${effectiveMaxAge ?? 'No max'} yrs`
    const bonusText = bonusParts.length > 0 ? ` (incl. ${bonusParts.join(', ')})` : (isOutOfState && profile.category !== 'UR' ? ' (UR cap for out-of-state)' : '')

    if (minOk && maxOk) {
      rules.push({
        key: 'age',
        label: 'Age Limit',
        status: 'pass',
        detail: `${ageInfo.formatted} on ${refLabel}. Allowed: ${limitText}${bonusText}.`,
      })
    } else if (!minOk) {
      rules.push({
        key: 'age',
        label: 'Age Limit',
        status: 'fail',
        detail: `${ageInfo.formatted} on ${refLabel} is below minimum ${elig.min_age} yrs.`,
      })
    } else {
      rules.push({
        key: 'age',
        label: 'Age Limit',
        status: 'fail',
        detail: `${ageInfo.formatted} on ${refLabel} exceeds max ${effectiveMaxAge} yrs${bonusText}.`,
      })
    }
  }

  // 2. QUALIFICATION RULE
  const earnedDegrees = deriveEarnedDegrees(profile.qualification, profile.stream)
  const allowedDegrees = elig.allowed_degrees || []
  const degreeMatch = allowedDegrees.some((deg) => earnedDegrees.has(deg))
  const isHigherDegreeOnUGEntrance =
    (exam.id === 'jee-main') &&
    (profile.qualification === "Bachelor's Degree (Graduation)" || profile.qualification === "Master's Degree (Postgraduation)")

  if (!degreeMatch) {
    rules.push({
      key: 'qualification',
      label: 'Qualification',
      status: 'fail',
      detail: `Requires ${allowedDegrees.join(' or ')}. Selected: ${profile.qualification || 'None'}.`,
    })
  } else if (isHigherDegreeOnUGEntrance) {
    rules.push({
      key: 'qualification',
      label: 'Qualification',
      status: 'conditional',
      detail: `Class 12 requirement met, but JEE Main allows attempts only within 3 consecutive years of passing Class 12.`,
    })
  } else {
    rules.push({
      key: 'qualification',
      label: 'Qualification',
      status: 'pass',
      detail: `${profile.qualification} satisfies ${allowedDegrees.slice(0, 2).join(' / ')}${allowedDegrees.length > 2 ? '…' : ''}.`,
    })
  }

  // 3. STREAM RULE
  const acceptedStreams = elig.accepted_streams
  if (!acceptedStreams || acceptedStreams.length === 0) {
    if (elig.stream_conditional_note && ['sebi-grade-a', 'nabard-grade-a', 'rbi-grade-b', 'ssc-cgl', 'ssc-chsl', 'ibps-rrb-po', 'niacl-ao', 'nicl-ao'].includes(exam.id)) {
      rules.push({
        key: 'stream',
        label: 'Stream & Post Scope',
        status: 'conditional',
        detail: elig.stream_conditional_note,
      })
    } else {
      rules.push({
        key: 'stream',
        label: 'Stream / Discipline',
        status: 'pass',
        detail: 'All academic streams are accepted.',
      })
    }
  } else {
    const streamOk = acceptedStreams.includes(profile.stream)
    // Special case: SEBI Grade A allows Master's in ANY discipline even if stream isn't listed (though all 5 are listed except Medical)
    const sebiMastersOverride = exam.id === 'sebi-grade-a' && profile.qualification === "Master's Degree (Postgraduation)"
    if (streamOk || sebiMastersOverride) {
      rules.push({
        key: 'stream',
        label: 'Stream / Discipline',
        status: elig.stream_conditional_note ? 'conditional' : 'pass',
        detail: elig.stream_conditional_note || `${profile.stream} matches accepted streams (${acceptedStreams.join(', ')}).`,
      })
    } else {
      rules.push({
        key: 'stream',
        label: 'Stream / Discipline',
        status: 'fail',
        detail: `Requires ${elig.specific_stream_required || acceptedStreams.join(', ')}. Selected stream: ${profile.stream || 'None'}.`,
      })
    }
  }

  // 4. PERCENTAGE RULE
  const reqPct = isReservedForPct ? elig.min_percentage_reserved : elig.min_percentage_ur
  const pctVal = Number(profile.percentage)
  if (reqPct === null || reqPct === undefined) {
    rules.push({
      key: 'percentage',
      label: 'Minimum Marks',
      status: 'pass',
      detail: 'No minimum percentage cutoff specified (pass marks sufficient).',
    })
  } else if (Number.isNaN(pctVal) || profile.percentage === '' || profile.percentage === null) {
    rules.push({
      key: 'percentage',
      label: 'Minimum Marks',
      status: 'conditional',
      detail: `Minimum ${reqPct}% required (${effectiveCategory}${isOutOfState ? ', out-of-state UR' : ''}). Enter percentage to verify.`,
    })
  } else if (pctVal >= reqPct) {
    rules.push({
      key: 'percentage',
      label: 'Minimum Marks',
      status: 'pass',
      detail: `${pctVal.toFixed(1)}% meets the ${reqPct}% minimum for ${isReservedForPct ? 'SC/ST/PwBD' : 'UR/OBC/EWS'}.`,
    })
  } else {
    rules.push({
      key: 'percentage',
      label: 'Minimum Marks',
      status: 'fail',
      detail: `${pctVal.toFixed(1)}% is below required ${reqPct}% (${isReservedForPct ? 'SC/ST/PwBD' : 'UR/OBC/EWS'}${isOutOfState ? ' — out-of-state UR norm' : ''}).`,
    })
  }

  // 5. FINAL-YEAR RULE
  if (profile.isFinalYear) {
    if (elig.final_year_eligible) {
      rules.push({
        key: 'finalYear',
        label: 'Final-Year Status',
        status: 'conditional',
        detail: 'Final-year students may apply provisionally; proof of passing required at Mains / DV.',
      })
    } else {
      rules.push({
        key: 'finalYear',
        label: 'Final-Year Status',
        status: 'fail',
        detail: 'Degree must already be completed before the closing date; final-year students are not eligible.',
      })
    }
  } else {
    rules.push({
      key: 'finalYear',
      label: 'Completion Status',
      status: 'pass',
      detail: 'Qualification already completed.',
    })
  }

  // 6. DOMICILE RULE
  if (!elig.domicile_required) {
    rules.push({
      key: 'domicile',
      label: 'Domicile',
      status: 'pass',
      detail: 'Open to Indian citizens from all States & UTs.',
    })
  } else if (profile.domicile === elig.domicile_required) {
    rules.push({
      key: 'domicile',
      label: 'Domicile',
      status: 'pass',
      detail: `Matches ${elig.domicile_required} domicile (eligible for state reservation).`,
    })
  } else {
    rules.push({
      key: 'domicile',
      label: 'Domicile',
      status: 'conditional',
      detail: `State PSC for ${elig.domicile_required}. Out-of-state applicants (${profile.domicile || 'unspecified'}) apply under UR only; state language rules apply.`,
    })
  }

  const failingReasons = rules.filter((r) => r.status === 'fail')
  const conditionalReasons = rules.filter((r) => r.status === 'conditional')

  let verdict = 'eligible'
  if (failingReasons.length > 0) {
    verdict = 'not_eligible'
  } else if (conditionalReasons.length > 0) {
    verdict = 'conditional'
  }

  return {
    verdict,
    ageInfo,
    referenceDateStr: refDateStr,
    usedFallbackRef,
    effectiveMaxAge,
    effectiveCategory,
    isOutOfState,
    rules,
    conditionalReasons,
    failingReasons,
  }
}
