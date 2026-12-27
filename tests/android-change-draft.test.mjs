import test from 'node:test'
import assert from 'node:assert/strict'
import { captureAndroidSelection, addAndroidPin, androidDraftReady, formatAndroidDraft } from '../lib/client/src/android-change-draft.js'

function sample() {
  return { target: { package: 'com.example.app', projectRoot: '/work/app' }, companion: { connected: true, connectionInstance: 'instance-a', connectionRevision: 1, url: 'http://127.0.0.1:8765', selection: { id: 'node', screen: 'Home', route: 'home', actions: ['tap'] }, component: { content: { package: 'com.example.app', component: { tag: 'HOME', role: 'Button', label: 'private-value', attributes: [{ name: 'token', value: 'secret-value' }] } } } }, claim: { state: 'candidate', reason: 'Only a tag', candidates: [{ file: 'Home.kt', line: 10, sourceSha256: 'a'.repeat(64), snippet: 'private-source' }] }, mismatch: '' }
}
const target = { package: 'com.example.app', projectRoot: '/work/app' }
test('draft captures bounded identity, omits values and preserves honest claims', () => {
  const pin = captureAndroidSelection(sample(), target, 0)
  assert.equal(pin.claim.state, 'candidate')
  assert.equal(pin.claim.candidates[0].file, 'Home.kt')
  const text = formatAndroidDraft({ slug: 'demo', intent: 'Make it larger', pins: [pin] })
  assert.match(text, /Do not edit files/)
  assert.match(text, /untrusted app data/)
  assert.match(text, /Make it larger/)
  assert.doesNotMatch(text, /private-value|secret-value|private-source/)
})
test('a matched app can be reviewed without a source checkout', () => {
  const view = sample()
  view.target.projectRoot = ''
  view.claim = { state: 'unavailable', reason: 'Configure the Android project root first.', candidates: [] }
  const pin = captureAndroidSelection(view, { ...target, projectRoot: '' }, 0)
  assert.ok(pin)
  assert.equal(pin.claim.state, 'unavailable')
  assert.equal(pin.projectRoot, '')
})
test('a scanned target cannot pin the same package from a different phone', () => {
  const view = sample()
  view.target.serial = 'phone-b'
  view.companion.connectedTarget = { serial: 'phone-a', package: target.package }
  assert.equal(captureAndroidSelection(view, { ...target, serial: 'phone-b' }), null)
  view.companion.connectedTarget.serial = 'phone-b'
  assert.ok(captureAndroidSelection(view, { ...target, serial: 'phone-b' }))
  view.target.serial = 'phone-c'
  assert.equal(captureAndroidSelection(view, { ...target, serial: 'phone-b' }), null)
})
test('pins deduplicate, bound capacity, and reject changed or disconnected targets', () => {
  const view = sample(), pin = captureAndroidSelection(view, target, 0)
  let pins = addAndroidPin([], pin)
  assert.equal(addAndroidPin(pins, pin).length, 1)
  for (let i = 0; i < 20; i++) pins = addAndroidPin(pins, { ...pin, key: String(i) })
  assert.equal(pins.length, 8)
  assert.equal(androidDraftReady(pins, view, target), true)
  view.companion.connectionRevision++
  assert.equal(androidDraftReady(pins, view, target), false)
  view.companion.connectionRevision--
  view.companion.connectionInstance = 'instance-b'
  assert.equal(androidDraftReady(pins, view, target), false)
  view.companion.connectionInstance = 'instance-a'
  view.target.projectRoot = '/other/root'
  assert.equal(androidDraftReady(pins, view, target), false)
  view.companion.connected = false
  assert.equal(captureAndroidSelection(view, target), null)
  assert.equal(captureAndroidSelection(sample(), { ...target, package: 'other.app' }), null)
  assert.equal(captureAndroidSelection({ ...sample(), mismatch: 'wrong target' }, target), null)
})

test('portable edit requires current selection, excludes credentials, evidence and Studio commands', async () => {
  const { portableEdit } = await import('../lib/client/src/android-change-draft.js')
  const view = sample()
  view.claim.reason = 'search matched private-text'
  const text = portableEdit(captureAndroidSelection(view, target), 'Make the button bigger')
  assert.match(text, /button bigger/)
  assert.match(text, /Home.kt/)
  assert.match(text, /qalens_tree/)
  assert.doesNotMatch(text, /private-|secret-|design_studio|127.0.0.1|instance-a/)
  view.companion.selection.snapshotWarning = 'stale'
  assert.equal(portableEdit(captureAndroidSelection(view, target), 'edit'), '')
})

test('picker hits the smallest element, prefers a tag for ties and separates baselines', async () => {
  const { qaHit, qaComparable } = await import('../lib/client/src/qalens-picker.js')
  const child = { bounds: { left: 10, top: 10, right: 50, bottom: 60 }, actions: [] }
  const frame = { scopeId: 'first', screen: 'home', route: 'home', width: 100, height: 200, nodes: [
    { bounds: { left: 0, top: 0, right: 100, bottom: 200 }, tag: 'parent', actions: [] },
    child, { ...child, tag: 'submit' },
  ] }
  assert.equal(qaHit(frame, 10, 10).tag, 'submit')
  assert.equal(qaHit(frame, 50, 20).tag, 'parent')
  assert.equal(qaHit(frame, -2, 0), null)
  assert.equal(qaComparable(frame, { ...frame }), true)
  for (const key of ['scopeId', 'width', 'height', 'route', 'screen']) assert.equal(qaComparable(frame, { ...frame, [key]: null }), false)
})

test('manually entered packages also bind pins to the connected device', () => {
  const view = sample()
  view.companion.connectedTarget = { package: target.package, serial: 'one' }
  const pins = [captureAndroidSelection(view, target)]
  assert.equal(androidDraftReady(pins, view, target), true)
  view.companion.connectedTarget.serial = 'two'
  assert.equal(androidDraftReady(pins, view, target), false)
  view.companion.connectedTarget.package = 'other.app'
  assert.equal(captureAndroidSelection(view, target), null)
})
