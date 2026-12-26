// What the "AI is analysing" screen shows while the AI works: every few seconds a new
// light and a new part of the face, then skin tips. Nothing is shown twice, so the
// client never feels the screen is going round in circles. The AI itself reads all
// photos together: this only shows that it is working.

/**
 * Parts of the face, as the point on the photo (in %) that comes in the ring.
 * Measured on scans of both scanners: the headrest keeps every face at about
 * the same place.
 */
export const AREAS = {
  forehead: { name: 'Forehead', x: 52, y: 33 },
  eyes: { name: 'Under the eyes', x: 34, y: 59 },
  nose: { name: 'Nose', x: 53, y: 66 },
  leftCheek: { name: 'Left cheek', x: 30, y: 67 },
  rightCheek: { name: 'Right cheek', x: 76, y: 67 },
  lips: { name: 'Lips', x: 52, y: 83 },
  chin: { name: 'Chin', x: 52, y: 91 },
}

/** What each light shows best: [what is checked, part of the face]. */
const CHECKS = {
  surface_polarized: [
    ['Checking the pores', 'nose'],
    ['Looking at the texture', 'forehead'],
    ['Looking at fine lines', 'eyes'],
    ['Checking the oil shine', 'chin'],
    ['Checking how smooth the skin is', 'rightCheek'],
  ],
  subsurface_polarized: [
    ['Looking at pigment', 'leftCheek'],
    ['Checking redness under the skin', 'nose'],
    ['Checking the evenness of tone', 'forehead'],
    ['Looking at dark circles', 'eyes'],
    ['Looking for spots', 'rightCheek'],
  ],
  white: [
    ['Checking the skin tone', 'rightCheek'],
    ['Looking at the glow', 'forehead'],
    ['Looking under the eyes', 'eyes'],
    ['Checking the lip colour', 'lips'],
    ['Checking the overall balance', 'leftCheek'],
  ],
  woods_uv: [
    ['Checking hidden pigment', 'forehead'],
    ['Looking for sun damage', 'leftCheek'],
    ['Checking oil in the pores', 'nose'],
    ['Looking for dry patches', 'rightCheek'],
    ['Checking hydration', 'chin'],
  ],
  red: [
    ['Checking redness', 'leftCheek'],
    ['Looking at small blood vessels', 'nose'],
    ['Checking sensitivity', 'rightCheek'],
    ['Checking how calm the skin is', 'forehead'],
    ['Checking the skin barrier', 'chin'],
  ],
}
const OTHER = Object.keys(AREAS).map((area) => ['Looking at the skin', area])

/** The light of a photo from its label: "Woods/UV" -> woods_uv. */
export function lightOf(label = '') {
  const text = String(label).toLowerCase()
  if (text.includes('subsurface')) return 'subsurface_polarized'
  if (text.includes('surface')) return 'surface_polarized'
  if (text.includes('uv') || text.includes('wood')) return 'woods_uv'
  if (text.includes('white')) return 'white'
  if (text.includes('red')) return 'red'
  return ''
}

/**
 * Every look once: [{ photo, light, what, area }]. The lights take turns, so two
 * looks in a row never show the same photo.
 */
export function buildLooks(photos = []) {
  const lists = photos.map((photo) => CHECKS[lightOf(photo.label)] || OTHER)
  const rounds = Math.max(0, ...lists.map((list) => list.length))
  const looks = []
  const seen = new Set()
  for (let round = 0; round < rounds; round++) {
    photos.forEach((photo, index) => {
      const list = lists[index]
      const [what, area] = list[(index + round) % list.length]
      const key = `${photo.url}|${what}|${area}`
      if (seen.has(key)) return
      seen.add(key)
      looks.push({ photo, light: photo.label, what, area: AREAS[area] })
    })
  }
  return looks
}

/** After the looks, while the AI still works. Each once. */
export const TIPS = [
  'Sunscreen every day protects the results of your treatment.',
  'Drinking enough water helps the skin look fresh and plump.',
  'A gentle cleanser twice a day is better than scrubbing hard.',
  'Good sleep helps the skin repair itself overnight.',
  'Your skin renews itself about every four weeks.',
  'Touching the face less often helps keep breakouts away.',
  'Reapply sunscreen every two to three hours when you are outside.',
  'Moisturiser works best on skin that is still a little damp.',
  'Changing your pillow cover often keeps the skin cleaner.',
  'New products are best tried on a small area first.',
  'Stress can show on the skin: short breaks help.',
  'Results of a treatment grow over the next sessions.',
]

// The AI takes about 2:10: the 25 looks last about as long (25 x 5.4 s = 2:15).
export const LOOK_SECONDS = 5.4
export const TIP_SECONDS = 7

/**
 * What to show after this many seconds: { look, index } while there are looks,
 * then { tip }, then { done: true } (everything has been shown once).
 */
export function momentAt(seconds, looks, tips = TIPS) {
  const index = Math.floor(seconds / LOOK_SECONDS)
  if (index < looks.length) return { look: looks[index], index }
  const tip = Math.floor((seconds - looks.length * LOOK_SECONDS) / TIP_SECONDS)
  if (tip < tips.length) return { tip: tips[tip], index: looks.length }
  return { done: true, index: looks.length }
}
