import { defineStore } from 'pinia'
import { Loading, Notify, LocalStorage } from 'quasar'
import { api } from 'src/boot/axios'
import { serialize } from 'object-to-formdata'
import { requireSavedTreatmentSessions } from 'src/utils/facial/treatmentPersistence.js'
import { useCommonStore } from './commonStore'

// let user_id = LocalStorage.getItem('user_id') ? LocalStorage.getItem('user_id') : null

export const useAssessmentStore = defineStore('assessment', {
  state: () => ({
    loading: false,
    assessmentData: {
      id: null,
      user_id: null,
      name: null,
      age: null,
      gender: null,
      daily_sun_exposure_hours: null,
      social_event: 'no',
      upcoming_travel: 'no',
      skin_temp_for_head: null,
      left_cheek_temp: null,
      right_cheek_temp: null,
      recent_peel_or_laser: 'no',
      retinol_used_last_night: 'no',
      medical_history: [],
      allergies: [],
      is_pregnant: 0,
      breastfeeding: 'no',
      feature_packet: null,
      post_feature_packet: null,
      diagnosis: null,
      assessment_type: null,
      parameters_with_abnormal_scores: null,
      selected_plan_type: null,
      treatment_plans: null,
      therapist_notes: null,
      status: 'in_progress',
      face_scan_machine: null,
    },
    initialAssessmentData: {
      id: null,
      user_id: null,
      name: null,
      age: null,
      gender: null,
      daily_sun_exposure_hours: null,
      social_event: 'no',
      upcoming_travel: 'no',
      skin_temp_for_head: null,
      left_cheek_temp: null,
      right_cheek_temp: null,
      recent_peel_or_laser: 'no',
      retinol_used_last_night: 'no',
      medical_history: [],
      allergies: [],
      is_pregnant: 0,
      breastfeeding: 'no',
      feature_packet: null,
      post_feature_packet: null,
      diagnosis: null,
      assessment_type: null,
      parameters_with_abnormal_scores: null,
      selected_plan_type: null,
      treatment_plans: null,
      therapist_notes: null,
      status: 'in_progress',
      face_scan_machine: null,
    },
    treatment_session_id: null,
    showDialog: false,
  }),

  actions: {
    async getPatientData(uid) {
      Loading.show({
        message: 'Getting patient data...',
      })
      await api
        .get(`/users/${uid}`)
        .then((response) => {
          LocalStorage.set('user', JSON.stringify(response.data.results))
          this.setPatientData(response.data.results)
          Loading.hide()
        })
        .catch((e) => {
          Loading.hide()
          console.log(e)
          Notify.create({
            type: 'negative',
            message: e.response.data.message,
          })
        })
    },
    async updatePatientData(data) {
      data._method = 'PUT'
      const config = {
        indices: true,
        nullAsUndefined: true,
        transformRequest: [
          (data) =>
            serialize(data, {
              indices: true,
              noFilesWithArrayNotation: true,
              emptyArraysAsNull: false,
              allowEmptyArrays: true,
            }),
        ],
      }
      const formData = serialize(data, config)
      await api
        .post(`/users/${data.id}`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        })
        .then((response) => {
          console.log(response.data.results)
        })
        .catch((e) => {
          console.log(e)
          Notify.create({
            type: 'negative',
            message: e.response.data.message,
          })
        })
    },
    async getSingleAssessment(assessment_id, { throwOnError = false } = {}) {
      Loading.show({
        message: 'Getting assessment data...',
      })
      await api
        .get(`assessments/${assessment_id}`)
        .then(async (response) => {
          await this.setData(response.data.results)
          Loading.hide()
        })
        .catch((e) => {
          Loading.hide()
          console.log(e)
          Notify.create({
            type: 'negative',
            message: e.response?.data?.message || 'Failed to load assessment.',
          })
          if (throwOnError) throw e
        })
    },
    async createNewAssessment() {
      Loading.show({
        message: 'Creating new assessment...',
      })
      await api
        .post(`/assessments`, this.assessmentData)
        .then((response) => {
          this.setData(response.data.results)
          Loading.hide()
        })
        .catch((e) => {
          Loading.hide()
          console.log(e)
          Notify.create({
            type: 'negative',
            message: e.response.data.message,
          })
        })
    },
    async updateAssessment(payload, { throwOnError = false } = {}) {
      if (!this.assessmentData.id) {
        if (payload.treatment_plans || throwOnError) throw new Error('Assessment ID is missing; the plan cannot be saved.')
        return
      }
      payload.user_id = this.assessmentData.user_id
      payload._method = 'PUT'
      const config = {
        indices: true,
        nullAsUndefined: true,
        transformRequest: [
          (data) =>
            serialize(data, {
              indices: true,
              noFilesWithArrayNotation: true,
              emptyArraysAsNull: false,
              allowEmptyArrays: true,
            }),
        ],
      }

      Object.keys(payload).forEach((key) => {
        if (Array.isArray(payload[key]) && payload[key].length === 0) {
          payload[key] = null
        }
      })

      // JSON preserves nulls, numbers, booleans and the entire nested plan,
      // without PHP's multipart max_input_vars limit. Other updates retain uploads.
      const savingTreatment = Boolean(payload.treatment_plans)
      const formData = savingTreatment ? payload : serialize(payload, config)

      return await api
        .post(`assessments/${this.assessmentData.id}`, formData, {
          headers: {
            'Content-Type': savingTreatment ? 'application/json' : 'multipart/form-data',
          },
        })
        .then(async (response) => {
          if (savingTreatment) requireSavedTreatmentSessions(response.data.results, payload.treatment_plans)
          this.assessmentData.images = response.data.results.images
          this.assessmentData.post_images = response.data.results.post_images
          this.assessmentData.conversation_id = response.data.results.conversation_id
          if (
            response.data.results.treatment_sessions &&
            response.data.results.treatment_sessions.treatments?.length > 0
          ) {
            this.treatment_session_id = response.data.results.treatment_sessions.treatments[0].id
            this.assessmentData.treatment_sessions = response.data.results.treatment_sessions
          }
          return response.data.results
        })
        .catch((e) => {
          console.log(e)
          if (throwOnError || savingTreatment) throw e
          // Notify.create({
          //   type: 'negative',
          //   message: e.response.data.message,
          // })
        })
    },

    setPatientData(data) {
      this.assessmentData.user_id = data.id
      this.assessmentData.name = data.first_name + ' ' + data.last_name
      this.assessmentData.gender = data.gender
      this.assessmentData.age = useCommonStore().getAgeFromDate(data.date_of_birth)
      this.assessmentData.face_scan_machine = data.face_scan_machine || '6_light_modes'
    },
    setData(data) {
      Object.assign(this.assessmentData, data)
    },
    async storeFaceImages(file, assessment_type, session_id = null) {
      const formData = new FormData()
      const raw = file.__file || file
      if (raw instanceof File) {
        formData.append('image', raw)
      }
      formData.append('assessment_type', assessment_type)
      // Photos of a scanner: the CRM remembers the scan, to show the result there.
      if ((assessment_type === 'pre' || assessment_type === 'post') && raw.scanToken) {
        formData.append('scan_token', raw.scanToken)
      }

      const url = session_id 
        ? `treatment-sessions/${session_id}/images` 
        : `assessments/${this.assessmentData.id}/images`

      const response = await api
        .post(url, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((res) => {
          if (session_id) {
            if (this.assessmentData.treatment_sessions?.treatments) {
              const treatment = this.assessmentData.treatment_sessions.treatments.find(
                (t) => t.id === session_id
              )
              if (treatment) {
                treatment.post_images = res.data.results.post_images
              }
            }
            return res.data
          } else {
            if (assessment_type == 'post') {
              this.assessmentData.post_images = res.data.results.post_images
            } else {
              this.assessmentData.images = res.data.results.images
            }
            return res.data
          }
        })
        .catch((e) => {
          console.error('UPLOAD ERROR:', e.response?.data || e)
          Notify.create({
            type: 'negative',
            message: e.response?.data?.message || 'Upload failed',
          })
          return null
        })
      const file_id = response.results.file_id
      return file_id
    },
    async updateTreatmentSessionId(appointmentId) {
      try {
        await api.post(`/appointments/update-treatment-session-id/${appointmentId}`, {
          assessment_id: this.assessmentData.id,
          treatment_session_id: this.treatment_session_id,
        })
        return true
      } catch (e) {
        console.log(e)
        return false
      }
    },
    initiateDialog() {
      this.showDialog = true
    },
    async bookNextAppointment(data, nextSessionId) {
      let payload = {
        type: 'treatment',
        clinic_id: this.assessmentData.clinic_id,
        user_id: this.assessmentData.user_id,
        therapist_id: this.assessmentData.therapist_id ?? 2,
        assessment_id: this.assessmentData.id,
        treatment_session_id: nextSessionId,
        appointment_datetime: data.datetime,
        notes: data.notes,
      }
      this.loading = true
      await api
        .post(`/appointments`, payload)
        .then((response) => {
          this.showDialog = false
          Notify.create({
            type: 'positive',
            message: response.data.message,
          })
        })
        .catch((e) => {
          console.log(e)
          Notify.create({
            type: 'negative',
            message: e.response.data.message,
          })
        })
        .finally(() => {
          this.loading = false
        })
    },
    async updateStatus(appointment_id) {
      await api
        .post(`/appointments/status/${appointment_id}`, {
          status: 'completed',
        })
        .then((response) => {
          this.showDialog = false
          console.log(response.data.message)
        })
        .catch((e) => {
          console.log(e)
          Notify.create({
            type: 'negative',
            message: e.response.data.message,
          })
        })
    },
    async completeTreatmentSession(sessionId, { assessmentId, userId, appointmentId } = {}) {
      const positiveId = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0
      const assessment = this.assessmentData
      const session = assessment.treatment_sessions?.treatments?.find(
        (row) => Number(row.id) === Number(sessionId),
      )
      if (!positiveId(sessionId) || !positiveId(assessmentId) || !positiveId(userId) ||
          Number(assessment.id) !== Number(assessmentId) || Number(assessment.user_id) !== Number(userId) || !session) {
        throw new Error('The session does not match this patient and assessment. Reopen it from CRM.')
      }
      if (appointmentId != null && appointmentId !== '' && !positiveId(appointmentId)) {
        throw new Error('Invalid appointment. Reopen the session from CRM.')
      }
      const response = await api.post(`/treatment-sessions/status/${sessionId}`, {
        status: 'completed',
        assessment_id: Number(assessmentId),
        user_id: Number(userId),
        ...(appointmentId && { appointment_id: Number(appointmentId) }),
      })
      const saved = response.data?.results
      if (response.data?.success !== true || response.data?.completion_synced !== true ||
          Number(saved?.id) !== Number(sessionId) || saved?.status !== 'completed' ||
          Number(saved?.assessment_id) !== Number(assessmentId) || Number(saved?.user_id) !== Number(userId)) {
        throw new Error('CRM did not confirm session and appointment completion. Please retry.')
      }
      session.status = saved.status
      return saved
    },
    async updateTreatmentSessionStatus(treatment_session_id, status, { throwOnError = false } = {}) {
      try {
        await api.post(`/treatment-sessions/status/${treatment_session_id}`, {
          status: status,
        })
        return true
      } catch (e) {
        console.log(e)
        if (throwOnError) throw e
        return false
      }
    },
    async confirmStandaloneDoctor(sessionId, doctorName) {
      const response = await api.post(`/treatment-sessions/${sessionId}/doctor-confirmation`, {
        doctor_name: doctorName.trim(), confirmed: true,
      })
      return response.data.results
    },
    async saveTreatmentSessionPostAssessment(session_id, payload, { throwOnError = false } = {}) {
      try {
        const response = await api.post(`/treatment-sessions/${session_id}/post-assessment`, payload)
        const saved = response.data.results
        if (!saved?.id || Number(saved.id) !== Number(session_id)) throw new Error('The API did not confirm saving this reassessment.')
        const current = this.assessmentData.treatment_sessions?.treatments?.find(row => Number(row.id) === Number(session_id))
        if (current) Object.assign(current, saved)
        return saved
      } catch (e) {
        console.error('SAVE POST ASSESSMENT ERROR:', e.response?.data || e)
        Notify.create({
          type: 'negative',
          message: e.response?.data?.message || 'Failed to save post assessment',
        })
        if (throwOnError) throw e
        return null
      }
    },
    async claimTreatmentCourseContinuation(sessionId) {
      const response = await api.post(`/treatment-sessions/${sessionId}/course-continuation/claim`)
      const result = response.data.results
      const assessment = result?.assessment?.data || result?.assessment
      if (assessment && Number(assessment.id) === Number(this.assessmentData.id)) this.setData(assessment)
      return result
    },
    async completeTreatmentCourseContinuation(sessionId, token, generatedPlan, featurePacket) {
      const response = await api.post(`/treatment-sessions/${sessionId}/course-continuation/complete`, {
        token, generated_plan: generatedPlan, post_feature_packet: featurePacket,
      })
      const result = response.data.results
      const assessment = result?.assessment?.data || result?.assessment
      if (result?.status !== 'ready' || !assessment) throw new Error('The API did not confirm the new course sessions.')
      requireSavedTreatmentSessions(assessment, generatedPlan)
      if (Number(assessment.id) === Number(this.assessmentData.id)) this.setData(assessment)
      return result
    },
    async releaseTreatmentCourseContinuation(sessionId, token, message) {
      const response = await api.post(`/treatment-sessions/${sessionId}/course-continuation/release`, {
        token, message: String(message).slice(0, 800),
      })
      const result = response.data.results
      const assessment = result?.assessment?.data || result?.assessment
      if (assessment && Number(assessment.id) === Number(this.assessmentData.id)) this.setData(assessment)
      return result
    },
  },
})
