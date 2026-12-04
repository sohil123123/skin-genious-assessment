// Shows the AI analysis of a facial scan, and its result, on the clinic's scanner.
// All of this is extra: whatever goes wrong here, the assessment itself goes on.

/** What staff are told when a result was sent. `data` is the CRM's answer. */
export function scannerMessage({ scanner, screen }) {
  if (screen === 'opened') {
    return { type: 'positive', message: 'The result is on the scanner.', caption: scanner }
  }
  if (screen === 'busy') {
    return {
      type: 'warning',
      message: 'The scanner is busy with a scan.',
      caption: `The result is saved on ${scanner}. It can be opened after the scan.`,
    }
  }
  return {
    type: 'info',
    message: 'The result is saved on the scanner.',
    caption: `Open it in AI Aesthetics Capture on ${scanner}.`,
  }
}

/** The CRM's own message. Without `error` it is a technical one, not meant for staff. */
export const scannerError = (error) => {
  const data = error?.response?.data
  return (data?.error && data.message) || 'The scanner could not be reached. Please try again.'
}

/**
 * One AI run. Nothing here is awaited by the assessment. The requests go one after
 * the other, because a late "step 1" must not arrive after the result.
 */
export function startScannerRun(api, assessmentId, notify = () => {}) {
  let queue = Promise.resolve()
  let current = 0
  let wanted = true // false when this assessment has no scan of a scanner with our app
  let finished = false

  const add = (request) => {
    queue = queue
      .then(() => (wanted ? request() : null))
      .catch((error) => console.warn('[scanner]', error))
    return queue
  }
  const analysis = async (data) => {
    const response = await api.post(`/device/analysis/${assessmentId}`, data)
    if (response.data.results?.sent === false) wanted = false
  }

  const run = {
    /** 1 preparing the photos, 2 reading them, 3 preparing the report */
    step(number) {
      current = number
      // Skipped when the AI is already further by the time it can be sent.
      return add(() => (current === number && !finished ? analysis({ step: number }) : null))
    },
    fail() {
      if (finished) return queue
      finished = true
      return add(() => analysis({ step: current, failed: true }))
    },
    /** `saved` is the promise of storing the diagnosis: the CRM makes the result from it. */
    result(saved) {
      finished = true
      return add(async () => {
        if (!(await saved)) return
        try {
          const { data } = await api.post(`/device/result/${assessmentId}`)
          if (data.results?.sent) notify(scannerMessage(data.results))
        } catch (error) {
          notify({
            type: 'warning',
            message: 'The result could not be shown on the scanner.',
            caption: `${scannerError(error)} You can use Show on scanner.`,
          })
        }
      })
    },
  }
  run.step(1)
  return run
}
