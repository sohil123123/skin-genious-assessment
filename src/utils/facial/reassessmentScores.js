import { facialParameterId, formatFacialClientScores, prepareFacialEngineInput } from './clientScoreDisplay.js'

// Baseline is the default for every reassessment. Previous-session comparison
// is an explicit report-download option only.
export function facialReassessmentReference(assessment, sessionId = null, compareTo = 'baseline') {
  const baseline = { source: 'baseline', scores: assessment?.diagnosis, images: assessment?.images || [] }
  if (compareTo !== 'previous') return baseline
  const sessions = assessment?.treatment_sessions?.treatments || []
  const current = sessions.find(item => Number(item.id) === Number(sessionId))
  const previous = current && sessions.filter(item =>
    Number(item.session_number) < Number(current.session_number) && Object.keys(item.post_diagnosis?.reassessment || {}).length,
  ).sort((a, b) => Number(b.session_number) - Number(a.session_number))[0]
  return previous
    ? { source: `session_${previous.session_number}`, scores: previous.post_diagnosis, images: previous.post_images || [] }
    : baseline
}

export function facialReassessmentView(assessment, sessionId = null) {
  const sessions = assessment?.treatment_sessions?.treatments || []
  const session = sessionId != null
    ? sessions.find(item => Number(item.id) === Number(sessionId))
    : sessions.filter(item => Object.keys(item.post_diagnosis?.reassessment || {}).length)
      .sort((a, b) => Number(b.session_number) - Number(a.session_number))[0]
  return {
    session: session || null,
    report: sessionId != null || session ? session?.post_diagnosis : assessment?.post_diagnosis,
    beforeImages: assessment?.images || [],
    afterImages: sessionId != null || session ? session?.post_images || [] : assessment?.post_images || [],
  }
}

function rowsByParameter(payload) {
  const raw = prepareFacialEngineInput(payload)
  return new Map(Object.entries(raw?.diagnosis_report || raw?.reassessment || {}).map(([key, row]) =>
    [facialParameterId(row, key), row],
  ).filter(([id]) => id))
}

export function facialReassessmentNeedsRescoring(report, reference) {
  if (report?.score_scale === 'continuous-1-100-v2') return false
  const rows = [...rowsByParameter(report).entries()].filter(([id]) => id !== 'skin_type').map(([, row]) => row)
  const referenceRows = [...rowsByParameter(reference).values()]
  return rows.length >= 5 && rows.every(row =>
    [row.before_treatment_score_or_label, row.post_treatment_score_or_label].every(value =>
      Number.isFinite(Number(value)) && Number(value) >= 1 && Number(value) <= 5,
    ),
  ) && referenceRows.some(row => Number(row.post_treatment_score_or_label ?? row.score_or_label) > 5)
}

// Rebase saved reports too, so reopening a formerly session-to-session report
// never pairs a previous-session score with a baseline image.
export function facialBaselineComparison(report, baseline) {
  if (!report?.reassessment) return report
  const original = prepareFacialEngineInput(report)
  const beforeRows = rowsByParameter(baseline)
  const reassessment = Object.fromEntries(Object.entries(original.reassessment).map(([key, row]) => {
    const id = facialParameterId(row, key)
    const beforeRow = beforeRows.get(id)
    if (!beforeRow || beforeRow.score_or_label == null) return [key, row]
    const before = beforeRow.score_or_label
    const after = row.post_treatment_score_or_label
    const polarity = beforeRow.score_polarity || row.score_polarity
    const delta = Number(after) - Number(before)
    const improved = polarity === 'higher_is_better' ? delta > 0 : delta < 0
    return [key, { ...row, before_treatment_score_or_label: before,
      before_image: beforeRow.affected_area_image ?? row.before_image,
      score_polarity: polarity,
      ...(id !== 'skin_type' && id !== 'skin_sebum_content' && Number.isFinite(delta) ? {
        result: improved ? 'improved' : 'stable',
        raw_comparison_result_internal: delta === 0 ? 'stable' : improved ? 'improved' : 'declined',
      } : {}),
    }]
  }))
  return formatFacialClientScores({ ...original, comparison_reference: 'baseline', reassessment }, {
    sebumBaseline: baseline, sebumOriginalBaseline: baseline,
  })
}

// The model writes image references and explanations, but cannot replace saved
// before scores or substitute old diagnostic grades for the fresh scoring pass.
export function finalizeFacialReassessment(report, reference, freshDiagnosis, baseline) {
  if (report?.error) return report
  const comparisonBaseline = baseline ?? reference
  const beforeRows = rowsByParameter(comparisonBaseline)
  const afterRows = rowsByParameter(freshDiagnosis)
  const original = prepareFacialEngineInput(report)
  if (!original?.reassessment || !afterRows.size) throw new Error('The reassessment scoring result is incomplete. Please process the scans again.')
  const reassessment = Object.fromEntries(Object.entries(original.reassessment).map(([key, row]) => {
    const id = facialParameterId(row, key)
    const beforeRow = beforeRows.get(id)
    const afterRow = afterRows.get(id)
    const before = beforeRow?.post_treatment_score_or_label ?? beforeRow?.score_or_label
    const after = afterRow?.score_or_label
    if (!id || before == null || after == null) throw new Error(`Missing comparison score for ${row.parameter_name || key}. Please process the scans again.`)
    if (id !== 'skin_type' && [before, after].some(value => !Number.isFinite(Number(value)) || Number(value) < 1 || Number(value) > 100)) {
      throw new Error('Reassessment scores must use the continuous 1–100 scoring scale.')
    }
    const polarity = afterRow.score_polarity || beforeRow.score_polarity
    const delta = Number(after) - Number(before)
    const improved = polarity === 'higher_is_better' ? delta > 0 : delta < 0
    const isBalance = id === 'skin_sebum_content'
    // post_treatment_score_or_label is the final treatment-day report value.
    // Keep a transient decline in the internal observation while presenting
    // the treatment-day result relative to the original baseline.
    const finalPost = id === 'skin_type' || isBalance || improved ? after : before
    return [key, { ...row,
      before_treatment_score_or_label: before,
      post_treatment_score_or_label: finalPost,
      base_post_score_or_label_internal: after,
      score_polarity: polarity,
      // Sebum is classified separately by distance to its established target.
      result: id === 'skin_type' || delta === 0 ? 'stable' : improved ? 'improved' : 'stable',
      raw_comparison_result_internal: isBalance ? row.raw_comparison_result_internal
        : id === 'skin_type' || delta === 0 ? 'stable' : improved ? 'improved' : 'declined',
    }]
  }))
  if (reassessment && Object.keys(reassessment).length !== afterRows.size) throw new Error('The reassessment omitted scoring parameters. Please process the scans again.')
  return formatFacialClientScores({ ...original, score_scale: 'continuous-1-100-v2', comparison_reference: 'baseline', reassessment }, { sebumBaseline: comparisonBaseline, sebumOriginalBaseline: comparisonBaseline })
}
