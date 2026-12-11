// On the clinic's scanner Mac ("This computer is the clinic's scanner Mac") the browser
// talks to the scanner program there itself, at 127.0.0.1, with requests the CRM has
// signed. The CRM's own way to that Mac goes through a tunnel that can be slow.
// Whenever the program here cannot be reached, the CRM's way is used, as on every
// other computer.
import { LOCAL_AGENT } from './deviceScan.js'

/** A capture takes about a minute, with the voice and five lights. */
export const LOCAL_CAPTURE_MS = 240000
export const LOCAL_SHOW_MS = 90000

/** The program here does not answer, or is too old for signed requests: use the CRM. */
const unavailable = (message, cause) => {
  const error = new Error(message)
  error.name = 'LocalAgentUnavailable'
  error.cause = cause
  return error
}
export const isUnavailable = (error) => error?.name === 'LocalAgentUnavailable'

async function call(url, init, fetchPage) {
  let response
  try {
    response = await fetchPage(url, init)
  } catch (error) {
    // After a timeout the program may still be working: asking the CRM would scan twice.
    if (error?.name === 'TimeoutError') throw error
    throw unavailable('The scanner program on this computer does not answer.', error)
  }
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  // 401: a script older than the signed requests. 404: older still.
  if (response.status === 401 || response.status === 404) {
    throw unavailable(`The scanner program on this computer answered ${response.status}.`)
  }
  if (!response.ok || data?.status === 'error') {
    throw new Error(
      data?.message || `The scanner program on this computer answered ${response.status}.`,
    )
  }
  return data
}

function bytes(base64) {
  const text = atob(base64)
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i)
  return out
}

/** A signed result, analysis step or PDF from the CRM, brought to the scanner. */
export function showOnThisMac({ fields, files }, fetchPage = (...args) => fetch(...args)) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  for (const [name, content] of Object.entries(files || {})) {
    form.append(name, new Blob([bytes(content)]), name === 'pdf' ? 'pdf' : `${name}.jpg`)
  }
  return call(
    `${LOCAL_AGENT}/show-on-scanner`,
    { method: 'POST', body: form, cache: 'no-store', signal: AbortSignal.timeout(LOCAL_SHOW_MS) },
    fetchPage,
  )
}

/**
 * A capture ("connect") or a pull of the last photos, by the program here. Returns
 * what the CRM answers for a scan, or null when the program here cannot be used.
 */
export async function scanOnThisMac(
  api,
  path,
  clinicId,
  params,
  fetchPage = (...args) => fetch(...args),
) {
  const { data } = await api.get(`/device/${path}/${clinicId}`, { params: { ...params, local: 1 } })
  const local = data.results?.local
  if (!local) return data
  let answer
  try {
    answer = await call(
      `${LOCAL_AGENT}${local.path}?${new URLSearchParams(local.params)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(LOCAL_CAPTURE_MS) },
      fetchPage,
    )
  } catch (error) {
    if (isUnavailable(error)) {
      console.warn('[scanner] not through the scanner program on this computer:', error)
      return null
    }
    throw error
  }
  // The assessment and stage let the CRM warn when older photos are processed.
  const { data: scan } = await api.post(`/device/scan-done/${clinicId}`, {
    ...answer,
    assessment_id: params.assessment_id,
    stage: params.stage,
  })
  return scan
}
