import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deviceErrorMessage,
  fetchScanFiles,
  forEachPhoto,
  scanTargetChanged,
} from '../src/utils/deviceScan.js'

const NAMES = ['surface_polarized.jpg', 'subsurface_polarized.jpg', 'white.jpg', 'woods_uv.jpg', 'red.jpg']
const files = () => NAMES.map((name) => new File(['x'], name))

test('fetches every photo under its light name', async () => {
  const urls = []
  const api = { get: async (url, options) => (urls.push([url, options.responseType]), { data: new Blob(['jpeg']) }) }
  const arrived = []
  const result = await fetchScanFiles(
    api,
    { scan_token: 'tok', images: NAMES },
    { onPhoto: (file) => arrived.push(file.name) },
  )
  assert.deepEqual(arrived, NAMES)
  assert.deepEqual(result.map((file) => file.name), NAMES)
  assert.deepEqual(urls[3], ['/device/scan-image/tok/woods_uv', 'blob'])
})

test('one failed photo does not stop the others, and only it is returned for a retry', async () => {
  const done = []
  const progress = []
  const save = (broken) => async (file) => {
    if (file.name === broken) throw new Error('upload')
    done.push(file.name)
  }
  const failed = await forEachPhoto(files(), save('white.jpg'), (number, total) => progress.push(`${number}/${total}`))
  assert.deepEqual(failed.map((file) => file.name), ['white.jpg'])
  assert.deepEqual(progress, ['1/5', '2/5', '3/5', '4/5', '5/5'])
  assert.deepEqual(await forEachPhoto(failed, save(null)), [])
  assert.deepEqual([...done].sort(), [...NAMES].sort())
})

test('stops at once when the screen moved to another client', async () => {
  let count = 0
  const action = async () => {
    if (++count === 3) throw scanTargetChanged()
  }
  await assert.rejects(forEachPhoto(files(), action), { name: 'ScanTargetChanged' })
  assert.equal(count, 3)
})

test('shows the message of the scanner', async () => {
  const agent = JSON.stringify({ code: 'NO_NEW_SCAN', message: 'The scan did not finish in time.' })
  assert.equal(await deviceErrorMessage({ response: { data: { message: 'error.', results: [agent] } } }), 'The scan did not finish in time.')
  assert.equal(await deviceErrorMessage({ response: { data: new Blob([JSON.stringify({ message: 'Not available', results: [] })]) } }), 'Not available')
  assert.match(await deviceErrorMessage({ response: { status: 504, data: '<html>' } }), /Manually Pull Images/)
  assert.equal(await deviceErrorMessage(new Error('Network Error')), 'Network Error')
})
