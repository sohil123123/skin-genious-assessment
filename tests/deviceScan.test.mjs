import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deviceErrorMessage,
  fetchScanFiles,
  forEachPhoto,
  separateScans,
  scanTargetChanged,
  switchScan, newerScanTime } from '../src/utils/deviceScan.js'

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

const NAMES2 = ['white.jpg', 'woods_uv.jpg', 'red.jpg']
const viaCrm = (calls) => ({ get: async (url) => (calls.push(url), { data: new Blob(['crm']) }) })
const reply = (status, type, body) => ({ ok: status === 200, status, headers: { get: () => type }, blob: async () => new Blob([body]) })
const links = { white: 'https://mac/white', woods_uv: 'https://mac/woods_uv', red: 'https://mac/red' }

test('gets the photos straight from the Mac when it has links', async () => {
  const crm = []
  const asked = []
  const files = await fetchScanFiles(viaCrm(crm), { scan_token: 'tok', images: NAMES2, photo_urls: links }, {
    fetchPhoto: async (url) => (asked.push(url), reply(200, 'image/jpeg', 'mac')),
  })
  assert.deepEqual(asked, ['https://mac/white', 'https://mac/woods_uv', 'https://mac/red'])
  assert.deepEqual(crm, [])
  assert.equal(await files[1].text(), 'mac')
  assert.equal(files[1].scanToken, 'tok')
})

test('tries a stalled photo again, and asks the CRM only when it keeps failing', async () => {
  const crm = []
  const asked = []
  const stall = () => Object.assign(new Error('timeout'), { name: 'TimeoutError' })
  const files = await fetchScanFiles(viaCrm(crm), { scan_token: 'tok', images: NAMES2, photo_urls: links }, {
    fetchPhoto: async (url) => {
      asked.push(url)
      // white: stalls once; woods_uv: never comes; red: comes at once.
      if (url.endsWith('white') && asked.filter((u) => u === url).length === 1) throw stall()
      if (url.endsWith('woods_uv')) throw stall()
      return reply(200, 'image/jpeg', 'mac')
    },
  })
  assert.deepEqual(asked.map((url) => url.split('/').pop()), ['white', 'white', 'woods_uv', 'woods_uv', 'woods_uv', 'red'])
  assert.deepEqual(crm, ['/device/scan-image/tok/woods_uv'])
  assert.deepEqual(await Promise.all(files.map((file) => file.text())), ['mac', 'crm', 'mac'])
})

test('asks the CRM for the rest after an answer that is not a photo', async () => {
  const crm = []
  let calls = 0
  const files = await fetchScanFiles(viaCrm(crm), { scan_token: 'tok', images: NAMES2, photo_urls: links }, {
    fetchPhoto: async () => (++calls === 2 ? reply(401, 'application/json', '{}') : reply(200, 'image/jpeg', 'mac')),
  })
  assert.equal(calls, 2)
  assert.deepEqual(crm, ['/device/scan-image/tok/woods_uv', '/device/scan-image/tok/red'])
  assert.deepEqual(await Promise.all(files.map((file) => file.text())), ['mac', 'crm', 'crm'])
})

test('a Mac that cannot be reached, or an older CRM, still gives all photos', async () => {
  const crm = []
  let tries = 0
  await fetchScanFiles(viaCrm(crm), { scan_token: 'tok', images: NAMES2, photo_urls: links }, {
    fetchPhoto: async () => {
      tries++
      throw new TypeError('Failed to fetch')
    },
  })
  assert.equal(crm.length, 3)
  assert.equal(tries, 9)
  const older = []
  await fetchScanFiles(viaCrm(older), { scan_token: 'tok', images: NAMES2 }, { fetchPhoto: () => assert.fail('no links') })
  assert.equal(older.length, 3)
})

test('on the scanner Mac, photos come from the scanner program on it first', async () => {
  const crm = []
  const asked = []
  const files = await fetchScanFiles(viaCrm(crm), { scan_token: 'tok', images: NAMES2, photo_urls: {
    white: 'https://mac.example/scan-image?scan_id=d%2Fa&name=white.jpg&sig=1',
    woods_uv: 'https://mac.example/scan-image?scan_id=d%2Fa&name=woods_uv.jpg&sig=2',
    red: 'https://mac.example/scan-image?scan_id=d%2Fa&name=red.jpg&sig=3',
  } }, {
    local: true,
    fetchPhoto: async (url) => (asked.push(url), reply(200, 'image/jpeg', 'local')),
  })
  assert.deepEqual(asked, [
    'http://127.0.0.1:5000/scan-image?scan_id=d%2Fa&name=white.jpg&sig=1',
    'http://127.0.0.1:5000/scan-image?scan_id=d%2Fa&name=woods_uv.jpg&sig=2',
    'http://127.0.0.1:5000/scan-image?scan_id=d%2Fa&name=red.jpg&sig=3',
  ])
  assert.deepEqual(crm, [])
  assert.equal(await files[2].text(), 'local')
})

test('when the scanner program on this computer does not answer, the internet is used, and it is not asked again', async () => {
  const crm = []
  const asked = []
  await fetchScanFiles(viaCrm(crm), { scan_token: 'tok', images: NAMES2, photo_urls: links }, {
    local: true,
    fetchPhoto: async (url) => {
      asked.push(url)
      if (url.startsWith('http://127.0.0.1')) throw new TypeError('Failed to fetch')
      return reply(200, 'image/jpeg', 'mac')
    },
  })
  assert.deepEqual(asked, ['http://127.0.0.1:5000/white', 'https://mac/white', 'https://mac/woods_uv', 'https://mac/red'])
  assert.deepEqual(crm, [])
})

test('other computers never ask for this computer’s own programs', async () => {
  const asked = []
  await fetchScanFiles(viaCrm([]), { scan_token: 'tok', images: NAMES2, photo_urls: links }, {
    fetchPhoto: async (url) => (asked.push(url), reply(200, 'image/jpeg', 'mac')),
  })
  assert.ok(asked.every((url) => !url.includes('127.0.0.1')))
})

test('Process is warned only about a newer scan the CRM knows of', async () => {
  const asked = []
  const api = (results) => ({
    get: async (url, config) => (asked.push([url, config.params]), { data: { results } }),
  })
  const newer = api({ newer: true, scanned_at: 1796981280 })
  assert.equal(await newerScanTime(newer, 9, { stage: 'after', sessionId: 4 }), 1796981280)
  assert.deepEqual(asked[0], ['/device/photos-check/9', { stage: 'after', session_id: 4 }])
  assert.equal(await newerScanTime(api({ newer: false }), 9, { stage: 'before' }), null)
  assert.deepEqual(asked[1][1], { stage: 'before' })
  // An older CRM, or no network: Process goes on.
  const broken = {
    get: async () => {
      throw new Error('404')
    },
  }
  assert.equal(await newerScanTime(broken, 9, { stage: 'before' }), null)
})
