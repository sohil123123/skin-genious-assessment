import test from 'node:test'
import assert from 'node:assert/strict'
import { isScannerMac, scannerProgramAnswers, setScannerMac } from '../src/utils/scannerMac.js'

const storage = () => {
  const values = new Map()
  return {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  }
}
const browser = (userAgent) =>
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent }, configurable: true })

test('the switch is remembered on a Mac only', () => {
  const kept = storage()
  browser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/158')
  assert.equal(isScannerMac(kept), false)
  setScannerMac(true, kept)
  assert.equal(isScannerMac(kept), true)
  browser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158')
  assert.equal(isScannerMac(kept), false)
  browser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/158')
  setScannerMac(false, kept)
  assert.equal(isScannerMac(kept), false)
})

test('checks the scanner program on this computer', async () => {
  const asked = []
  assert.equal(
    await scannerProgramAnswers(async (url, options) => (asked.push([url, options.mode]), {})),
    true,
  )
  assert.deepEqual(asked, [['http://127.0.0.1:5000/health', 'no-cors']])
  assert.equal(
    await scannerProgramAnswers(async () => {
      throw new TypeError('Failed to fetch')
    }),
    false,
  )
})
