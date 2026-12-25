// Reads a ZIP package's central directory the way fflate's unzipSync walks it, without inflating
// anything, so a check can count what unzipping would allocate before the loader does it.
import { RESERVED_NAMES } from './mesh-budget.ts'

export type ZipEntry = {
  name: string
  /** 0 stored, 8 deflated; fflate refuses any other method. */
  method: number
  /** The entry's bytes as they sit in the package. */
  data: Uint8Array
  /** What the entry declares it inflates to; fflate allocates exactly this for a deflated entry. */
  size: number
}

export class ZipDirectoryError extends Error {
  readonly reason: string
  constructor(reason: string) {
    super(reason)
    this.reason = reason
    this.name = 'ZipDirectoryError'
  }
}

const fail = (reason: string): never => {
  throw new ZipDirectoryError(reason)
}

const u16 = (bytes: Uint8Array, at: number): number => bytes[at] | (bytes[at + 1] << 8)
const u32 = (bytes: Uint8Array, at: number): number => (u16(bytes, at) | (u16(bytes, at + 2) << 16)) >>> 0

export const isZip = (bytes: Uint8Array): boolean => bytes[0] === 0x50 && bytes[1] === 0x4b

/** fflate's own decoding of an entry name: UTF-8 when the entry says so, else one character per byte. */
function entryName(bytes: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder().decode(bytes)
  let name = ''
  for (const byte of bytes) name += String.fromCharCode(byte)
  return name
}

/**
 * Lists a package's entries, refusing any ZIP64 or encrypted entry, a name an object would take as
 * its prototype, a name given twice, and any entry whose data runs past the file or overlaps another.
 */
export function readZipDirectory(bytes: Uint8Array, maxEntries: number): ZipEntry[] {
  let end = bytes.length - 22
  for (; end < 0 || u32(bytes, end) !== 0x06054b50; end--) {
    if (end <= 0 || bytes.length - end > 65558) fail('it has no ZIP directory')
  }
  const count = u16(bytes, end + 8)
  let at = u32(bytes, end + 16)
  if (count === 0xffff || at === 0xffffffff) fail('it is a ZIP64 package, which the viewer does not read')
  if (count > maxEntries) fail(`it holds ${count} files, more than the ${maxEntries} the viewer reads`)
  const entries: ZipEntry[] = []
  const names = new Set<string>()
  // Why summed: entries may share bytes, and fflate copies or inflates each one out.
  let total = 0
  for (let index = 0; index < count; index++) {
    if (at + 46 > bytes.length || u32(bytes, at) !== 0x02014b50) fail('its ZIP directory is damaged')
    const flags = u16(bytes, at + 8)
    const method = u16(bytes, at + 10)
    const stored = u32(bytes, at + 20)
    const size = u32(bytes, at + 24)
    const nameLength = u16(bytes, at + 28)
    const local = u32(bytes, at + 42)
    if (at + 46 + nameLength > bytes.length) fail('its ZIP directory is damaged')
    const name = entryName(bytes.subarray(at + 46, at + 46 + nameLength), (flags & 2048) !== 0)
    at += 46 + nameLength + u16(bytes, at + 30) + u16(bytes, at + 32)
    if (flags & 1) fail(`${name} is encrypted`)
    if (stored === 0xffffffff || size === 0xffffffff) fail('it is a ZIP64 package, which the viewer does not read')
    if (RESERVED_NAMES.has(name)) fail(`a file is named ${name}`)
    if (names.has(name)) fail(`it holds ${name} twice`)
    names.add(name)
    if (local + 30 > bytes.length) fail(`${name} starts past the end of the file`)
    const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28)
    if (start + stored > bytes.length) fail(`${name} runs past the end of the file`)
    total += stored
    if (total > bytes.length) fail('its files overlap')
    entries.push({ name, method, data: bytes.subarray(start, start + stored), size })
  }
  return entries
}
