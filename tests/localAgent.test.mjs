import test from 'node:test'
import assert from 'node:assert/strict'
import { scanOnThisMac, showOnThisMac } from '../src/utils/localAgent.js'
import { deliverResult, startScannerRun } from '../src/utils/scannerResult.js'

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))
const bundle = (kind, files = {}) => ({
  fields: { kind, id: '9', data: '{}', expires: '1', sig: 'abc' },
  files,
})

/** An API that answers each url with the given results, and remembers what was asked. */
function fakeApi(answers) {
  const calls = []
  const answer = async (method, url, body) => {
    calls.push([method, url.replace('/device/', ''), body])
    const results = answers[url.replace('/device/', '').split('/')[0]]
    return { data: { results: typeof results === 'function' ? results(body) : results } }
  }
  return {
    calls,
    get: (url, config) => answer('get', url, config?.params),
    post: (url, body) => answer('post', url, body),
  }
}

test('a result goes to the program on this Mac, and its PDF right after it', async () => {
  const api = fakeApi({
    result: { sent: true, scanner: 'Old A5', local: bundle('result') },
    'result-pdf': { sent: true, scanner: 'Old A5', local: bundle('pdf', { pdf: btoa('%PDF-1') }) },
  })
  const posted = []
  const fetchPage = async (url, init) => {
    posted.push([url, Object.fromEntries(init.body.entries())])
    return json({ status: 'success', screen: posted.length === 1 ? 'opened' : 'saved' })
  }
  const results = await deliverResult(api, 9, { reassessment: true }, { local: true, fetchPage })
  await settle()
  assert.deepEqual(results, { sent: true, scanner: 'Old A5', screen: 'opened' })
  assert.deepEqual(api.calls, [
    ['post', 'result/9', { reassessment: true, local: true }],
    ['post', 'result-pdf/9', { reassessment: true, local: true }],
  ])
  assert.equal(posted[0][0], 'http://127.0.0.1:5000/show-on-scanner')
  assert.equal(posted[0][1].kind, 'result')
  assert.equal(posted[1][1].kind, 'pdf')
  assert.equal(await posted[1][1].pdf.text(), '%PDF-1')
})

test('without the program on this Mac the CRM sends it, as on other computers', async () => {
  const api = fakeApi({
    result: (body) =>
      body?.local ? { sent: true, local: bundle('result') } : { sent: true, screen: 'opened' },
  })
  const offline = async () => {
    throw new TypeError('Failed to fetch')
  }
  const results = await deliverResult(api, 9, {}, { local: true, fetchPage: offline })
  assert.deepEqual(results, { sent: true, screen: 'opened' })
  assert.deepEqual(api.calls.at(-1), ['post', 'result/9', undefined])

  // An older script refuses signed requests: also the CRM's way.
  const old = async () => json({ status: 'error', message: 'Unauthorized' }, 401)
  await deliverResult(api, 9, {}, { local: true, fetchPage: old })
  assert.deepEqual(api.calls.at(-1), ['post', 'result/9', undefined])
})

test('a scanner error is shown, not sent again through the CRM', async () => {
  const api = fakeApi({ result: { sent: true, local: bundle('result') } })
  const busy = async () => json({ status: 'error', message: 'Could not connect to scanner.' }, 500)
  await assert.rejects(
    deliverResult(api, 9, {}, { local: true, fetchPage: busy }),
    /Could not connect/,
  )
  assert.equal(api.calls.length, 1)
})

test('the analysis steps go to this Mac until its program does not answer', async () => {
  const api = fakeApi({
    analysis: (body) => (body.local ? { sent: true, local: bundle('run') } : { sent: true }),
  })
  let up = true
  const fetchPage = async () => {
    if (!up) throw new TypeError('Failed to fetch')
    return json({ status: 'success', screen: 'opened' })
  }
  const run = startScannerRun(api, 9, () => {}, { local: true, fetchPage })
  await settle()
  up = false
  run.step(2)
  await settle()
  run.step(3)
  await settle()
  assert.deepEqual(
    api.calls.map(([, url, body]) => [url, body.step, Boolean(body.local)]),
    [
      ['analysis/9', 1, true],
      ['analysis/9', 2, true],
      ['analysis/9', 2, false],
      ['analysis/9', 3, false],
    ],
  )
})

test('a capture on this Mac comes back to the CRM with the program’s receipt', async () => {
  const api = fakeApi({
    connect: {
      local: {
        path: '/auto-capture-process',
        params: { device_ip: '1.2.3.4:5555', folder: 'A B - after', sig: 's' },
      },
    },
    'scan-done': { scan_token: 'tok', images: ['white.jpg'] },
  })
  let asked
  const answer = {
    status: 'success',
    scan_id: 'd/A B - after',
    scanner_folder: 'scan-1',
    images: ['white.jpg'],
    receipt: 'r',
  }
  const fetchPage = async (url) => ((asked = url), json(answer))
  const data = await scanOnThisMac(
    api,
    'connect',
    4,
    { assessment_id: 9, stage: 'after' },
    fetchPage,
  )
  assert.equal(
    asked,
    'http://127.0.0.1:5000/auto-capture-process?device_ip=1.2.3.4%3A5555&folder=A+B+-+after&sig=s',
  )
  assert.deepEqual(api.calls, [
    ['get', 'connect/4', { assessment_id: 9, stage: 'after', local: 1 }],
    ['post', 'scan-done/4', { ...answer, assessment_id: 9, stage: 'after' }],
  ])
  assert.deepEqual(data.results, { scan_token: 'tok', images: ['white.jpg'] })

  const offline = async () => {
    throw new TypeError('Failed to fetch')
  }
  assert.equal(await scanOnThisMac(api, 'connect', 4, {}, offline), null)

  // A capture that takes too long is not started again through the CRM.
  const slow = async () => {
    throw new DOMException('timeout', 'TimeoutError')
  }
  await assert.rejects(scanOnThisMac(api, 'connect', 4, {}, slow), { name: 'TimeoutError' })
})

test('photos of a result are sent as files', async () => {
  let form
  await showOnThisMac(bundle('result', { 'before-white': btoa('jpeg') }), async (url, init) => {
    form = init.body
    return json({ status: 'success', screen: 'opened' })
  })
  assert.equal(form.get('before-white').name, 'before-white.jpg')
  assert.equal(await form.get('before-white').text(), 'jpeg')
})
