import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AREAS,
  buildLooks,
  lightOf,
  LOOK_SECONDS,
  momentAt,
  TIPS,
  TIP_SECONDS,
} from '../src/utils/aiLooks.js'

const photos = ['Surface Polarized', 'Subsurface Polarized', 'White', 'Woods/UV', 'Red'].map(
  (label, index) => ({ label, url: `blob:${index}` }),
)

test('every look is new: no photo twice in a row, no light and area twice', () => {
  const looks = buildLooks(photos)
  assert.equal(looks.length, 25)
  assert.equal(
    new Set(looks.map((look) => `${look.light}|${look.what}|${look.area.name}`)).size,
    25,
  )
  for (let i = 1; i < looks.length; i++) {
    assert.notEqual(looks[i].photo.url, looks[i - 1].photo.url)
  }
})

test('the zoom goes to the part of the face that is named, from top to bottom', () => {
  const { forehead, eyes, nose, leftCheek, rightCheek, lips, chin } = AREAS
  const heights = [forehead, eyes, nose, lips, chin].map((area) => area.y)
  assert.deepEqual(
    heights,
    [...heights].sort((a, b) => a - b),
  )
  // Measured on real scans: eyelashes at 55-58 % of the photo, lips at 80-88 %.
  assert.ok(forehead.y < 45 && eyes.y > 57 && nose.y > 60 && chin.y > 88)
  assert.ok(leftCheek.x < nose.x && nose.x < rightCheek.x)
  const lipLooks = buildLooks(photos).filter((look) => look.what === 'Checking the lip colour')
  assert.deepEqual(
    lipLooks.map((look) => look.area.name),
    ['Lips'],
  )
})

test('after the looks come the tips, each once, then the screen stays still', () => {
  const looks = buildLooks(photos)
  const shown = []
  const end = looks.length * LOOK_SECONDS + TIPS.length * TIP_SECONDS + 60
  for (let second = 0; second < end; second++) {
    const moment = momentAt(second, looks)
    const what = moment.look ? `look ${moment.index}` : moment.tip ? `tip ${moment.tip}` : 'done'
    if (shown.at(-1) !== what) shown.push(what)
  }
  const moments = shown.filter((what) => what !== 'done')
  assert.equal(new Set(moments).size, moments.length, 'nothing is shown twice')
  assert.equal(moments.length, 25 + TIPS.length)
  assert.equal(shown.at(-1), 'done')
})

test('lights are known by their labels, and other photos still get looks', () => {
  assert.equal(lightOf('Woods/UV'), 'woods_uv')
  assert.equal(lightOf('Subsurface Polarized'), 'subsurface_polarized')
  assert.equal(lightOf('Surface Polarized'), 'surface_polarized')
  assert.equal(lightOf('Something else'), '')
  const looks = buildLooks([
    { label: 'Something else', url: 'a' },
    { label: 'White', url: 'b' },
  ])
  assert.equal(
    new Set(looks.map((look) => `${look.photo.url}|${look.what}|${look.area.name}`)).size,
    looks.length,
  )
  assert.deepEqual(buildLooks([]), [])
})
