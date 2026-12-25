import assert from 'node:assert/strict'
import { after, afterEach, beforeEach, describe, it } from 'node:test'
import { deflateSync } from 'node:zlib'
import fc from 'fast-check'
import { model, object, threeMf, triangleMesh } from '../fixtures/3mf.ts'
import { solidPng } from '../fixtures/images.ts'
import { asciiPly, asciiStl, binaryPly, binaryStl, fbxTexturedSquare, fbxTriangle, obj, pointCloudPly } from '../fixtures/meshes.ts'
import { assertContained } from './frame-assertions.ts'
import { closeBrowser, type Content, type Frame, openFrame } from './harness.ts'

let frame: Frame
beforeEach(async () => {
  frame = await openFrame()
})
afterEach(() => frame.close())
after(closeBrowser)

const bytes = (fileType: string, data: Uint8Array | string): Content => ({
  bytes: typeof data === 'string' ? new TextEncoder().encode(data) : data,
  fileType
})

describe('STL, PLY, OBJ, FBX and 3MF', () => {
  for (const [name, content, size, notice] of [
    ['a binary STL, in millimetres and Z-up', bytes('.stl', binaryStl()), '1 × 0 × 1 mm', null],
    ['a text STL', bytes('.stl', asciiStl()), '1 × 0 × 1 mm', null],
    ['a text PLY, in meters', bytes('.ply', asciiPly()), '1 × 1 × 0 m', /no units/],
    // Orca opens these in its source view and hands them over as text, without a file type.
    ['a text STL sent as text', { text: asciiStl() }, '1 × 0 × 1 mm', null],
    ['a text PLY sent as text', { text: asciiPly() }, '1 × 1 × 0 m', /no units/],
    ['a binary PLY', bytes('.ply', binaryPly()), '1 × 1 × 0 m', /no units/],
    ['an OBJ', { text: obj(), fileType: '.obj' }, '1 × 1 × 0 m', /no units/],
    ['an FBX in its own unit, centimetres', bytes('.fbx', fbxTriangle({ compress: true })), '10 × 10 × 0 mm', null],
    ['an FBX in meters', bytes('.fbx', fbxTriangle({ unitScale: 100, version: 7500 })), '1 × 1 × 0 m', null],
    ['a 3MF, in millimetres and Z-up', bytes('.3mf', threeMf(model(object('1', triangleMesh()), ['1']))), '1 × 0 × 1 mm', null],
    ['a 3MF in inches', bytes('.3mf', threeMf(model(object('1', triangleMesh()), ['1'], { unit: 'inch' }))), '25.4 × 0 × 25.4 mm', null]
  ] as const) {
    it(`shows ${name} with its size`, async () => {
      const state = await frame.open(content)
      assert.equal(state.kind, 'model', JSON.stringify(state))
      if (state.kind !== 'model') return
      assert.deepEqual(state.figures.slice(0, 2), ['3 vertices · 1 triangle', size])
      if (notice) assert.match(state.notice ?? '', notice)
      else assert.equal(state.notice, null)
      assertContained(await frame.report())
    })
  }

  it('shows a PLY without faces as points in their colors, without the toggles for surfaces', async () => {
    const state = await frame.open(bytes('.ply', pointCloudPly(150, [220, 30, 30])))
    assert.equal(state.kind, 'model', JSON.stringify(state))
    if (state.kind !== 'model') return
    assert.equal(state.figures[0], '22,500 vertices · 22,500 points')
    const wireframe = frame.page.locator('button[aria-label="Wireframe"]')
    const backFaces = frame.page.locator('button[aria-label="Back faces in red"]')
    assert.equal(await wireframe.isDisabled(), true)
    assert.equal(await backFaces.isDisabled(), true)
    const box = await frame.page.locator('.viewport canvas').boundingBox()
    assert.ok(box)
    const [red, green, blue] = await frame.pixel(Math.round(box.x + box.width * 0.45), Math.round(box.y + box.height * 0.45))
    assert.ok(red > 150 && green < 90 && blue < 90, `expected the red points, got ${red}, ${green}, ${blue}`)
    await frame.open(bytes('.ply', binaryPly()))
    assert.equal(await wireframe.isDisabled(), false)
    assert.equal(await backFaces.isDisabled(), false)
    assertContained(await frame.report())
  })

  it('shows an FBX texture that finishes loading after the parse', async () => {
    // Why large: a big image decodes after FBXLoader returns, which is what left textures blank.
    const state = await frame.open(bytes('.fbx', fbxTexturedSquare(solidPng(2048, 2048, [0, 160, 0]))))
    assert.equal(state.kind, 'model')
    const box = await frame.page.locator('.viewport canvas').boundingBox()
    assert.ok(box)
    const [red, green, blue] = await frame.pixel(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2))
    assert.ok(green > 100 && red < 100 && blue < 100, `expected green, got ${red}, ${green}, ${blue}`)
    assertContained(await frame.report())
  })

  it('shows the colours a file stores as they are, not mixed with the default surface', async () => {
    const square = ['v 0 0 0 1 0 0', 'v 1 0 0 1 0 0', 'v 1 1 0 1 0 0', 'v 0 1 0 1 0 0', 'f 1 2 3', 'f 1 3 4'].join('\n')
    assert.equal((await frame.open({ text: square, fileType: '.obj' })).kind, 'model')
    const box = await frame.page.locator('.viewport canvas').boundingBox()
    assert.ok(box)
    const [red, green, blue] = await frame.pixel(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2))
    assert.ok(red > 200 && green < 150 && blue < 150, `expected red, got ${red}, ${green}, ${blue}`)
  })

  it('says an OBJ material file is not shown', async () => {
    const state = await frame.open({ text: `mtllib chair.mtl\nusemtl Fabric\n${obj()}`, fileType: '.obj' })
    assert.equal(state.kind, 'model')
    assert.match(state.kind === 'model' ? (state.notice ?? '') : '', /\.mtl/)
  })

  it('shows the colour a 3MF material gives instead of the default surface', async () => {
    const square =
      '<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="1" y="1" z="0"/><vertex x="0" y="1" z="0"/></vertices>' +
      '<triangles><triangle v1="0" v2="1" v3="2"/><triangle v1="0" v2="2" v3="3"/></triangles></mesh>'
    const red = '<basematerials id="2"><base name="Red" displaycolor="#FF0000"/></basematerials>'
    assert.equal((await frame.open(bytes('.3mf', threeMf(model(red + object('1', square, ' pid="2" pindex="0"'), ['1']))))).kind, 'model')
    const box = await frame.page.locator('.viewport canvas').boundingBox()
    assert.ok(box)
    const [r, g, b] = await frame.pixel(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2))
    assert.ok(r > 200 && g < 150 && b < 150, `expected red, got ${r}, ${g}, ${b}`)
    assertContained(await frame.report())
  })

  it('calls a 3MF whose XML the loader cannot read corrupt, not a failure of the viewer', async () => {
    // A base material with no displaycolor, which 3MFLoader reads without checking.
    const colourless = '<basematerials id="2"><base name="Red"/></basematerials>'
    const state = await frame.open(bytes('.3mf', threeMf(model(colourless + object('1', triangleMesh(), ' pid="2" pindex="0"'), ['1']))))
    assert.equal(state.kind, 'error')
    assert.match(state.kind === 'error' ? state.message : '', /3MF file is corrupt/)
    assertContained(await frame.report(), { allowThreeLogs: true })
  })

  it('refuses an FBX array that inflates past its declared length, with the reason', async () => {
    const bomb = new Uint8Array(deflateSync(new Uint8Array(32 * 1024 * 1024)))
    const file = fbxTriangle({ geometryChildren: [{ name: 'Normals', properties: [{ type: 'd', value: [0, 0, 1], raw: bomb }] }] })
    const state = await frame.open(bytes('.fbx', file))
    assert.equal(state.kind, 'error')
    assert.match(state.kind === 'error' ? state.message : '', /FBX.*inflates past/)
    assertContained(await frame.report())
  })

  it('calls an FBX whose objects the loader cannot follow corrupt, not a failure of the viewer', async () => {
    // A geometry with no connection, which FBXLoader looks up without checking.
    const state = await frame.open(bytes('.fbx', fbxTriangle({ connectGeometry: false })))
    assert.equal(state.kind, 'error')
    assert.match(state.kind === 'error' ? state.message : '', /FBX file is corrupt/)
    assertContained(await frame.report())
  })

  it('names an old FBX version instead of calling the file corrupt', async () => {
    const state = await frame.open(bytes('.fbx', fbxTriangle({ version: 6100 })))
    assert.equal(state.kind, 'error')
    assert.match(state.kind === 'error' ? state.message : '', /version 6100/)
  })
})

describe('fuzzing STL, PLY, OBJ, FBX and 3MF', () => {
  const FUZZ_RUNS = Number(process.env.FUZZ_RUNS ?? 40)
  const FUZZ_SEED = process.env.FUZZ_SEED ? Number(process.env.FUZZ_SEED) : undefined
  const seeds: [string, Uint8Array][] = [
    ['.stl', binaryStl()],
    ['.ply', binaryPly()],
    ['.ply', new TextEncoder().encode(asciiPly())],
    ['.obj', new TextEncoder().encode(obj())],
    ['.fbx', fbxTriangle({ compress: true })],
    ['.3mf', threeMf(model(object('1', triangleMesh()), ['1']))],
    // Stored, so flips land in the XML the loader parses rather than in deflate data.
    ['.3mf', threeMf(model(object('1', triangleMesh(' pid="2" p1="0"')) + '<basematerials id="2"><base name="A" displaycolor="#FF0000"/></basematerials>', ['1']), { level: 0 })]
  ]

  it('settles on a model or an error for randomly corrupted files, and stays contained', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...seeds),
        fc.array(fc.tuple(fc.nat(), fc.integer({ min: 0, max: 255 })), { minLength: 1, maxLength: 16 }),
        fc.option(fc.nat()),
        async ([fileType, seed], flips, cut) => {
          const data = seed.slice(0, cut === null ? seed.length : (cut % seed.length) + 1)
          for (const [at, value] of flips) data[at % data.length] = value
          const content: Content = fileType === '.obj' ? { text: new TextDecoder().decode(data), fileType } : { bytes: data, fileType }
          const state = await frame.open(content)
          assert.ok(state.kind === 'model' || state.kind === 'error')
          assertContained(await frame.report(), { allowParseFailure: true, allowThreeLogs: true })
        }
      ),
      { numRuns: FUZZ_RUNS, seed: FUZZ_SEED }
    )
  })
})
