import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createSaveTasks,
  deviceErrorMessage,
  fetchScanFiles,
  saveScanTasks,
  scanTargetChanged,
} from '../src/utils/deviceScan.js'

const NAMES = ['surface_polarized.jpg', 'subsurface_polarized.jpg', 'white.jpg', 'woods_uv.jpg', 'red.jpg']
const files = () => NAMES.map((name) => new File(['x'], name))

function server(stored = []) {
  let id = 100
  const s = { stored: [...stored], failUpload: null, failRemove: null }
  s.actions = {
    getStored: () => s.stored,
    upload: async (file) => {
      if (s.failUpload === file.name) throw new Error('upload')
      s.stored = [...s.stored, { id: ++id, name: file.name.slice(0, -4), url: `https://crm/storage/${id}/${file.name}` }]
    },
    remove: async (image) => {
      if (s.failRemove === image.id) throw new Error('remove')
      s.stored = s.stored.filter((item) => item.id !== image.id)
    },
  }
  return s
}
const names = (s) => s.stored.map((image) => image.name).sort()
const expected = NAMES.map((name) => name.slice(0, -4)).sort()
const old = NAMES.map((name, i) => ({ id: i + 1, name: name.slice(0, -4), url: `https://crm/storage/${i + 1}/${name}?v=1` }))

test('fetches every photo under its light name', async () => {
  const urls = []
  const api = { get: async (url, options) => (urls.push([url, options.responseType]), { data: new Blob(['jpeg']) }) }
  const result = await fetchScanFiles(api, { scan_token: 'tok', images: NAMES })
  assert.deepEqual(result.map((file) => file.name), NAMES)
  assert.deepEqual(urls[3], ['/device/scan-image/tok/woods_uv.jpg', 'blob'])
})

test('saves a first scan', async () => {
  const s = server()
  assert.deepEqual(await saveScanTasks(createSaveTasks(files()), s.actions), [])
  assert.deepEqual(names(s), expected)
})

test('a new scan replaces the old one, one photo per light', async () => {
  const s = server(old)
  assert.deepEqual(await saveScanTasks(createSaveTasks(files()), s.actions), [])
  assert.deepEqual(names(s), expected)
  assert.ok(s.stored.every((image) => image.id > 100))
})

test('a failed upload keeps the old photo and can be retried', async () => {
  const s = server(old)
  s.failUpload = 'white.jpg'
  const failed = await saveScanTasks(createSaveTasks(files()), s.actions)
  assert.deepEqual(failed.map((task) => task.file.name), ['white.jpg'])
  assert.deepEqual(names(s), expected)
  s.failUpload = null
  assert.deepEqual(await saveScanTasks(failed, s.actions), [])
  assert.deepEqual(names(s), expected)
  assert.ok(s.stored.every((image) => image.id > 100))
})

test('a failed removal is retried without uploading again', async () => {
  const s = server(old)
  s.failRemove = 3
  const failed = await saveScanTasks(createSaveTasks(files()), s.actions)
  assert.equal(s.stored.length, 6)
  s.failRemove = null
  assert.deepEqual(await saveScanTasks(failed, s.actions), [])
  assert.deepEqual(names(s), expected)
})

test('stops at once when the screen moved to another client', async () => {
  const s = server()
  let count = 0
  const upload = async (file) => {
    if (++count === 3) throw scanTargetChanged()
    return s.actions.upload(file)
  }
  await assert.rejects(saveScanTasks(createSaveTasks(files()), { ...s.actions, upload }), { name: 'ScanTargetChanged' })
  assert.equal(s.stored.length, 2)
})

test('shows the message of the scanner', async () => {
  const agent = JSON.stringify({ code: 'NO_NEW_SCAN', message: 'The scan did not finish in time.' })
  assert.equal(await deviceErrorMessage({ response: { data: { message: 'error.', results: [agent] } } }), 'The scan did not finish in time.')
  assert.equal(await deviceErrorMessage({ response: { data: new Blob([JSON.stringify({ message: 'Not available', results: [] })]) } }), 'Not available')
  assert.match(await deviceErrorMessage({ response: { status: 504, data: '<html>' } }), /Manually Pull Images/)
  assert.equal(await deviceErrorMessage(new Error('Network Error')), 'Network Error')
})
