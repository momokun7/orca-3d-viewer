// Temporary changes to a model's own materials for inspecting it: the back of every face in a
// warning colour, and plain surfaces without textures or colours. Each keeps what it replaced and
// puts it back, and works on the materials in place, so skinned and morphing meshes keep animating.
import { Color, DoubleSide, type Material, type MeshStandardMaterial, type Side, Texture, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'

// A neutral grey: it reads as a shape on both themes, and is not mistaken for a colour the file gives.
export const SURFACE_COLOR = 0x8c8c8c

// A red that stands out against the grey surface and both themes, written after the colour space conversion.
const BACK_FACE_RGB = '0.898, 0.282, 0.302'
const BACK_FACE_CHUNK = `#include <dithering_fragment>\n\tif ( ! gl_FrontFacing ) gl_FragColor = vec4( ${BACK_FACE_RGB}, gl_FragColor.a );`

type BackFaceSaved = {
  side: Side
  onBeforeCompile: Material['onBeforeCompile']
  customProgramCacheKey: Material['customProgramCacheKey']
}
const backFaceSaved = new WeakMap<Material, BackFaceSaved>()

/** Draws the back of every face of `materials` in a warning colour, or puts them back. */
export function setBackFaces(materials: Iterable<Material>, enabled: boolean): void {
  for (const material of materials) {
    const saved = backFaceSaved.get(material)
    if (enabled && !saved) {
      const original: BackFaceSaved = {
        side: material.side,
        onBeforeCompile: material.onBeforeCompile,
        customProgramCacheKey: material.customProgramCacheKey
      }
      backFaceSaved.set(material, original)
      material.side = DoubleSide
      material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
        original.onBeforeCompile.call(material, shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', BACK_FACE_CHUNK)
      }
      material.customProgramCacheKey = () => `${original.customProgramCacheKey.call(material)}|back-faces`
      material.needsUpdate = true
    } else if (!enabled && saved) {
      Object.assign(material, saved)
      backFaceSaved.delete(material)
      material.needsUpdate = true
    }
  }
}

type PlainSaved = { fields: Record<string, unknown> }
const plainSaved = new WeakMap<Material, PlainSaved>()

// SAFETY: a material keeps its texture slots and colours as own fields; only these are read or written.
const fieldsOf = (material: Material): Record<string, unknown> => material as unknown as Record<string, unknown>

const isTextured = (value: unknown): boolean => value instanceof Texture

/** Whether hiding textures and colours would change how `materials` look. */
export function hasSurfaceDetail(materials: Iterable<Material>): boolean {
  for (const material of materials) {
    const fields = fieldsOf(material)
    if (Object.values(fields).some(isTextured) || fields.vertexColors === true) return true
    const color = (material as MeshStandardMaterial).color
    if (color?.isColor && color.getHex() !== SURFACE_COLOR) return true
  }
  return false
}

/** Draws `materials` as the plain grey surface without textures or colours, or puts them back. */
export function setPlainSurfaces(materials: Iterable<Material>, enabled: boolean): void {
  for (const material of materials) {
    const fields = fieldsOf(material)
    const saved = plainSaved.get(material)
    if (enabled && !saved) {
      const kept: Record<string, unknown> = {}
      for (const [slot, value] of Object.entries(fields)) {
        if (!isTextured(value)) continue
        kept[slot] = value
        fields[slot] = null
      }
      const standard = material as MeshStandardMaterial
      if (standard.color?.isColor) kept.color = standard.color.clone()
      if (standard.emissive?.isColor) kept.emissive = standard.emissive.clone()
      for (const key of ['vertexColors', 'metalness', 'roughness'] as const) if (key in fields) kept[key] = fields[key]
      plainSaved.set(material, { fields: kept })
      standard.color?.setHex(SURFACE_COLOR)
      standard.emissive?.setHex(0x000000)
      if ('vertexColors' in fields) fields.vertexColors = false
      if ('metalness' in fields) fields.metalness = 0
      if ('roughness' in fields) fields.roughness = 0.6
      material.needsUpdate = true
    } else if (!enabled && saved) {
      for (const [key, value] of Object.entries(saved.fields)) {
        const current = fields[key]
        if (value instanceof Color && current instanceof Color) current.copy(value)
        else fields[key] = value
      }
      plainSaved.delete(material)
      material.needsUpdate = true
    }
  }
}
