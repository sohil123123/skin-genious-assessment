// Photos of a scanner capture: fetch them from the clinic's Mac (through the CRM)
// and store them in the assessment.

/** The light of a photo, from its file name: woods_uv.jpg -> woods_uv */
export const fileStem = (name) =>
  String(name || '')
    .split(/[?#]/)[0]
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
    .toLowerCase()

/** The photos as files, named as on the Mac (white.jpg, woods_uv.jpg, ...). */
export async function fetchScanFiles(
  api,
  { scan_token, images },
  { onProgress = () => {}, onPhoto = () => {} } = {},
) {
  const files = []
  for (const name of images) {
    onProgress(files.length + 1, images.length)
    // Without ".jpg": the web server would look for a file instead of asking the CRM.
    const { data } = await api.get(`/device/scan-image/${scan_token}/${fileStem(name)}`, {
      responseType: 'blob',
    })
    const file = new File([data], name, { type: 'image/jpeg' })
    files.push(file)
    onPhoto(file)
  }
  return files
}

/**
 * Runs the action for each item (a photo to store or to remove), and returns
 * the ones that failed, to try again. One failure does not stop the others.
 */
export async function forEachPhoto(items, action, onProgress = () => {}) {
  const failed = []
  for (const [index, item] of items.entries()) {
    onProgress(index + 1, items.length)
    try {
      await action(item)
    } catch (error) {
      if (error?.name === 'ScanTargetChanged') throw error
      console.error(`${item.name}:`, error)
      failed.push(item)
    }
  }
  return failed
}

/** Thrown when the screen has moved on to another client or session. */
export function scanTargetChanged() {
  const error = new Error('The assessment was closed before all photos were saved.')
  error.name = 'ScanTargetChanged'
  return error
}

/** The scanner's own message, which the CRM passes on as JSON text. */
export async function deviceErrorMessage(error) {
  let data = error?.response?.data
  try {
    if (data instanceof Blob) data = JSON.parse(await data.text())
    const detail = data?.results?.[0]
    if (typeof detail === 'string') {
      try {
        return JSON.parse(detail).message || detail
      } catch {
        return detail.startsWith('<') ? 'The scanner did not answer in time.' : detail
      }
    }
  } catch {
    data = null
  }
  if (error?.response?.status === 504) {
    return 'The scanner is taking long. When it has finished, use Manually Pull Images.'
  }
  return data?.message || error?.message || 'Could not contact the scanner.'
}
