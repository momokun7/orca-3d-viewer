// Builds a scene from STL, PLY, OBJ, FBX, USD and 3MF files, which their checks have already let through.
// These loaders parse synchronously, so the checks bound what they build; the result goes through
// the same loaded-model limits as glTF before it is shown.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Loader,
  LoadingManager,
  Mesh,
  type Material,
  MeshStandardMaterial,
  type Object3D,
  Points,
  PointsMaterial,
  Texture
} from 'three'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js'
import { BLOCKED_RESOURCE_URL, type GltfModel, resolveOwnUrl, trackBlobUrls } from './gltf-model-parse.ts'
import { stlIsText } from './mesh-budget.ts'
import { SURFACE_COLOR } from './material-overrides.ts'
import { latin1, type MeshFormat } from './model-format.ts'
import { UnreadableModelError } from './unreadable-model-error.ts'

export type MeshModel = GltfModel & {
  /** Files the model names beside itself, which the frame cannot read: textures it shows without. */
  blockedFiles: string[]
}

// Meters per unit for formats that store no unit: STL is millimetres by convention.
export const ASSUMED_METERS_PER_UNIT: Record<'stl' | 'ply' | 'obj', number> = { stl: 0.001, ply: 1, obj: 1 }

function surface(geometry: BufferGeometry): MeshStandardMaterial {
  const colored = geometry.hasAttribute('color')
  // Why white under the file's own colours: three.js multiplies them by the material colour.
  return new MeshStandardMaterial({ color: colored ? 0xffffff : SURFACE_COLOR, roughness: 0.6, metalness: 0, vertexColors: colored })
}

function meshOf(geometry: BufferGeometry): Mesh {
  if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals()
  return new Mesh(geometry, surface(geometry))
}

// Why points: PLYLoader indexes only the faces it reads, so a PLY without any is a point cloud.
function plyObjectOf(geometry: BufferGeometry): Mesh | Points {
  if (geometry.index) return meshOf(geometry)
  const colored = geometry.hasAttribute('color')
  return new Points(geometry, new PointsMaterial({ color: colored ? 0xffffff : SURFACE_COLOR, vertexColors: colored, sizeAttenuation: false }))
}

/** Gives every mesh of an OBJ the viewer's surface: its own materials live in .mtl files it cannot read. */
function resurface(root: Object3D): void {
  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh) return
    if (!mesh.geometry.hasAttribute('normal')) mesh.geometry.computeVertexNormals()
    const old: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of old) material.dispose()
    mesh.material = surface(mesh.geometry)
  })
}

/** Gives the viewer's surface to meshes a 3MF gives no material: the loader paints them white. */
function surfaceDefaults(root: Object3D): void {
  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.name !== Loader.DEFAULT_MATERIAL_NAME) return
    mesh.material.dispose()
    mesh.material = surface(mesh.geometry)
  })
}

// What the viewer's surface supplies once a texture slot loses the stand-in it held.
const SURFACE_STAND_INS = new Map<string, (material: MeshStandardMaterial) => void>([
  ['map', (material) => material.color.setHex(SURFACE_COLOR)],
  ['roughnessMap', (material) => (material.roughness = 0.6)],
  ['metalnessMap', (material) => (material.metalness = 0)],
  // Why black: loaders set a full emissive colour for the map to scale, which alone glows white.
  ['emissiveMap', (material) => material.emissive.setHex(0x000000)]
])

const isBlocked = (texture: Texture): boolean => {
  const image: unknown = texture.image
  return typeof image === 'object' && image !== null && 'src' in image && image.src === BLOCKED_RESOURCE_URL
}

/**
 * Takes out the stand-in pixel of every texture the frame could not read, so a model whose textures
 * live beside it shows the viewer's surface rather than a white, fully metallic one.
 */
function dropBlockedTextures(root: Object3D): void {
  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh) return
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      // SAFETY: a material keeps its texture slots as own fields; only fields holding a texture change.
      const fields = material as unknown as Record<string, unknown>
      for (const [slot, value] of Object.entries(fields)) {
        if (!(value instanceof Texture) || !isBlocked(value)) continue
        fields[slot] = null
        value.dispose()
        if (material instanceof MeshStandardMaterial) SURFACE_STAND_INS.get(slot)?.(material)
        material.needsUpdate = true
      }
    }
  })
}

/**
 * Reads a text STL in one pass over its words. STLLoader matches it with regular expressions that
 * backtrack for minutes on crafted runs of spaces or of unclosed "solid" and "facet" blocks.
 */
export function textStlGeometry(text: string): BufferGeometry {
  const positions: number[] = []
  const words = text.matchAll(/\S+/g)
  for (const { 0: word } of words) {
    if (word !== 'vertex') continue
    for (let axis = 0; axis < 3; axis++) positions.push(Number.parseFloat(words.next().value?.[0] ?? '') || 0)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions.slice(0, positions.length - (positions.length % 9)), 3))
  return geometry
}

function scaled(content: Object3D, metersPerUnit: number, zUp = false): Group {
  const root = new Group()
  root.scale.setScalar(metersPerUnit)
  // Why: STL comes from CAD and slicers, where Z is up; the viewer stands models on Y.
  if (zUp) root.rotation.x = -Math.PI / 2
  root.add(content)
  return root
}

// How long a model waits for the textures its loader fetches after parsing, before it shows without them.
export const TEXTURE_WAIT_MS = 15_000

export async function parseMeshModel(format: MeshFormat, data: ArrayBuffer | string, metersPerUnit: number): Promise<MeshModel> {
  const blockedFiles: string[] = []
  // Why wait: FBXLoader returns before its textures load, and the view draws only when something
  // changes, so a texture that arrives after the first frame would never be shown.
  let loading = false
  let settle = (): void => {}
  const settled = new Promise<void>((resolve) => (settle = resolve))
  const manager = new LoadingManager(() => settle())
  manager.onStart = () => {
    loading = true
  }
  const waitAtMost = async (done: Promise<void>): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([done, new Promise<void>((resolve) => (timer = setTimeout(resolve, TEXTURE_WAIT_MS)))])
    clearTimeout(timer)
  }
  const texturesLoaded = async (): Promise<void> => {
    if (loading) await waitAtMost(settled)
  }
  manager.setURLModifier((url) => {
    const resolved = resolveOwnUrl(url)
    if (resolved === BLOCKED_RESOURCE_URL) blockedFiles.push(url.split(/[\\/]/).at(-1) ?? url)
    return resolved
  })
  const text = (): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))
  const bytes = (): ArrayBuffer => (typeof data === 'string' ? new TextEncoder().encode(data).buffer : data)
  switch (format) {
    case 'stl':
    {
      const stl = bytes()
      const geometry = stlIsText(stl) ? textStlGeometry(latin1(new Uint8Array(stl))) : new STLLoader(manager).parse(stl)
      return { scene: scaled(meshOf(geometry), metersPerUnit, true), animations: [], otherSceneCount: 0, blockedFiles }
    }
    case 'ply':
      return { scene: scaled(plyObjectOf(new PLYLoader(manager).parse(bytes())), metersPerUnit), animations: [], otherSceneCount: 0, blockedFiles }
    case 'obj': {
      const group = new OBJLoader(manager).parse(text())
      resurface(group)
      return { scene: scaled(group, metersPerUnit), animations: [], otherSceneCount: 0, blockedFiles }
    }
    case 'fbx': {
      const untrack = trackBlobUrls()
      try {
        let group: Group
        try {
          group = new FBXLoader(manager).parse(bytes(), '')
        } catch (error) {
          // Why corrupt: the check bounds what the file holds, not every connection the loader follows unchecked.
          throw new UnreadableModelError('FBX', 'its objects are not connected as FBX requires', error)
        }
        await texturesLoaded()
        dropBlockedTextures(group)
        return { scene: scaled(group, metersPerUnit), animations: group.animations, otherSceneCount: 0, blockedFiles }
      } finally {
        untrack()
      }
    }
    case '3mf': {
      // Why tracked: 3MFLoader makes a blob URL for each texture it builds.
      const untrack = trackBlobUrls()
      try {
        let group: Group
        try {
          group = new ThreeMFLoader(manager).parse(bytes())
        } catch (error) {
          // Why corrupt: the check bounds what the package holds, not every malformed XML the loader trips on.
          throw new UnreadableModelError('3MF', 'its model is not valid 3MF', error)
        }
        await texturesLoaded()
        surfaceDefaults(group)
        // Why Z-up: 3MF comes from CAD and slicers, like STL.
        return { scene: scaled(group, metersPerUnit, true), animations: [], otherSceneCount: 0, blockedFiles }
      } finally {
        untrack()
      }
    }
    case 'usd': {
      // Why tracked: USDComposer makes a blob URL for each image in a package when it builds a material.
      const untrack = trackBlobUrls()
      try {
        // Why its own callback: USDComposer loads textures through Image, past the LoadingManager.
        let texturesReady = (): void => {}
        const textures = new Promise<void>((resolve) => (texturesReady = resolve))
        // Why as given: USDLoader reads text as a USDA layer and bytes as a package, crate or text.
        const group = new USDLoader(manager).parse(data, '', texturesReady, texturesReady)
        await waitAtMost(textures)
        dropBlockedTextures(group)
        return { scene: scaled(group, metersPerUnit), animations: group.animations, otherSceneCount: 0, blockedFiles }
      } finally {
        untrack()
      }
    }
  }
}
