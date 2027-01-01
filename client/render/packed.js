// Pictures that stay compressed on the graphics card, for phones: they take ten to twenty times less memory there, and a
// phone closes a page that takes too much. x.webp has a copy x.ktx2 (tools/textures/pack.mjs) in ASTC, which the cards of
// phones read as it is: nothing to decode, on any thread. Every iPhone that has WebGL 2 reads it, and nearly every Android.
// Whatever goes wrong, packed() gives null and the caller takes the .webp, as computers do: they have the memory, and
// their photos, twice as wide, would be longer to download that way.
import * as THREE from '/vendor/three.module.js';
import { isPacked, SIDE } from './packed-list.js';

const ASSETS = '/client/assets/';
let usable = false;

// Once, before the first picture. Without it, or on a card that does not read ASTC, packed() always gives null.
export function usePacked(renderer) { usable = renderer.extensions.has('WEBGL_compressed_texture_astc'); }

// A file that the network kept from coming, which is not a mistake of the page. fetch throws a TypeError then, and so does code
// that reads a damaged file: only the promises of the network go through arrived().
class Cut extends Error {}
export const arrived = (promise) => promise.catch((e) => { throw e instanceof TypeError ? new Cut(e.message, { cause: e }) : e; });
export const isCut = (e) => e instanceof Cut;
export const cutOrWrong = (e) => isCut(e) ? console.info : console.warn;

// The compressed copy of a .webp of client/assets/, for fill(); null when there is none. most: the widest wanted.
export async function packed(url, most = Infinity) {
  const [, name, query = ''] = url.match(/^\/client\/assets\/(.+)\.webp(\?.*)?$/) ?? [];
  if (!usable || !name || !isPacked(name)) return null;
  try {
    const r = await arrived(fetch(`${ASSETS}${name}.ktx2${query}`));
    if (!r.ok) throw new Error(String(r.status));
    return unpack(await arrived(r.arrayBuffer()), Math.max(0, Math.log2(SIDE / most)));
  } catch (e) {
    cutOrWrong(e)('compressed picture unavailable', name, e.message);
    return null;
  }
}

// What a KTX 2 file of ASTC holds: its sizes, from the largest to a single pixel. They stay where they are in the file.
// halves: how many of the largest to leave out
const MARK = 'AB 4B 54 58 20 32 30 BB 0D 0A 1A 0A', FIRST = 157; // what KTX 2 files begin with; ASTC 4x4 in the list of Vulkan
export function unpack(file, halves = 0) {
  const at = new DataView(file), u32 = (o) => at.getUint32(o, true);
  if (Array.from(new Uint8Array(file, 0, 12), (b) => b.toString(16).padStart(2, '0')).join(' ').toUpperCase() !== MARK) throw new Error('not a KTX 2 file');
  // Both lists have the 14 sizes of blocks in the same order. Vulkan has each twice: plain, then sRGB (here the texture says it).
  const size = (u32(12) - FIRST) >> 1, levels = u32(40), mipmaps = [];
  if (!(size >= 0 && size < 14) || u32(44)) throw new Error('not in ASTC, or compressed once more');
  for (let i = Math.min(halves, levels - 1); i < levels; i++) {
    const entry = 80 + i * 24; // offset and length, on 64 bits
    mipmaps.push({ data: new Uint8Array(file, u32(entry), u32(entry + 8)), width: Math.max(1, u32(20) >> i), height: Math.max(1, u32(24) >> i) });
  }
  return { format: THREE.RGBA_ASTC_4x4_Format + size, mipmaps, width: mipmaps[0].width, height: mipmaps[0].height };
}

// Gives a texture its picture: one of packed(), or an image.
export function fill(texture, picture) {
  if (picture.mipmaps) {
    const { width, height, mipmaps, format } = picture;
    Object.assign(texture, { isCompressedTexture: true, generateMipmaps: false, format, mipmaps, image: { width, height } });
  } else texture.image = picture;
  texture.needsUpdate = true;
}
