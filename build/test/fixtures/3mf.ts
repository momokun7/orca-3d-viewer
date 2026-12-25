// Builds small 3MF packages: a model part, the relationships that name it, and any other parts.
import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js'

const CORE = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
const MATERIAL = 'http://schemas.microsoft.com/3dmanufacturing/material/2015/02'

/** A right triangle one unit along X and Y, as the body of an object. */
export function triangleMesh(triangleAttributes = ''): string {
  return (
    '<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices>' +
    `<triangles><triangle v1="0" v2="1" v3="2"${triangleAttributes}/></triangles></mesh>`
  )
}

export function object(id: string, body: string, attributes = ''): string {
  return `<object id="${id}" type="model"${attributes}>${body}</object>`
}

/** An object made of the objects `ids`, each placed once. */
export function composite(id: string, ids: string[]): string {
  return object(id, `<components>${ids.map((child) => `<component objectid="${child}"/>`).join('')}</components>`)
}

export function model(resources: string, items: string[], { unit }: { unit?: string } = {}): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<model${unit ? ` unit="${unit}"` : ''} xml:lang="en-US" xmlns="${CORE}" xmlns:m="${MATERIAL}">` +
    `<resources>${resources}</resources><build>${items.map((id) => `<item objectid="${id}"/>`).join('')}</build></model>`
  )
}

const relationships = (targets: string[]): string =>
  '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  targets.map((target, index) => `<Relationship Target="${target}" Id="rel${index}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`).join('') +
  '</Relationships>'

/** A 3MF package of `modelXml` as 3D/3dmodel.model, with `textures` in 3D/Textures/ and named by the model's relationships; deflated unless `level` is 0. */
export function threeMf(
  modelXml: string,
  { textures = {}, level = 6 }: { textures?: Record<string, Uint8Array>; level?: 0 | 6 } = {}
): Uint8Array {
  const entries: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    '_rels/.rels': strToU8(relationships(['/3D/3dmodel.model'])),
    '3D/3dmodel.model': strToU8(modelXml)
  }
  const names = Object.keys(textures)
  if (names.length > 0) entries['3D/_rels/3dmodel.model.rels'] = strToU8(relationships(names.map((name) => `/3D/Textures/${name}`)))
  for (const name of names) entries[`3D/Textures/${name}`] = textures[name]
  return zipSync(entries, { level })
}
