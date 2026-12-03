// Photos of a scanner capture: fetch them from the clinic's Mac (through the CRM)
// and store them in the assessment, one per light mode.

const fileStem = (name) =>
  String(name || '')
    .split(/[?#]/)[0]
    .split('/')
    .pop()
    .replace(/\.[^.]+$/, '')
    .toLowerCase()

// The stored filename decides the light mode, as in the AI request.
const storedMode = (image) => fileStem(image.url) || fileStem(image.name)

/** The photos as files, named as on the Mac (white.jpg, woods_uv.jpg, ...). */
export async function fetchScanFiles(api, { scan_token, images }, onProgress = () => {}) {
  const files = []
  for (const name of images) {
    onProgress(files.length + 1, images.length)
    // Without ".jpg": the web server would look for a file instead of asking the CRM.
    const { data } = await api.get(`/device/scan-image/${scan_token}/${fileStem(name)}`, {
      responseType: 'blob',
    })
    files.push(new File([data], name, { type: 'image/jpeg' }))
  }
  return files
}

export const createSaveTasks = (files) =>
  files.map((file) => ({ file, uploaded: false, replaced: [] }))

/**
 * Stores each photo, then removes the older photo of the same light: the AI
 * accepts only one per light. Returns the tasks that failed; pass them again to
 * retry, finished parts are not repeated.
 */
export async function saveScanTasks(tasks, { getStored, upload, remove, onProgress = () => {} }) {
  const failed = []
  for (const [index, task] of tasks.entries()) {
    onProgress(index + 1, tasks.length)
    try {
      if (!task.uploaded) {
        const mode = fileStem(task.file.name)
        const replaced = getStored().filter((image) => storedMode(image) === mode)
        await upload(task.file)
        task.uploaded = true
        task.replaced = replaced
      }
      while (task.replaced.length) {
        await remove(task.replaced[0])
        task.replaced.shift()
      }
    } catch (error) {
      if (error?.name === 'ScanTargetChanged') throw error
      console.error(`Could not save ${task.file.name}:`, error)
      failed.push(task)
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
