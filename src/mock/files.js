// Makes and reads the files the app downloads and uploads: Excel, CSV and PDF

// Changes text to bytes
const enc = new TextEncoder();
// Makes text safe inside an XML file
const xml = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

let crcTable;
// Checksum that every file in a zip needs
function crc32(bytes) {
  crcTable ||= Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// An .xlsx file is a zip of XML files
function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = enc.encode(text), title = enc.encode(name);
    const head = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0], [4, 0], [6, 0], [8, 33]].forEach(([at, v]) => head.setUint16(at, v, true));
    head.setUint32(10, crc32(data), true);
    head.setUint32(14, data.length, true);
    head.setUint32(18, data.length, true);
    head.setUint16(22, title.length, true);
    const h = new Uint8Array(head.buffer);
    parts.push(new Uint8Array([80, 75, 3, 4]), h, title, data);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    central.push(new Uint8Array([80, 75, 1, 2, 20, 0]), h, new Uint8Array(tail.buffer).slice(0, 14), title);
    offset += 30 + title.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// Column number to Excel letters: 0 is A, 26 is AA
const column = (i) => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : "") + String.fromCharCode(65 + (i % 26));

// rows: a list of lists; the first one is the header
export function makeXlsx(rows, sheet = "Sheet1") {
  const cells = rows
    .map((row, r) => `<row r="${r + 1}">${row.map((v, c) => (typeof v === "number" ? `<c r="${column(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${column(c)}${r + 1}" t="inlineStr"${r ? "" : ' s="1"'}><is><t xml:space="preserve">${xml(v)}</t></is></c>`)).join("")}</row>`)
    .join("");
  const widths = rows[0].map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="${Math.min(60, Math.max(12, ...rows.slice(0, 50).map((r) => String(r[c] ?? "").length + 2)))}" customWidth="1"/>`).join("");
  const top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return zip([
    ["[Content_Types].xml", `${top}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`],
    ["_rels/.rels", `${top}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${top}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${xml(sheet).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${top}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${top}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${top}<worksheet xmlns="${main}"><cols>${widths}</cols><sheetData>${cells}</sheetData></worksheet>`],
  ]);
}

// Opens a zip file and returns its XML files
async function unzip(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), files = {};
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.slice(at + 46, at + 46 + nameLen));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = new Blob([bytes.slice(start, start + size)]);
    if (/\.xml$/.test(name)) files[name] = await new Response(method ? data.stream().pipeThrough(new DecompressionStream("deflate-raw")) : data).text();
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

// Splits CSV text into rows and cells, also inside quotes
function parseCsv(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = rows[rows.length - 1];
    if (quoted && c === '"' && text[i + 1] === '"') row[row.length - 1] += text[++i];
    else if (c === '"') quoted = !quoted;
    else if (!quoted && c === ",") row.push("");
    else if (!quoted && c === "\n") rows.push([""]);
    else if (c !== "\r" || quoted) row[row.length - 1] += c;
  }
  return rows;
}

// "Full name *" becomes "fullname"
const key = (h) => String(h || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");

// Reads the first sheet as [{ row, values: { fullname: "..." } }]
export async function readSheet(file) {
  let grid = [];
  if (file.name.toLowerCase().endsWith(".csv")) grid = parseCsv((await file.text()).replace(/^\ufeff/, ""));
  else {
    const files = await unzip(await file.arrayBuffer());
    const parse = (t) => new DOMParser().parseFromString(t, "application/xml");
    const textOf = (el) => [...el.getElementsByTagName("t")].map((t) => t.textContent).join("");
    const strings = files["xl/sharedStrings.xml"] ? [...parse(files["xl/sharedStrings.xml"]).getElementsByTagName("si")].map(textOf) : [];
    const sheet = files["xl/worksheets/sheet1.xml"] || files[Object.keys(files).filter((n) => /worksheets\/.+\.xml$/.test(n)).sort()[0]];
    for (const r of parse(sheet).getElementsByTagName("row")) {
      const row = [];
      for (const c of r.getElementsByTagName("c")) {
        const letters = c.getAttribute("r").replace(/\d/g, "");
        const i = [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
        const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
        row[i] = c.getAttribute("t") === "s" ? strings[Number(v)] : c.getAttribute("t") === "inlineStr" ? textOf(c) : v;
      }
      grid[Number(r.getAttribute("r")) - 1] = row;
    }
  }
  const headers = Array.from(grid[0] || [], key);
  return Array.from(grid)
    .map((cells, i) => ({ row: i + 1, values: Object.fromEntries(headers.map((h, c) => [h, String(cells?.[c] ?? "").trim()]).filter(([h]) => h)) }))
    .slice(1)
    .filter((r) => Object.values(r.values).some(Boolean));
}

// A one-page PDF, used for the sample submissions
export function makePdf(lines) {
  const text = lines.map((l, i) => `BT /F1 ${i ? 12 : 18} Tf 60 ${760 - i * 28} Td (${String(l).replace(/[^\x20-\x7e]/g, " ").replace(/[\\()]/g, "\\$&")}) Tj ET`).join("\n");
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>", `<</Length ${text.length}>>stream\n${text}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let pdf = "%PDF-1.4\n";
  const at = objects.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

// Turns a picture into text, so it can be saved with the user
export const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

// Tells the browser what to call a downloaded file
export const download = (blob, fileName) => ({ blob, fileName });
