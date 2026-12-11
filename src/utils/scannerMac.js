// "This computer is the clinic's scanner Mac": set once on that Mac, in its browser.
// Other computers never ask for this computer's own programs, so Chrome never asks
// their staff for permission.
import { LOCAL_AGENT } from './deviceScan.js'

const KEY = 'aia-scanner-mac'

/** Only offered on a Mac: the scanner program runs on the clinic's Mac. */
export const isMac = () => /Macintosh|Mac OS X/.test(globalThis.navigator?.userAgent || '')

export const isScannerMac = (storage = globalThis.localStorage) =>
  isMac() && storage?.getItem(KEY) === '1'

export function setScannerMac(on, storage = globalThis.localStorage) {
  if (on) storage.setItem(KEY, '1')
  else storage.removeItem(KEY)
}

/**
 * Whether the scanner program answers on this computer. The first time, Chrome asks
 * staff to allow this site to reach apps on this device, so there is no short time limit.
 */
export async function scannerProgramAnswers(fetchPage = (...args) => fetch(...args)) {
  try {
    // no-cors: only whether it answers matters; /health sends no header for other sites.
    await fetchPage(`${LOCAL_AGENT}/health`, {
      mode: 'no-cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(60000),
    })
    return true
  } catch (error) {
    console.warn('[scanner] the scanner program on this computer does not answer:', error)
    return false
  }
}
