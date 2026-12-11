import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchScanFiles } from '../src/utils/deviceScan.js'
import { scannerError, showOnScanner, startScannerRun } from '../src/utils/scannerResult.js'

/** An API whose requests are answered by hand, in the order they arrive. */
function fakeApi() {
  const calls = []
  return {
    calls,
    sent: () => calls.map(({ url, data }) => [url.replace('/device/', ''), data]),
    post: (url, data) =>
      new Promise((resolve, reject) => calls.push({ url, data, resolve, reject })),
  }
}
const ok = (results) => ({ data: { results } })
const sent = ok({ sent: true, scanner: 'Old A5', screen: 'opened' })
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

test('sends the steps and the result one after the other', async () => {
  const api = fakeApi()
  const messages = []
  const run = startScannerRun(api, 9, (message) => messages.push(message.message))
  await settle()
  run.step(2)
  run.step(3) // the AI was faster than the scanner: step 2 is not needed any more
  await settle()
  assert.deepEqual(api.sent(), [['analysis/9', { step: 1 }]])
  api.calls[0].resolve(sent)
  await settle()
  assert.deepEqual(api.sent()[1], ['analysis/9', { step: 3 }])
  api.calls[1].resolve(sent)

  let saved
  const done = run.result(new Promise((resolve) => (saved = resolve)))
  await settle()
  assert.equal(api.calls.length, 2, 'the result waits until the diagnosis is stored')
  saved({ id: 9 })
  await settle()
  assert.deepEqual(api.sent()[2], ['result/9', undefined])
  api.calls[2].resolve(sent)
  await done
  assert.deepEqual(messages, ['The result is on the scanner.'])
})

test('stops asking when the assessment is not from a scanner with our app', async () => {
  const api = fakeApi()
  const run = startScannerRun(api, 9, () => assert.fail('nothing to tell'))
  await settle()
  api.calls[0].resolve(ok({ sent: false }))
  run.step(2)
  await run.result(Promise.resolve({ id: 9 }))
  assert.equal(api.calls.length, 1)
})

test('a scanner that is off changes nothing but the message', async () => {
  const api = fakeApi()
  const messages = []
  const run = startScannerRun(api, 9, (message) => messages.push(message))
  await settle()
  api.calls[0].reject(new Error('504'))
  const done = run.result(Promise.resolve({ id: 9 }))
  await settle()
  api.calls[1].reject({
    response: { data: { error: true, message: 'Could not connect to scanner.' } },
  })
  await done
  assert.equal(messages.length, 1)
  assert.match(messages[0].caption, /Could not connect to scanner\. You can use Show on scanner/)
})

test('technical errors are not shown to staff', () => {
  const generic = 'The scanner could not be reached. Please try again.'
  assert.equal(scannerError(new Error('Network Error')), generic)
  assert.equal(
    scannerError({ response: { data: { message: 'Class not found', exception: 'Error' } } }),
    generic,
  )
  assert.equal(scannerError({ response: { data: { error: true, message: 'Off' } } }), 'Off')
})

test('a failed run is told once, and a diagnosis that was not stored is not sent', async () => {
  const api = fakeApi()
  const run = startScannerRun(api, 9)
  await settle()
  api.calls[0].resolve(sent)
  run.step(2)
  run.fail()
  run.fail()
  await settle()
  assert.deepEqual(api.sent().slice(1), [['analysis/9', { step: 2, failed: true }]])

  const other = fakeApi()
  const unsaved = startScannerRun(other, 9)
  await settle()
  other.calls[0].resolve(sent)
  await unsaved.result(Promise.resolve(undefined))
  assert.equal(other.calls.length, 1)
})

test('photos of a scanner remember their scan', async () => {
  const api = { get: async () => ({ data: new Blob(['jpeg']) }) }
  const [file] = await fetchScanFiles(api, { scan_token: 'tok', images: ['white.jpg'] })
  assert.equal(file.scanToken, 'tok')
})

test('a reassessment names itself and its session in every request', async () => {
  const api = fakeApi()
  const run = startScannerRun(api, 9, () => {}, { reassessment: true, sessionId: 4 })
  await settle()
  api.calls[0].resolve(sent)
  run.step(2)
  await settle()
  api.calls[1].resolve(sent)
  const done = run.result(Promise.resolve(true))
  await settle()
  api.calls[2].resolve(sent)
  await done
  const kind = { reassessment: true, session_id: 4 }
  assert.deepEqual(api.sent(), [
    ['analysis/9', { step: 1, ...kind }],
    ['analysis/9', { step: 2, ...kind }],
    ['result/9', kind],
  ])

  // Of the assessment itself: no session.
  const own = fakeApi()
  startScannerRun(own, 9, () => {}, { reassessment: true })
  await settle()
  assert.deepEqual(own.sent(), [['analysis/9', { step: 1, reassessment: true }]])
})

test('Show on scanner sends a reassessment with its session', async () => {
  const posts = []
  const api = { post: async (url, data) => (posts.push([url, data]), sent) }
  const messages = []
  await showOnScanner(api, 9, (message) => messages.push(message.message), {
    reassessment: true,
    session_id: 4,
  })
  assert.deepEqual(posts, [['/device/result/9', { reassessment: true, session_id: 4, show: true }]])
  assert.deepEqual(messages, ['The result is on the scanner.'])
})
