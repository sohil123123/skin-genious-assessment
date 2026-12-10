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

/**
 * How long one try for a photo from the clinic's Mac may take, and how many tries
 * there are before the CRM is asked. The clinic's internet sometimes stalls one
 * transfer while the next one goes through at once.
 */
export const DIRECT_PHOTO_MS = 15000
export const DIRECT_PHOTO_TRIES = 3

/** One photo straight from the clinic's Mac, through a signed link from the CRM. */
async function fetchDirect(url, fetchPhoto) {
  const response = await fetchPhoto(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(DIRECT_PHOTO_MS),
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
    throw new Error(`The Mac answered ${response.status}`)
  }
  return response.blob()
}

/**
 * The photos as files, named as on the Mac (white.jpg, woods_uv.jpg, ...). They come
 * straight from the clinic's Mac when the CRM gave links for that; through the CRM
 * otherwise, or as soon as one of them does not come that way.
 */
export async function fetchScanFiles(
  api,
  { scan_token, images, photo_urls },
  { onProgress = () => {}, onPhoto = () => {}, fetchPhoto = (...args) => fetch(...args) } = {},
) {
  const files = []
  // After an answer that is not a photo (an older script, an old link), only the CRM is asked.
  let direct = Boolean(photo_urls)
  for (const name of images) {
    onProgress(files.length + 1, images.length)
    let data = null
    for (
      let tries = 0;
      direct && photo_urls[fileStem(name)] && !data && tries < DIRECT_PHOTO_TRIES;
      tries++
    ) {
      try {
        data = await fetchDirect(photo_urls[fileStem(name)], fetchPhoto)
      } catch (error) {
        console.warn(`[scanner] ${name} not straight from the Mac (try ${tries + 1}):`, error)
        if (error.name !== 'TimeoutError' && error.name !== 'TypeError') direct = false
      }
    }
    if (!data) {
      // Without ".jpg": the web server would look for a file instead of asking the CRM.
      ;({ data } = await api.get(`/device/scan-image/${scan_token}/${fileStem(name)}`, {
        responseType: 'blob',
      }))
    }
    const file = new File([data], name, { type: 'image/jpeg' })
    file.scanToken = scan_token // tells the CRM which scan the photo is from, when it is stored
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

/**
 * Shows the other scan instead of the one that is shown now. `hidden` are the ids
 * of all photos that are not shown, `previous` those of the scan to switch to.
 */
export function switchScan({ hidden, previous }, allIds) {
  const shown = allIds.filter((id) => !hidden.includes(id))
  return {
    hidden: [...hidden.filter((id) => !previous.includes(id)), ...shown],
    previous: shown,
  }
}

/**
 * For photos of several scans that are shown together: shows the newest only.
 * Null unless the photos are clearly complete scans, stored one after the other;
 * anything else is left to staff, so that photos of two scans are never combined.
 */
export function separateScans(images, lights) {
  const size = lights.length
  if (images.length <= size || images.length % size) return null

  const sorted = [...images].sort((a, b) => a.id - b.id)
  const scans = []
  for (let i = 0; i < sorted.length; i += size) scans.push(sorted.slice(i, i + size))

  const isComplete = (scan) => {
    const found = new Set(scan.map((image) => fileStem(image.url || image.name)))
    return lights.every((light) => found.has(light))
  }
  if (!scans.every(isComplete)) return null

  const ids = scans.map((scan) => scan.map((image) => image.id))
  return { hidden: ids.slice(0, -1).flat(), previous: ids.at(-2) }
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
