import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download } from "lucide-react";
import { Btn, Field, PageHeader, Slider } from "../components/ui";
import { canvasToBlob, downloadBlob } from "../lib/util";
import { play } from "../lib/sound";
import { logActivity } from "../lib/activity";

type Kind = "text" | "wifi";

export default function QrCodeTool() {
  const [kind, setKind] = useState<Kind>("text");
  const [text, setText] = useState("https://example.com");
  const [ssid, setSsid] = useState(""); const [pass, setPass] = useState(""); const [sec, setSec] = useState("WPA");
  const [fg, setFg] = useState("#000000"); const [bg, setBg] = useState("#ffffff");
  const [ec, setEc] = useState<"L" | "M" | "Q" | "H">("M");
  const [size, setSize] = useState(512);
  const [err, setErr] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);

  const payload = kind === "text" ? text : `WIFI:T:${sec};S:${ssid.replace(/([\\;,:"])/g, "\\$1")};P:${pass.replace(/([\\;,:"])/g, "\\$1")};;`;

  useEffect(() => {
    if (!ref.current || !payload) return;
    QRCode.toCanvas(ref.current, payload, { width: 320, margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } })
      .then(() => setErr("")).catch((e: Error) => setErr(e.message));
  }, [payload, fg, bg, ec]);

  async function png() {
    const c = document.createElement("canvas");
    await QRCode.toCanvas(c, payload, { width: size, margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } });
    downloadBlob(await canvasToBlob(c, "image/png"), "qrcode.png"); play("export"); logActivity("QR Generator", "export png");
  }
  async function svg() {
    const s = await QRCode.toString(payload, { type: "svg", margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } });
    downloadBlob(new Blob([s], { type: "image/svg+xml" }), "qrcode.svg"); play("export");
  }

  return (
    <div>
      <PageHeader title="QR Code Generator" subtitle="Generate QR codes offline for text, links and Wi-Fi networks. Export crisp PNG or vector SVG." />
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="lw-panel space-y-4 p-5">
          <div className="flex gap-2"><Btn on={kind === "text"} onClick={() => setKind("text")}>Text / URL</Btn><Btn on={kind === "wifi"} onClick={() => setKind("wifi")}>Wi-Fi</Btn></div>
          {kind === "text" ? (
            <Field label="Content"><textarea className="lw-input min-h-32" value={text} onChange={(e) => setText(e.target.value)} /></Field>
          ) : (
            <div className="space-y-3">
              <Field label="Network name (SSID)"><input className="lw-input" value={ssid} onChange={(e) => setSsid(e.target.value)} /></Field>
              <Field label="Password"><input className="lw-input" value={pass} onChange={(e) => setPass(e.target.value)} /></Field>
              <Field label="Security"><select className="lw-input" value={sec} onChange={(e) => setSec(e.target.value)}><option>WPA</option><option>WEP</option><option value="nopass">None</option></select></Field>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Foreground"><input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></Field>
            <Field label="Background"><input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></Field>
          </div>
          <Field label="Error correction"><select className="lw-input" value={ec} onChange={(e) => setEc(e.target.value as typeof ec)}><option value="L">Low (7%)</option><option value="M">Medium (15%)</option><option value="Q">Quartile (25%)</option><option value="H">High (30%)</option></select></Field>
          <Slider label="Export size" min={128} max={2048} step={32} value={size} onChange={setSize} unit="px" />
        </div>
        <div className="lw-panel flex flex-col items-center gap-4 p-5">
          <canvas ref={ref} className="max-w-full rounded-xl shadow-lg" />
          {err && <div className="text-sm text-rose-400">{err}</div>}
          <div className="flex gap-2"><Btn primary onClick={png}><Download size={15} /> PNG</Btn><Btn onClick={svg}><Download size={15} /> SVG</Btn></div>
        </div>
      </div>
    </div>
  );
}
