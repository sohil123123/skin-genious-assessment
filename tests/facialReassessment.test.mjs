import test from 'node:test'
import assert from 'node:assert/strict'
import { facialReassessmentReference, finalizeFacialReassessment, facialReassessmentNeedsRescoring, facialBaselineComparison, facialReassessmentView } from '../src/utils/facial/reassessmentScores.js'
import { formatFacialClientScores, prepareFacialEngineInput } from '../src/utils/facial/clientScoreDisplay.js'

const diagnosis = (hydration = 54, glow = 52, acne = 15) => ({ diagnosis_report: {
  skin_hydration: { score_or_label: hydration, score_polarity: 'higher_is_better' },
  skin_luminosity_glow_index: { score_or_label: glow, score_polarity: 'higher_is_better' },
  visual_acne_grading: { score_or_label: acne, score_polarity: 'higher_is_worse' },
} })
const draft = () => ({ reassessment: {
  skin_hydration_score: { before_treatment_score_or_label: 4, post_treatment_score_or_label: 5, result: 'improved' },
  skin_luminosity_glow_index: { before_treatment_score_or_label: 3, post_treatment_score_or_label: 4, result: 'improved' },
  visual_acne_grading: { before_treatment_score_or_label: 2, post_treatment_score_or_label: 1, result: 'improved' },
} })

test('comparison uses latest available earlier session, handles strings and gaps, and excludes future sessions', () => {
  const prior = { reassessment: { skin_hydration_score: { post_treatment_score_or_label: 60 } } }
  const assessment = { diagnosis: diagnosis(), images: ['baseline'], treatment_sessions: { treatments: [
    { id: 10, session_number: '1', post_diagnosis: prior, post_images: ['previous'] },
    { id: 20, session_number: '2', post_diagnosis: { reassessment: {} } },
    { id: '30', session_number: '3' },
    { id: 40, session_number: 4, post_diagnosis: { reassessment: {} } },
  ] } }
  assert.equal(facialReassessmentReference(assessment, '30').scores, assessment.diagnosis)
  assert.deepEqual(facialReassessmentReference(assessment, 30).images, ['baseline'])
  assert.equal(facialReassessmentReference(assessment, '30', 'previous').scores, prior)
  assert.deepEqual(facialReassessmentReference(assessment, 30, 'previous').images, ['previous'])
  assert.equal(facialReassessmentReference(assessment, 10).source, 'baseline')
  assert.equal(facialReassessmentReference(assessment).scores, assessment.diagnosis)
})

test('grade-sized comparison output cannot replace saved baseline or fresh continuous scores', () => {
  const baseline = formatFacialClientScores(diagnosis())
  const result = finalizeFacialReassessment(draft(), baseline, diagnosis(63.27, 60.6, 13.45), baseline)
  const rows = result.reassessment
  assert.equal(rows.skin_hydration_score.before_treatment_score_or_label, 54)
  assert.equal(rows.skin_hydration_score.post_treatment_score_or_label, 63)
  assert.equal(rows.skin_luminosity_glow_index.post_treatment_score_or_label, 61)
  assert.equal(rows.visual_acne_grading.before_treatment_score_or_label, 86)
  assert.equal(rows.visual_acne_grading.post_treatment_score_or_label, 88)
  assert.ok(Object.values(rows).every(row => row.result === 'improved'))
  assert.equal(prepareFacialEngineInput(result).reassessment.visual_acne_grading.post_treatment_score_or_label, 13.45)
  assert.deepEqual(formatFacialClientScores(result), result)
})

test('later reassessments always use baseline even when the previous session scored higher', () => {
  const previous = finalizeFacialReassessment(draft(), diagnosis(), diagnosis(65, 60, 13), diagnosis())
  const result = finalizeFacialReassessment(draft(), previous, diagnosis(62, 58, 16), diagnosis())
  assert.equal(result.reassessment.skin_hydration_score.before_treatment_score_or_label, 54)
  assert.equal(result.reassessment.skin_hydration_score.post_treatment_score_or_label, 62)
  assert.equal(result.reassessment.skin_hydration_score.result, 'improved')
  assert.equal(prepareFacialEngineInput(result).reassessment.skin_hydration_score.post_treatment_score_or_label, 62)
  assert.equal(prepareFacialEngineInput(result).reassessment.skin_hydration_score.base_post_score_or_label_internal, 62)
  const next = finalizeFacialReassessment(draft(), result, diagnosis(67, 62, 12), diagnosis())
  assert.equal(next.reassessment.skin_hydration_score.before_treatment_score_or_label, 54)
})

test('page rebases saved session-to-session scores and classifications without changing the saved report', () => {
  const saved = formatFacialClientScores({ reassessment: {
    skin_hydration_score: { before_treatment_score_or_label: 65, post_treatment_score_or_label: 62,
      score_polarity: 'higher_is_better', result: 'stable', raw_comparison_result_internal: 'declined', before_image: 1 },
  } })
  const original = structuredClone(saved)
  const baseline = diagnosis()
  baseline.diagnosis_report.skin_hydration.affected_area_image = 4
  const row = facialBaselineComparison(saved, baseline).reassessment.skin_hydration_score
  assert.equal(row.before_treatment_score_or_label, 54)
  assert.equal(row.post_treatment_score_or_label, 62)
  assert.equal(row.result, 'improved')
  assert.equal(row.before_image, 4)
  assert.deepEqual(saved, original)
})

test('page uses baseline photos with latest saved reassessment, while respecting explicitly opened sessions', () => {
  const first = { id: '10', session_number: '1', post_images: ['first'], post_diagnosis: draft() }
  const latest = { id: '30', session_number: '3', post_images: ['latest'], post_diagnosis: draft() }
  const assessment = { images: ['baseline'], post_images: ['old'], post_diagnosis: draft(), treatment_sessions: {
    treatments: [latest, first, { id: 40, session_number: 4, post_diagnosis: null }],
  } }
  const view = facialReassessmentView(assessment)
  assert.equal(view.session, latest)
  assert.equal(view.report, latest.post_diagnosis)
  assert.deepEqual(view.beforeImages, ['baseline'])
  assert.deepEqual(view.afterImages, ['latest'])
  assert.deepEqual(facialReassessmentView(assessment, '10').afterImages, ['first'])
  assert.equal(facialReassessmentView(assessment, 999).report, undefined)
})

test('missing fresh scores cannot be saved as a completed reassessment', () => {
  assert.throws(() => finalizeFacialReassessment(draft(), diagnosis(), { diagnosis_report: {} }, diagnosis()), /incomplete/)
  assert.throws(() => finalizeFacialReassessment({ reassessment: {} }, diagnosis(), diagnosis(), diagnosis()), /omitted/)
})

test('recognizes the historical whole-report 1–5 collapse without rejecting a legitimate low score', () => {
  const keys = ['skin_hydration', 'skin_luminosity_glow_index', 'visual_acne_grading', 'lip_pigmentation', 'jawline_sagging']
  const report = { reassessment: Object.fromEntries(keys.map(key => [key, { before_treatment_score_or_label: 3, post_treatment_score_or_label: 4 }])) }
  assert.equal(facialReassessmentNeedsRescoring(formatFacialClientScores(report), diagnosis()), true)
  report.reassessment.skin_hydration.before_treatment_score_or_label = 54
  assert.equal(facialReassessmentNeedsRescoring(report, diagnosis()), false)
})
