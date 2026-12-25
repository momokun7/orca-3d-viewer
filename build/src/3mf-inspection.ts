// Checks a 3MF package before 3MFLoader builds it. The loader inflates every entry to the size it
// declares, parses each model part into a DOM, builds every object, and clones an object's whole
// tree for each component that reaches it, with no guard against components that reach each other
// in a loop. This check reads the ZIP directory, inflates only the parts the loader reads, scans
// their XML without building it, and counts what parsing and building would hold, each object
// multiplied by how often the build reaches it.
import { inflateSync } from 'three/examples/jsm/libs/fflate.module.js'
import { bytesSource } from './byte-sources.ts'
import { BUDGET, type BudgetExcess } from './gltf-budget.ts'
import { decodableUnmeasured, imageSize } from './image-dimensions.ts'
import { readZipDirectory, type ZipEntry, ZipDirectoryError } from './zip-directory.ts'

/** What a passing package tells the parse: the size of its unit. */
export type ThreeMfFacts = { metersPerUnit: number }
export type ThreeMfProblem = { corrupt: string } | { excess: BudgetExcess }
export type ThreeMfVerdict = { facts: ThreeMfFacts; problem: null } | { facts: null; problem: ThreeMfProblem }

export const THREE_MF_LIMITS = { entries: 4096, nesting: 64 } as const

// The units 3MF allows, in meters; a model that names none is in millimeters.
const METERS_PER_UNIT = new Map([
  ['micron', 1e-6],
  ['millimeter', 0.001],
  ['centimeter', 0.01],
  ['inch', 0.0254],
  ['foot', 0.3048],
  ['meter', 1]
])

// Bytes the loader holds per number it builds: a JavaScript array slot, then the typed array.
const BUILD_BYTES_PER_NUMBER = 12
// Positions and then colours or UVs, for each corner of a triangle the loader unindexes.
const NUMBERS_PER_TRIANGLE = 18
// The { v1, v2, v3, p1, pid } record and the index triple the loader keeps per triangle.
const TRIANGLE_RECORD_BYTES = 64
// An element of the parsed DOM, with its attributes and the whitespace beside it.
const DOM_BYTES_PER_ELEMENT = 384
// A lattice beam becomes a cylinder of 8 sides, and each joint a sphere of 8 by 6, merged once more.
const BEAM = { drawn: 96, numbers: 2 * (52 * 8 + 96) }
const JOINT = { drawn: 240, numbers: 2 * (63 * 8 + 240) }
const MIPMAPPED = 4 / 3

// Comments and CDATA come first, so the elements they hide are skipped as the DOM skips them.
const TAG = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z_][\w.:-]*)/g
const ATTRIBUTE = /\s*([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y
const DECLARATION = /<!(DOCTYPE|ENTITY)/i

type ThreeMfObject = {
  id: string
  hasMesh: boolean
  components: string[]
  vertices: number
  triangles: number
  beams: number
  joints: number
  /** Meshes the loader makes: one per property group its triangles name, and one for a lattice. */
  meshes: number
}
type ModelPart = {
  unit: string | null
  hasResources: boolean
  objects: ThreeMfObject[]
  build: string[] | null
  /** Resources a triangle can name as its property group, each its own mesh. */
  propertyGroups: number
  baseMaterials: number
  numbers: number
  /** texture2d id → path, and the texture2d each texture2dgroup draws with. */
  textures: Map<string, string>
  textureGroups: string[]
}

class Refused extends Error {
  readonly problem: ThreeMfProblem
  constructor(problem: ThreeMfProblem) {
    super('refused')
    this.problem = problem
  }
}

const fail = (reason: string): never => {
  throw new Refused({ corrupt: reason })
}
const over = (excess: BudgetExcess): never => {
  throw new Refused({ excess })
}
const capped = (value: number): number => Math.min(value, Number.MAX_SAFE_INTEGER)

/** An element name without its namespace prefix, lowercased. */
const localName = (name: string): string => name.slice(name.indexOf(':') + 1).toLowerCase()

function attributes(text: string, from: number): Map<string, string> {
  const found = new Map<string, string>()
  ATTRIBUTE.lastIndex = from
  for (let match = ATTRIBUTE.exec(text); match; match = ATTRIBUTE.exec(text)) found.set(match[1], match[2] ?? match[3])
  return found
}

function readXml(name: string, bytes: Uint8Array): string {
  const text = new TextDecoder().decode(bytes)
  // Why refused: 3MF packages may not declare a DTD, and its entities would multiply the DOM.
  if (DECLARATION.test(text)) fail(`${name} declares a DTD, which 3MF does not allow`)
  return text
}

/** The Target of each Relationship in a .rels part, in order. */
function relationshipTargets(name: string, bytes: Uint8Array): string[] {
  const text = readXml(name, bytes)
  const targets: string[] = []
  TAG.lastIndex = 0
  for (let match = TAG.exec(text); match; match = TAG.exec(text)) {
    if (match[2] === undefined || match[1] || match[2].slice(match[2].indexOf(':') + 1) !== 'Relationship') continue
    const target = attributes(text, TAG.lastIndex).get('Target')
    if (target !== undefined) targets.push(target)
  }
  return targets
}

/** Walks a model part's elements once, counting what the loader will parse and build from them. */
function scanModel(name: string, bytes: Uint8Array, deadline: number, counts: { elements: number }): ModelPart {
  const text = readXml(name, bytes)
  const part: ModelPart = {
    unit: null,
    hasResources: false,
    objects: [],
    build: null,
    propertyGroups: 0,
    baseMaterials: 0,
    numbers: 0,
    textures: new Map(),
    textureGroups: []
  }
  let current: ThreeMfObject | null = null
  let depth = 0
  let objectDepth = -1
  let first = true
  TAG.lastIndex = 0
  for (let match = TAG.exec(text); match; match = TAG.exec(text)) {
    if (match[2] === undefined) continue
    const closing = match[1] === '/'
    const tag = localName(match[2])
    if (closing) {
      depth--
      if (tag === 'object' && depth === objectDepth) {
        current = null
        objectDepth = -1
      }
      continue
    }
    if (first) {
      // Why exact: the loader looks the root up as "model", which matches no other spelling.
      if (match[2] !== 'model') fail(`${name} is not a 3MF model`)
      part.unit = attributes(text, TAG.lastIndex).get('unit') ?? null
      first = false
    }
    if (++counts.elements % 65_536 === 0 && Date.now() > deadline) over({ kind: 'tooComplex' })
    const end = text.indexOf('>', TAG.lastIndex)
    const selfClosing = end > 0 && text[end - 1] === '/'
    switch (tag) {
      case 'vertex':
        if (current) current.vertices++
        break
      case 'triangle':
        if (current) current.triangles++
        break
      case 'beam':
        if (current) current.beams++
        break
      case 'ball':
        if (current) current.joints++
        break
      case 'tex2coord':
        part.numbers += 2
        break
      case 'color':
        part.numbers += 3
        break
      case 'base':
        part.baseMaterials++
        break
      case 'basematerials':
      case 'colorgroup':
        part.propertyGroups++
        break
      case 'texture2dgroup':
        part.propertyGroups++
        part.textureGroups.push(attributes(text, TAG.lastIndex).get('texid') ?? '')
        break
      case 'texture2d': {
        const found = attributes(text, TAG.lastIndex)
        part.textures.set(found.get('id') ?? '', found.get('path') ?? '')
        break
      }
      case 'resources':
        part.hasResources = true
        break
      case 'build':
        part.build ??= []
        break
      case 'item':
        part.build?.push(attributes(text, TAG.lastIndex).get('objectid') ?? '')
        break
      case 'mesh':
        if (current) current.hasMesh = true
        break
      case 'component':
        current?.components.push(attributes(text, TAG.lastIndex).get('objectid') ?? '')
        break
      case 'object':
        if (current) break
        current = {
          id: attributes(text, TAG.lastIndex).get('id') ?? '',
          hasMesh: false,
          components: [],
          vertices: 0,
          triangles: 0,
          beams: 0,
          joints: 0,
          meshes: 0
        }
        part.objects.push(current)
        if (selfClosing) current = null
        else objectDepth = depth
        break
    }
    if (!selfClosing) depth++
  }
  if (first) fail(`${name} is not a 3MF model`)
  return part
}

function inflated(entry: ZipEntry): Uint8Array {
  if (entry.method === 0) return entry.data
  try {
    return inflateSync(entry.data, { out: new Uint8Array(entry.size) })
  } catch {
    return fail(`${entry.name} cannot be inflated`)
  }
}

export function checkThreeMf(data: ArrayBuffer): ThreeMfVerdict {
  try {
    return { facts: inspect(new Uint8Array(data)), problem: null }
  } catch (error) {
    if (error instanceof Refused) return { facts: null, problem: error.problem }
    if (error instanceof ZipDirectoryError) return { facts: null, problem: { corrupt: error.reason } }
    if (error instanceof RangeError) return { facts: null, problem: { corrupt: 'it nests too deeply' } }
    throw error
  }
}

function inspect(bytes: Uint8Array): ThreeMfFacts {
  const started = Date.now()
  const deadline = started + BUDGET.checkMilliseconds
  const entries = readZipDirectory(bytes, THREE_MF_LIMITS.entries)

  // fflate inflates every entry, to exactly the size it declares, before the loader reads any.
  let unzipped = 0
  for (const entry of entries) {
    if (entry.method !== 0 && entry.method !== 8) fail(`${entry.name} uses a compression the viewer cannot read`)
    // Why: fflate refuses an entry that claims to inflate more than deflate ever can.
    if (entry.method === 8 && entry.size > entry.data.length * 1032) fail(`${entry.name} declares more data than it holds`)
    unzipped += entry.method === 0 ? entry.data.length : entry.size
  }
  if (unzipped > BUDGET.geometryBytes) over({ kind: 'geometryBytes', value: unzipped, limit: BUDGET.geometryBytes })

  // The parts the loader picks out, by its own patterns and in its own order.
  let rels: ZipEntry | undefined
  let modelRels: ZipEntry | undefined
  let rootModel: ZipEntry | undefined
  const modelEntries: ZipEntry[] = []
  const textureEntries = new Map<string, ZipEntry>()
  for (const entry of entries) {
    const file = entry.name
    if (/_rels\/.rels$/.test(file)) rels = entry
    else if (/3D\/_rels\/.*\.model\.rels$/.test(file)) modelRels = entry
    else if (/^3D\/[^/]*\.model$/.test(file)) rootModel = entry
    else if (/^3D\/.*\/[^/]*\.model$/.test(file)) modelEntries.push(entry)
    else if (/^3D\/Textures?\/.*/.test(file)) textureEntries.set(file, entry)
  }
  if (!rels) fail('it has no _rels/.rels part')
  if (!rootModel) fail('it has no 3D model part')
  modelEntries.push(rootModel!)

  const buildTarget = relationshipTargets(rels!.name, inflated(rels!)).find((target) => target.split('.').pop()?.toLowerCase() === 'model')
  if (buildTarget === undefined) fail('_rels/.rels names no model part')
  const counts = { elements: 0 }
  let xmlChars = 0
  const parts = new Map<string, ModelPart>()
  for (const entry of modelEntries) {
    const xml = inflated(entry)
    xmlChars += xml.length
    parts.set(entry.name, scanModel(entry.name, xml, deadline, counts))
  }
  const buildPart = parts.get(buildTarget!.slice(1))
  if (!buildPart) fail(`_rels/.rels names ${buildTarget}, which is not in the package`)
  if (!buildPart!.build) fail('its model part has no build')
  const metersPerUnit = METERS_PER_UNIT.get(buildPart!.unit ?? 'millimeter')
  if (metersPerUnit === undefined) fail(`its unit ${buildPart!.unit} is not one 3MF allows`)

  // What each object id builds; the loader keeps one object per id, so a shared id counts its largest.
  const byId = new Map<string, ThreeMfObject[]>()
  let numbers = 0
  let records = 0
  for (const [name, part] of parts) {
    if (!part.hasResources) fail(`${name} has no resources`)
    numbers += part.numbers
    const meshesPerObject = 1 + part.propertyGroups + part.baseMaterials
    for (const object of part.objects) {
      if (!object.hasMesh && object.components.length === 0) fail(`object ${object.id} has neither a mesh nor components`)
      const shared = byId.get(object.id)
      if (shared) shared.push(object)
      else byId.set(object.id, [object])
      const joints = 2 * object.beams + object.joints
      numbers += object.vertices * 3 + object.triangles * NUMBERS_PER_TRIANGLE + object.beams * BEAM.numbers + joints * JOINT.numbers
      records += object.triangles
      object.meshes = (object.triangles > 0 ? Math.min(object.triangles, meshesPerObject) : 0) + (object.beams > 0 ? 1 : 0)
    }
  }

  // Nodes and drawn vertices per object id, each composite counting the clones of what it holds.
  const nodes = new Map<string, number>()
  const drawn = new Map<string, number>()
  const open = new Set<string>()
  const visit = (id: string, depth: number): void => {
    if (nodes.has(id)) return
    if (open.has(id)) fail(`its objects contain each other in a loop through object ${id}`)
    if (depth > THREE_MF_LIMITS.nesting) fail('its objects nest too deeply')
    const candidates = byId.get(id)
    if (!candidates) fail(`object ${id} is named but not in the package`)
    open.add(id)
    let mostNodes = 0
    let mostDrawn = 0
    for (const object of candidates!) {
      let objectNodes = 1
      let objectDrawn = object.triangles * 3 + object.beams * BEAM.drawn + (2 * object.beams + object.joints) * JOINT.drawn
      if (object.hasMesh) objectNodes += object.meshes
      else {
        for (const child of object.components) {
          visit(child, depth + 1)
          objectNodes = capped(objectNodes + nodes.get(child)!)
          objectDrawn = capped(objectDrawn + drawn.get(child)!)
        }
      }
      mostNodes = Math.max(mostNodes, objectNodes)
      mostDrawn = Math.max(mostDrawn, objectDrawn)
    }
    open.delete(id)
    nodes.set(id, mostNodes)
    drawn.set(id, mostDrawn)
  }
  // Every object is built once and kept, a composite holding clones of its parts.
  let totalNodes = 0
  for (const [id, objects] of byId) {
    visit(id, 0)
    totalNodes = capped(totalNodes + nodes.get(id)! * objects.length)
  }
  let totalDrawn = 0
  for (const id of buildPart!.build!) {
    if (!byId.has(id)) fail(`the build names object ${id}, which is not in the package`)
    totalNodes = capped(totalNodes + nodes.get(id)!)
    totalDrawn = capped(totalDrawn + drawn.get(id)!)
  }
  if (Date.now() > deadline) over({ kind: 'tooComplex' })

  // Each texture2dgroup loads its own copy of the image its texture2d names.
  const textureTargets = new Set(modelRels ? relationshipTargets(modelRels.name, inflated(modelRels)) : [])
  const imageBytes = new Map<string, number>()
  let gpuBytes = 0
  let images = 0
  for (const part of parts.values()) {
    for (const texid of part.textureGroups) {
      const path = part.textures.get(texid)
      if (path === undefined) continue
      const entry = textureTargets.has(path) ? textureEntries.get(path.slice(1)) : undefined
      if (!entry) fail(`the texture ${path} is not in the package`)
      if (!imageBytes.has(path)) {
        const image = inflated(entry!)
        const size = imageSize(bytesSource(image))
        if (!size && decodableUnmeasured(image)) over({ kind: 'unreadableImage', index: imageBytes.size })
        const side = size ? Math.max(size.width, size.height) : 0
        if (size && side > BUDGET.imageSide) over({ kind: 'imageSide', value: side, limit: BUDGET.imageSide, ...size })
        imageBytes.set(path, size ? size.width * size.height * 4 * MIPMAPPED : 0)
      }
      if (++images > BUDGET.images) over({ kind: 'images', value: images, limit: BUDGET.images })
      gpuBytes += imageBytes.get(path)!
    }
  }

  const geometry = numbers * BUILD_BYTES_PER_NUMBER + records * TRIANGLE_RECORD_BYTES + unzipped + xmlChars
  const total = geometry + counts.elements * DOM_BYTES_PER_ELEMENT + gpuBytes
  if (geometry > BUDGET.geometryBytes) over({ kind: 'geometryBytes', value: geometry, limit: BUDGET.geometryBytes })
  if (totalDrawn > BUDGET.drawnVertices) over({ kind: 'drawnVertices', value: totalDrawn, limit: BUDGET.drawnVertices })
  if (totalNodes > BUDGET.nodes) over({ kind: 'nodes', value: totalNodes, limit: BUDGET.nodes })
  if (gpuBytes > BUDGET.gpuBytes) over({ kind: 'gpuBytes', value: gpuBytes, limit: BUDGET.gpuBytes })
  if (total > BUDGET.totalBytes) over({ kind: 'totalBytes', value: total, limit: BUDGET.totalBytes })
  return { metersPerUnit: metersPerUnit! }
}
