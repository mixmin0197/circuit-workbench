// 在 Node 里用仓库自带的 PDF.js（docs/vendor）读取手写的矢量 PDF，走和网页一样的 tracePage 流程。
// PDF.js 5.x 默认面向浏览器和较新的 Node，这里补上 Node 20/22 缺的几个全局函数；只读几何和文字，不渲染。
import path from 'node:path';
import {fileURLToPath} from 'node:url';

globalThis.DOMMatrix ??= class DOMMatrix { constructor(m = [1, 0, 0, 1, 0, 0]) { [this.a, this.b, this.c, this.d, this.e, this.f] = m; } };
globalThis.Path2D ??= class Path2D {};
globalThis.ImageData ??= class ImageData {};
if (!Promise.try) Promise.try = (f, ...a) => new Promise(r => r(f(...a)));
const bytes = u => Buffer.from(u.buffer, u.byteOffset, u.byteLength);
if (!Uint8Array.prototype.toHex) Uint8Array.prototype.toHex = function () { return bytes(this).toString('hex'); };
if (!Uint8Array.prototype.toBase64) Uint8Array.prototype.toBase64 = function () { return bytes(this).toString('base64'); };
if (!Uint8Array.fromBase64) Uint8Array.fromBase64 = s => new Uint8Array(Buffer.from(s, 'base64'));
if (!Uint8Array.fromHex) Uint8Array.fromHex = s => new Uint8Array(Buffer.from(s, 'hex'));
if (!Map.prototype.getOrInsertComputed) Map.prototype.getOrInsertComputed = function (k, f) { if (!this.has(k)) this.set(k, f(k)); return this.get(k); };
if (!Map.prototype.getOrInsert) Map.prototype.getOrInsert = function (k, v) { if (!this.has(k)) this.set(k, v); return this.get(k); };

const vendor = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'vendor');
// PDF.js 提示 Node 应使用 legacy 构建；网站只带了现代构建，这条提示不影响读取几何，静音即可。
const quiet = fn => (...a) => { if (!String(a[0]).includes('legacy')) fn(...a); };
const [log, warn] = [console.log, console.warn];
console.log = quiet(log); console.warn = quiet(warn);
const pdfjs = await import('../../docs/vendor/pdf.min.mjs');
console.log = log; console.warn = warn;
pdfjs.GlobalWorkerOptions.workerSrc = path.join(vendor, 'pdf.worker.min.mjs');
const {tracePage} = await import('../../docs/vector-trace.js');

export {pdfjs};

// 手写一页 PDF：content 是 PDF 内容流（m/l/S 画线，BT…ET 写字），坐标原点在左下角。
export function makePdf(content, {width = 842, height = 595} = {}) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}

export const text = (x, y, s, size = 6) => `BT /F1 ${size} Tf ${x} ${y} Td (${s}) Tj ET`;

export async function openPdf(data) {
  return pdfjs.getDocument({data, isEvalSupported: false, standardFontDataUrl: path.join(vendor, 'standard_fonts') + path.sep}).promise;
}

export async function tracePdf(content, options = {}) {
  const doc = await openPdf(makePdf(content, options.page));
  try {
    return await tracePage(await doc.getPage(1), pdfjs.OPS, options.trace || {});
  } finally {
    await doc.destroy();
  }
}

// 识别结果的摘要：元件、端子、连接、候选位号和提示。坐标保留，方便看出识别框是否漂移。
export function traceDigest(r) {
  const circuit = r.pageCircuit || r.partialCircuit;
  return {
    counts: {segments: r.segments.length, nets: r.nets.length, candidates: r.candidates.length, devices: r.devices.length, cables: (r.cables || []).length, unmatchedSymbols: (r.unmatchedSymbols || []).length},
    devices: r.devices.map(d => ({id: d.id, type: d.type, tag: d.tag, ref: d.ref, box: d.box, ports: (d.ports || []).map(p => ({id: p.id, label: p.label, x: p.x, y: p.y})), evidence: d.evidence})),
    candidates: r.candidates.map(c => ({code: c.code, kind: c.kind, x: c.x, y: c.y})),
    circuit: circuit && {
      partial: !!circuit.partial,
      connections: (circuit.connections || []).map(c => ({from: c.from, to: c.to, confirmed: c.confirmed, evidence: c.evidence})),
    },
    labelAudit: r.labelAudit,
    warnings: r.warnings,
  };
}
