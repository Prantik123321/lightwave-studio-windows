import { useState } from "react";
import { Download } from "lucide-react";
import { Btn, DropZone, PageHeader } from "../components/ui";
import { readExif, type ExifTags } from "../lib/exif";
import { downloadBlob, formatBytes, loadImage } from "../lib/util";
import { logActivity } from "../lib/activity";

interface Info { rows: [string, string][]; exif: ExifTags | null; url: string; name: string }

export default function Metadata() {
  const [info, setInfo] = useState<Info | null>(null);

  async function open(files: File[]) {
    const f = files[0];
    const rows: [string, string][] = [
      ["File name", f.name], ["Type", f.type || "unknown"], ["Size", `${formatBytes(f.size)} (${f.size.toLocaleString()} bytes)`],
      ["Last modified", new Date(f.lastModified).toLocaleString()],
    ];
    let url = "";
    try {
      const img = await loadImage(f);
      url = img.src;
      const mp = (img.naturalWidth * img.naturalHeight) / 1e6;
      rows.push(["Dimensions", `${img.naturalWidth} × ${img.naturalHeight} px`], ["Megapixels", mp.toFixed(2) + " MP"]);
      const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
      const d = g(img.naturalWidth, img.naturalHeight);
      rows.push(["Aspect ratio", `${img.naturalWidth / d}:${img.naturalHeight / d}`]);
    } catch { /* not decodable */ }
    const exif = await readExif(f).catch(() => null);
    setInfo({ rows, exif, url, name: f.name });
    logActivity("Metadata Viewer", "inspect");
  }

  const all = info ? [...info.rows, ...Object.entries(info.exif ?? {}).map(([k, v]) => [k, String(v)] as [string, string])] : [];

  return (
    <div>
      <PageHeader title="Image Metadata Viewer" subtitle="Inspect file properties and EXIF data (camera, lens, exposure, date, GPS) — read locally, nothing is uploaded."
        actions={info && <Btn onClick={() => downloadBlob(new Blob([JSON.stringify(Object.fromEntries(all), null, 2)]), `${info.name}.metadata.json`)}><Download size={15} /> Export JSON</Btn>} />
      {!info ? <div className="mx-auto max-w-xl"><DropZone accept="image/*" onFiles={open} label="Drop an image to inspect" /></div> : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="lw-panel space-y-3 p-4">
            {info.url && <img src={info.url} alt="" className="w-full rounded-lg" />}
            <DropZone compact accept="image/*" onFiles={open} label="Open another" />
          </div>
          <div className="lw-panel overflow-hidden">
            <table className="w-full text-sm">
              <tbody>
                {info.rows.map(([k, v]) => <Row key={k} k={k} v={v} />)}
                {info.exif && Object.keys(info.exif).length > 0 && <tr><td colSpan={2} className="lw-label bg-[var(--lw-hover)] px-4 py-2">EXIF</td></tr>}
                {Object.entries(info.exif ?? {}).map(([k, v]) => <Row key={k} k={k} v={String(v)} />)}
                {!info.exif && <tr><td colSpan={2} className="lw-muted px-4 py-4 text-xs">No EXIF block found (EXIF is read from JPEG files; PNG/WebP exports usually have none).</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <tr className="border-b border-[var(--lw-border)] last:border-0"><td className="lw-muted w-48 px-4 py-2">{k}</td><td className="px-4 py-2 break-all">{v}</td></tr>
);
