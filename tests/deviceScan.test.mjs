import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deviceErrorMessage,
  fetchScanFiles,
  forEachPhoto,
  separateScans,
  scanTargetChanged,
  switchScan,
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

const LIGHTS = ['red', 'subsurface_polarized', 'surface_polarized', 'white', 'woods_uv']
const scan = (first, names = NAMES) =>
  names.map((name, i) => ({ id: first + i, name: name.slice(0, -4), url: `https://crm/storage/${first + i}/${name}` }))

test('switching shows one scan at a time, and back again', () => {
  const all = [1, 2, 10, 11, 20, 21]
  const start = { hidden: [1, 2, 10, 11], previous: [10, 11] }
  const older = switchScan(start, all)
  assert.deepEqual([...older.hidden].sort((a, b) => a - b), [1, 2, 20, 21])
  assert.deepEqual(older.previous, [20, 21])
  const back = switchScan(older, all)
  assert.deepEqual([...back.hidden].sort((a, b) => a - b), start.hidden)
  assert.deepEqual(back.previous, start.previous)
})

test('separates complete scans that are shown together, newest shown', () => {
  assert.deepEqual(separateScans([...scan(20), ...scan(10)], LIGHTS), { hidden: [10, 11, 12, 13, 14], previous: [10, 11, 12, 13, 14] })
  const three = separateScans([...scan(1), ...scan(10), ...scan(20)], LIGHTS)
  assert.equal(three.hidden.length, 10)
  assert.deepEqual(three.previous, [10, 11, 12, 13, 14])
})

test('never builds a scan out of two incomplete ones', () => {
  assert.equal(separateScans(scan(1), LIGHTS), null)
  assert.equal(separateScans([...scan(1), ...scan(10, NAMES.slice(1))], LIGHTS), null)
  // ten photos, but the first five are not one scan
  assert.equal(separateScans([...scan(1, NAMES.slice(0, 4)), ...scan(10), ...scan(20, NAMES.slice(0, 1))], LIGHTS), null)
  assert.equal(separateScans([...scan(1, ['blue.jpg', 'positive.jpg', 'negative.jpg', 'uv.jpg', 'woods.jpg']), ...scan(10)], LIGHTS), null)
})

test('shows the message of the scanner', async () => {
  const agent = JSON.stringify({ code: 'NO_NEW_SCAN', message: 'The scan did not finish in time.' })
  assert.equal(await deviceErrorMessage({ response: { data: { message: 'error.', results: [agent] } } }), 'The scan did not finish in time.')
  assert.equal(await deviceErrorMessage({ response: { data: new Blob([JSON.stringify({ message: 'Not available', results: [] })]) } }), 'Not available')
  assert.match(await deviceErrorMessage({ response: { status: 504, data: '<html>' } }), /Manually Pull Images/)
  assert.equal(await deviceErrorMessage(new Error('Network Error')), 'Network Error')
})
