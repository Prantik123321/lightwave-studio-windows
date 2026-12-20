/** Minimal real EXIF reader for JPEG (APP1/TIFF). */
export type ExifTags = Record<string, string | number>;

const TAGS: Record<number, string> = {
  0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation", 0x0131: "Software", 0x0132: "DateTime",
  0x829a: "ExposureTime", 0x829d: "FNumber", 0x8827: "ISO", 0x9003: "DateTimeOriginal",
  0x920a: "FocalLength", 0xa002: "PixelXDimension", 0xa003: "PixelYDimension", 0xa434: "LensModel",
  0x9209: "Flash", 0xa403: "WhiteBalance", 0x9204: "ExposureBias", 0x9207: "MeteringMode", 0xa405: "FocalLengthIn35mm",
};
const GPS: Record<number, string> = { 1: "GPSLatitudeRef", 2: "GPSLatitude", 3: "GPSLongitudeRef", 4: "GPSLongitude", 6: "GPSAltitude" };

export async function readExif(file: Blob): Promise<ExifTags | null> {
  const buf = await file.slice(0, 256 * 1024).arrayBuffer();
  const v = new DataView(buf);
  if (v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 < v.byteLength) {
    const marker = v.getUint16(off);
    const len = v.getUint16(off + 2);
    if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
    if ((marker & 0xff00) !== 0xff00) break;
    off += 2 + len;
  }
  return null;
}

function parseTiff(v: DataView, base: number): ExifTags {
  const le = v.getUint16(base) === 0x4949;
  const u16 = (o: number) => v.getUint16(base + o, le);
  const u32 = (o: number) => v.getUint32(base + o, le);
  const out: ExifTags = {};
  const typeSize = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

  const readValue = (type: number, count: number, valOff: number): string | number | undefined => {
    const size = typeSize[type] * count;
    const o = size <= 4 ? valOff : u32(valOff);
    try {
      switch (type) {
        case 2: {
          let s = "";
          for (let i = 0; i < count - 1; i++) s += String.fromCharCode(v.getUint8(base + o + i));
          return s.trim();
        }
        case 3: return count === 1 ? u16(o) : Array.from({ length: count }, (_, i) => u16(o + i * 2)).join(", ");
        case 4: return u32(o);
        case 5: case 10: {
          const parts: number[] = [];
          for (let i = 0; i < count; i++) {
            const n = type === 5 ? u32(o + i * 8) : v.getInt32(base + o + i * 8, le);
            const d = type === 5 ? u32(o + i * 8 + 4) : v.getInt32(base + o + i * 8 + 4, le);
            parts.push(d ? n / d : 0);
          }
          return count === 1 ? parts[0] : parts.join(",");
        }
        default: return undefined;
      }
    } catch {
      return undefined;
    }
  };

  const readIFD = (ifdOff: number, dict: Record<number, string>, depth = 0) => {
    if (depth > 3) return;
    let n = 0;
    try { n = u16(ifdOff); } catch { return; }
    for (let i = 0; i < n; i++) {
      const e = ifdOff + 2 + i * 12;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      if (tag === 0x8769 && dict === TAGS) readIFD(u32(e + 8), TAGS, depth + 1);
      else if (tag === 0x8825 && dict === TAGS) readIFD(u32(e + 8), GPS, depth + 1);
      else if (dict[tag]) {
        const val = readValue(type, count, e + 8);
        if (val !== undefined && val !== "") out[dict[tag]] = val;
      }
    }
  };
  readIFD(u32(4), TAGS);

  // friendly formatting
  const et = out.ExposureTime;
  if (typeof et === "number" && et > 0) out.ExposureTime = et < 1 ? `1/${Math.round(1 / et)} s` : `${et} s`;
  if (typeof out.FNumber === "number") out.FNumber = `f/${out.FNumber.toFixed(1)}`;
  if (typeof out.FocalLength === "number") out.FocalLength = `${out.FocalLength.toFixed(1)} mm`;
  const dms = (s: unknown, ref: unknown) => {
    if (typeof s !== "string") return undefined;
    const [d, m, sec] = s.split(",").map(Number);
    const val = d + m / 60 + sec / 3600;
    return (ref === "S" || ref === "W" ? -val : val).toFixed(6);
  };
  const lat = dms(out.GPSLatitude, out.GPSLatitudeRef), lon = dms(out.GPSLongitude, out.GPSLongitudeRef);
  delete out.GPSLatitude; delete out.GPSLongitude; delete out.GPSLatitudeRef; delete out.GPSLongitudeRef;
  if (lat && lon) out["GPS"] = `${lat}, ${lon}`;
  return out;
}
