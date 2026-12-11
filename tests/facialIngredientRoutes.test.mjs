import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateClinicTreatmentPlan } from '../src/utils/facial/treatmentClinicRules.js'
import { buildTreatmentCatalogue, CATALOGUE_OMISSION_STATUSES } from '../src/utils/facial/treatmentCatalogueReview.js'

const constraints = (mode) => JSON.parse(readFileSync(new URL(`../src/utils/facial/${mode}_light_modes/treatment/constraints.json`, import.meta.url), 'utf8'))
const stock = constraints(6)
const catalogue = buildTreatmentCatalogue(stock)
const context = { lip_pigmentation: { trigger: false, assessable: true } }

function coursePlan() {
  const step = (type, duration, equipment = [], ingredients = null) => ({
    step_number: 0, duration, clinic_step_type: type, ingredients_equipments: equipment,
    catalogue_option_ids: catalogue.filter((item) => equipment.includes(item.name)).map((item) => item.id),
    how_to_do: 'Synthetic software fixture using the recorded clinic protocol.', script: '',
    infusion_ingredients: ingredients, lip_passes: null, lip_serum: null,
    massage_purpose: type === 'lymphatic_drainage' ? 'clinical' : null,
  })
  const ocular = ['Hyaluronic Acid', 'Niacinamide', 'TRX A (Tranexamic Acid)', 'PDRN', 'Exosomes', 'Vitamin C']
  const spray = ['Vitamin C', 'TRX A (Tranexamic Acid)', 'Hyaluronic Acid', 'Niacinamide']
  return { treatment_plan: {
    total_time: 'Six sessions',
    modality_omission_explanation: Object.fromEntries(['q_switch_laser', 'carbon_facial', 'chemical_peel', 'rf_hifu_microneedling', 'under_eye_infusion', 'facial_infusion', 'cooling', 'hydra_spray', 'mask', 'lymphatic_drainage', 'other_relevant_options'].map((key) => [key, ''])),
    treatments: ocular.map((ingredient, index) => {
      const sprayIngredient = spray[index % spray.length]
      const steps = [step('cleansing', 2), step('other', 10, ['Q-Switch Laser']),
        step('cooling', 5, ['Ice Probe']), step('other', 15, ['LED Light Therapy Machine', 'Red']),
        step('under_eye_infusion', 2, ['Ocular Ultrasound Infusion Probe', ingredient], [ingredient]),
        step('hydra_spray', 3, ['Oxygen Injection (Hydra spray)', sprayIngredient], [sprayIngredient]),
        step('lymphatic_drainage', 10), step('peel_off_mask', 15, ['Calming']), step('finishing', 3)]
      steps.forEach((item, i) => { item.step_number = i + 1 })
      return { session_number: index + 1, title: 'Software fixture', week: index + 1,
        catalogue_review: Object.fromEntries(CATALOGUE_OMISSION_STATUSES.map((key) => [key, []])),
        treatment_time: 65, step_duration_total: 65,
        timing_validation: { calculated_from_steps: 65, matches_treatment_time: true },
        preparations_checklist_for_therapist: [], concerns_addressed: [],
        lip_pigmentation_rule: { status: 'not_triggered', reason: 'Fixture score above threshold.', constraint_reference: '' }, steps }
    }),
  } }
}

test('six-light mode includes the same approved supportive protocols as five-light mode', () => {
  const approved = constraints(5).clinical_constraints.supportive_treatment_protocols
  assert.ok(approved)
  assert.deepEqual(stock.clinical_constraints.supportive_treatment_protocols, approved)
})

test('multiple-session plans accept every clinic-approved ocular and spray ingredient', () => {
  const plan = coursePlan()
  for (const type of ['multiple', 'full']) {
    assert.equal(validateClinicTreatmentPlan(plan, context, type, stock).error, undefined)
  }
})

test('unapproved ingredients still block ocular and spray routes', () => {
  for (const [index, type, ingredient] of [[4, 'under_eye_infusion', 'Glutathione'], [5, 'hydra_spray', 'PDRN']]) {
    const plan = coursePlan()
    plan.treatment_plan.treatments[1].steps[index].infusion_ingredients = [ingredient]
    const result = validateClinicTreatmentPlan(plan, context, 'multiple', stock)
    assert.deepEqual(result.error.details, [`Session 2, step ${index + 1}: ingredient is not approved for ${type}.`])
  }
})
