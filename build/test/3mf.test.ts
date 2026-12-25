import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { BUDGET } from '../src/gltf-budget.ts'
import { modelFormat } from '../src/model-format.ts'
import { checkModel, type ModelCheck } from '../src/model-refusal.ts'
import { composite, model, object, threeMf, triangleMesh } from './fixtures/3mf.ts'
import { pngHeader } from './fixtures/images.ts'
import { triangle, usda, usdz } from './fixtures/usd.ts'

const buffer = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const check = (bytes: Uint8Array): ModelCheck => checkModel('3mf', buffer(bytes))
const kind = (result: ModelCheck): string | null => {
  const found = result.refusal
  return found ? (found.kind === 'budget' ? `budget:${found.excess.kind}` : found.kind) : null
}
const reason = (result: ModelCheck): string => (result.refusal?.kind === 'corruptFile' ? result.refusal.reason : '')
const plain = (unit?: string): Uint8Array => threeMf(model(object('1', triangleMesh()), ['1'], { unit }))

/** A texture2d and a texture2dgroup that draws with it, and a triangle that uses the group. */
const textured = (path: string): string =>
  model(
    `<m:texture2d id="2" path="${path}" contenttype="image/png"/>` +
      '<m:texture2dgroup id="3" texid="2"><m:tex2coord u="0" v="0"/><m:tex2coord u="1" v="0"/><m:tex2coord u="0" v="1"/></m:texture2dgroup>' +
      object('1', triangleMesh(' pid="3" p1="0" p2="1" p3="2"')),
    ['1']
  )

describe('3MF check', () => {
  it('passes a package and reads its unit, millimetres when it names none', () => {
    assert.equal(check(plain()).mesh?.metersPerUnit, 0.001)
    assert.equal(check(plain('inch')).mesh?.metersPerUnit, 0.0254)
    assert.match(reason(check(plain('furlong'))), /unit furlong/)
  })

  it('tells a 3MF from a USDZ package when Orca names no type', () => {
    assert.equal(modelFormat(undefined, buffer(plain())), '3mf')
    assert.equal(modelFormat(undefined, buffer(usdz([['model.usda', usda(triangle())]]))), 'usd')
  })

  it('refuses a DTD, whose entities would multiply the DOM the loader builds', () => {
    const laughs = '<!DOCTYPE model [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]>'
    const xml = model(object('1', triangleMesh()), ['1']).replace('<model', `${laughs}<model`)
    assert.match(reason(check(threeMf(xml))), /DTD/)
  })

  it('refuses objects that contain each other, which the loader would build without end', () => {
    assert.match(reason(check(threeMf(model(composite('1', ['2']) + composite('2', ['1']), ['1'])))), /loop through object/)
    assert.match(reason(check(threeMf(model(composite('1', ['1']), ['1'])))), /loop through object 1/)
  })

  it('refuses names the loader would look up and not find', () => {
    assert.match(reason(check(threeMf(model(object('1', triangleMesh()), ['9'])))), /build names object 9/)
    const commented = model(object('1', triangleMesh()), ['1']).replace('</build>', '<!-- <item objectid="9"/> --></build>')
    assert.equal(check(threeMf(commented)).refusal, null)
    assert.match(reason(check(threeMf(model(composite('1', ['9']), ['1'])))), /object 9 is named/)
    assert.match(reason(check(threeMf(model(object('1', ''), ['1'])))), /neither a mesh nor components/)
    assert.match(reason(check(threeMf(textured('/3D/Textures/missing.png')))), /missing\.png is not in the package/)
  })

  it('counts every clone a component makes, before the loader makes them', () => {
    // Ten levels of ten components each clone the one empty mesh ten billion times.
    let resources = object('0', '<mesh><vertices/><triangles/></mesh>')
    for (let level = 1; level <= 10; level++) resources += composite(String(level), Array.from({ length: 10 }, () => String(level - 1)))
    assert.equal(kind(check(threeMf(model(resources, ['10'])))), 'budget:nodes')
  })

  it('counts what fflate would inflate, from the sizes the directory declares, before anything inflates', () => {
    // Stored noise relabelled as deflated: a check that inflated it would fail on the data, not the size.
    const noise = new Uint8Array(600_000).map((_, index) => (index * 2654435761) >>> 24)
    const zipped = zipSync({ '_rels/.rels': strToU8('<Relationships/>'), '3D/noise.bin': noise }, { level: 0 })
    const view = new DataView(zipped.buffer)
    let at = view.getUint32(zipped.length - 22 + 16, true)
    at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    view.setUint16(at + 10, 8, true)
    view.setUint32(at + 24, noise.length * 1000, true)
    assert.equal(kind(check(zipped)), 'budget:geometryBytes')
    view.setUint32(at + 24, noise.length * 1033, true)
    assert.match(reason(check(zipped)), /declares more data than it holds/)
  })

  it('measures each texture before the browser decodes it', () => {
    assert.equal(check(threeMf(textured('/3D/Textures/a.png'), { textures: { 'a.png': pngHeader(4, 4) } })).refusal, null)
    const huge = check(threeMf(textured('/3D/Textures/a.png'), { textures: { 'a.png': pngHeader(BUDGET.imageSide + 1, 4) } }))
    assert.equal(kind(huge), 'budget:imageSide')
  })
})
