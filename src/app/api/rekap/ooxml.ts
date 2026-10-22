// ─── Penulis .xlsx minimal dengan style sel (tanpa dependensi) ───
// xlsx@0.18.5 edisi komunitas mengabaikan style sel (fill/font/border),
// sehingga file ekspor rekap ditulis langsung sebagai paket OOXML:
// arsip ZIP metode "store" + XML yang valid. Hasilnya file .xlsx asli
// yang bisa dibuka Excel/LibreOffice/WPS.

export type GayaSel = "kepala" | "sesuai" | "kurang" | "lebih" | "total" | "biasa";

export interface SelEkspor {
  nilai: string | number;
  gaya?: GayaSel;
}

// ─── CRC32 ──────────────────────────────────────────────────────
const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABEL_CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ─── Arsip ZIP metode "store" (tanpa kompresi) ───────────────────
function buatZip(entri: { nama: string; data: Uint8Array }[]): Buffer {
  const enc = new TextEncoder();
  const lokal: Buffer[] = [];
  const sentral: Buffer[] = [];
  let offset = 0;

  for (const e of entri) {
    const nama = enc.encode(e.nama);
    const crc = crc32(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); // signature local header
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // nama file UTF-8
    lh.writeUInt16LE(0, 8); // metode: store
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0x21, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(e.data.length, 18);
    lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(nama.length, 26);
    lh.writeUInt16LE(0, 28);
    lokal.push(lh, Buffer.from(nama), Buffer.from(e.data));

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); // signature central header
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(0, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0x21, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(e.data.length, 20);
    ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(nama.length, 28);
    ch.writeUInt32LE(offset, 42);
    sentral.push(ch, Buffer.from(nama));

    offset += 30 + nama.length + e.data.length;
  }

  const awalSentral = offset;
  const bufSentral = Buffer.concat(sentral);
  const akhir = Buffer.alloc(22);
  akhir.writeUInt32LE(0x06054b50, 0); // end of central directory
  akhir.writeUInt16LE(entri.length, 8);
  akhir.writeUInt16LE(entri.length, 10);
  akhir.writeUInt32LE(bufSentral.length, 12);
  akhir.writeUInt32LE(awalSentral, 16);
  return Buffer.concat([...lokal, bufSentral, akhir]);
}

// ─── XML ─────────────────────────────────────────────────────────
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hurufKolom(i: number): string {
  let s = "";
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

// Indeks xf: 0 biasa, 1 kepala, 2 sesuai, 3 kurang, 4 lebih, 5 total
const XF: Record<GayaSel, number> = {
  biasa: 0,
  kepala: 1,
  sesuai: 2,
  kurang: 3,
  lebih: 4,
  total: 5,
};

function stylesXml(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="3">` +
    `<font><sz val="11"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="11"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="7">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFCE4E4"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="2">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border><left style="thin"><color rgb="FFB0B0B0"/></left>` +
    `<right style="thin"><color rgb="FFB0B0B0"/></right>` +
    `<top style="thin"><color rgb="FFB0B0B0"/></top>` +
    `<bottom style="thin"><color rgb="FFB0B0B0"/></bottom><diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="6">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0"/>` +
    `<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0"/>` +
    `<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0"/>` +
    `<xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0"/>` +
    `</cellXfs>` +
    `</styleSheet>`
  );
}

const CONTENT_TYPES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
  `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
  `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
  `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>` +
  `</Types>`;

const RELS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
  `</Relationships>`;

const WORKBOOK =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
  `<sheets><sheet name="Rekap" sheetId="1" r:id="rId1"/></sheets>` +
  `</workbook>`;

const WORKBOOK_RELS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
  `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
  `</Relationships>`;

// ─── Bangun file ─────────────────────────────────────────────────
export function bangunXlsx(
  judul: string[],
  baris: SelEkspor[][],
  lebarKolom?: number[],
): Buffer {
  const enc = new TextEncoder();

  // Kumpulkan shared strings.
  const indeksString = new Map<string, number>();
  const daftarString: string[] = [];
  let totalString = 0;
  const idxStr = (s: string): number => {
    totalString++;
    let i = indeksString.get(s);
    if (i === undefined) {
      i = daftarString.length;
      indeksString.set(s, i);
      daftarString.push(s);
    }
    return i;
  };

  const semuaBaris: { sel: SelEkspor[]; gayaBaris: GayaSel }[] = [
    { sel: judul.map((j) => ({ nilai: j })), gayaBaris: "kepala" },
    ...baris.map((sel) => ({ sel, gayaBaris: "biasa" as GayaSel })),
  ];

  let xmlBaris = "";
  semuaBaris.forEach((barisData, r) => {
    const nomor = r + 1;
    let xmlSel = "";
    barisData.sel.forEach((sel, c) => {
      const ref = `${hurufKolom(c)}${nomor}`;
      const gaya = XF[sel.gaya ?? barisData.gayaBaris];
      if (typeof sel.nilai === "number") {
        xmlSel += `<c r="${ref}" s="${gaya}"><v>${sel.nilai}</v></c>`;
      } else {
        xmlSel += `<c r="${ref}" t="s" s="${gaya}"><v>${idxStr(sel.nilai)}</v></c>`;
      }
    });
    xmlBaris += `<row r="${nomor}">${xmlSel}</row>`;
  });

  const jumlahKolom = judul.length;
  const xmlKolom = lebarKolom
    ? `<cols>${lebarKolom
        .slice(0, jumlahKolom)
        .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
        .join("")}</cols>`
    : "";

  const sheet =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<dimension ref="A1:${hurufKolom(jumlahKolom - 1)}${semuaBaris.length}"/>` +
    `<sheetViews><sheetView workbookViewId="0"/></sheetViews>` +
    xmlKolom +
    `<sheetData>${xmlBaris}</sheetData>` +
    `</worksheet>`;

  const sharedStrings =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${totalString}" uniqueCount="${daftarString.length}">` +
    daftarString.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("") +
    `</sst>`;

  return buatZip([
    { nama: "[Content_Types].xml", data: enc.encode(CONTENT_TYPES) },
    { nama: "_rels/.rels", data: enc.encode(RELS) },
    { nama: "xl/workbook.xml", data: enc.encode(WORKBOOK) },
    { nama: "xl/_rels/workbook.xml.rels", data: enc.encode(WORKBOOK_RELS) },
    { nama: "xl/styles.xml", data: enc.encode(stylesXml()) },
    { nama: "xl/worksheets/sheet1.xml", data: enc.encode(sheet) },
    { nama: "xl/sharedStrings.xml", data: enc.encode(sharedStrings) },
  ]);
}
