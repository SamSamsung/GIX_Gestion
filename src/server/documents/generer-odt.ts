import "server-only";
import { deflateRawSync } from "node:zlib";
import type { DocumentModele } from "@/lib/documents/types";

function xmlEscape(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function paragraphesXml(texte: string, styleName: string): string {
  const lignes = (texte || "—").replaceAll("\r\n", "\n").split("\n");
  return lignes
    .map((l) => `<text:p text:style-name="${styleName}">${xmlEscape(l)}</text:p>`)
    .join("");
}

// --- CRC32 + Assembleur ZIP minimal conforme ODF (.odt) -----------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function construireZip(entries: { name: string; data: Uint8Array; compress: boolean }[]): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, "utf-8");
    const raw = Buffer.from(e.data);
    const payload = e.compress ? deflateRawSync(raw) : raw;
    const method = e.compress ? 8 : 0;
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    locals.push(local, payload);
    centrals.push(central);
    offset += local.length + payload.length;
  }

  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...locals, centralDir, eocd]));
}

/**
 * Génère un document OpenDocument Text (.odt) compatible LibreOffice Writer.
 */
export function genererOdt(doc: DocumentModele): Uint8Array {
  const mimetype = "application/vnd.oasis.opendocument.text";

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(doc.titre)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>GIX Gestion ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.14cm"/>
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="10pt" fo:color="#1e293b"/>
    </style:default-style>
    <style:style style:name="TitleBanner" style:family="paragraph">
      <style:paragraph-properties fo:background-color="#1e3a5f" fo:padding="0.35cm" fo:margin-bottom="0.2cm"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="SubTitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.25cm"/>
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#475569"/>
    </style:style>
    <style:style style:name="SectionHeading" style:family="paragraph">
      <style:paragraph-properties fo:background-color="#e8eef7" fo:padding="0.14cm" fo:margin-top="0.35cm" fo:margin-bottom="0.18cm" fo:border-left="0.1cm solid #1e3a5f"/>
      <style:text-properties fo:font-size="11.5pt" fo:font-weight="bold" fo:color="#1e3a5f"/>
    </style:style>
    <style:style style:name="FieldLabel" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.12cm" fo:margin-bottom="0.03cm"/>
      <style:text-properties fo:font-size="9.5pt" fo:font-weight="bold" fo:color="#334155"/>
    </style:style>
    <style:style style:name="Body" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="Callout" style:family="paragraph">
      <style:paragraph-properties fo:background-color="#fef2f2" fo:border="0.04cm solid #dc2626" fo:padding="0.25cm" fo:margin-bottom="0.25cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#991b1b"/>
    </style:style>
    <style:style style:name="TableHeader" style:family="paragraph">
      <style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="TableCell" style:family="paragraph">
      <style:text-properties fo:font-size="9pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="FooterNote" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.5cm" fo:border-top="0.02cm solid #cbd5e1" fo:padding-top="0.15cm"/>
      <style:text-properties fo:font-size="8.5pt" fo:color="#64748b"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1.8cm" fo:margin-bottom="1.8cm" fo:margin-left="1.8cm" fo:margin-right="1.8cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1"/>
  </office:master-styles>
</office:document-styles>`;

  const parts: string[] = [];
  parts.push(`<text:p text:style-name="TitleBanner">${xmlEscape(doc.titre)}</text:p>`);
  parts.push(
    `<text:p text:style-name="SubTitle">${xmlEscape(doc.sousTitre)} · Réf. ${xmlEscape(doc.reference)} · ${xmlEscape(doc.dateGeneration)}${doc.badgeStatut ? ` · Statut : ${xmlEscape(doc.badgeStatut)}` : ""}</text:p>`,
  );

  if (doc.avertissement) {
    parts.push(
      `<text:p text:style-name="Callout">${xmlEscape(doc.avertissement.titre)} — ${xmlEscape(doc.avertissement.texte)}</text:p>`,
    );
  }

  if (doc.metadonnees.length > 0) {
    parts.push(`<table:table table:name="Metadonnees" table:style-name="StdTable"><table:table-column/><table:table-column/>`);
    for (const m of doc.metadonnees) {
      parts.push(
        `<table:table-row><table:table-cell table:style-name="CellMeta"><text:p text:style-name="FieldLabel">${xmlEscape(m.label)}</text:p></table:table-cell><table:table-cell table:style-name="CellStd"><text:p text:style-name="Body">${xmlEscape(m.valeur)}</text:p></table:table-cell></table:table-row>`,
      );
    }
    parts.push(`</table:table>`);
  }

  for (const [si, sec] of doc.sections.entries()) {
    parts.push(`<text:p text:style-name="SectionHeading">${xmlEscape(sec.titre)}</text:p>`);
    for (const p of sec.paragraphes ?? []) {
      parts.push(paragraphesXml(p, "Body"));
    }
    for (const ch of sec.champs ?? []) {
      parts.push(`<text:p text:style-name="FieldLabel">${xmlEscape(ch.label)}</text:p>`);
      parts.push(paragraphesXml(ch.valeur, "Body"));
    }
    if (sec.tableau && sec.tableau.entetes.length > 0) {
      const cols = sec.tableau.entetes.map(() => `<table:table-column/>`).join("");
      const hdr = sec.tableau.entetes
        .map((h) => `<table:table-cell table:style-name="CellHdr"><text:p text:style-name="TableHeader">${xmlEscape(h)}</text:p></table:table-cell>`)
        .join("");
      const rows = sec.tableau.lignes
        .map(
          (r) =>
            `<table:table-row>${r
              .map(
                (c) => `<table:table-cell table:style-name="CellStd">${paragraphesXml(c, "TableCell")}</table:table-cell>`,
              )
              .join("")}</table:table-row>`,
        )
        .join("");
      parts.push(`<table:table table:name="Table_${si}" table:style-name="StdTable">${cols}<table:table-row>${hdr}</table:table-row>${rows}</table:table>`);
    }
  }

  parts.push(`<text:p text:style-name="FooterNote">${xmlEscape(doc.piedDePage)}</text:p>`);

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="StdTable" style:family="table">
      <style:table-properties table:align="margins" fo:margin-bottom="0.25cm"/>
    </style:style>
    <style:style style:name="CellHdr" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#1e3a5f" fo:border="0.02cm solid #cbd5e1" fo:padding="0.12cm"/>
    </style:style>
    <style:style style:name="CellMeta" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#f1f5f9" fo:border="0.02cm solid #cbd5e1" fo:padding="0.12cm"/>
    </style:style>
    <style:style style:name="CellStd" style:family="table-cell">
      <style:table-cell-properties fo:border="0.02cm solid #cbd5e1" fo:padding="0.12cm"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      ${parts.join("\n      ")}
    </office:text>
  </office:body>
</office:document-content>`;

  const enc = new TextEncoder();
  return construireZip([
    // Exigence ODF : "mimetype" en toute première entrée et NON compressée.
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
  ]);
}
