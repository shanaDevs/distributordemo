/**
 * xlsxWriter.js
 * Zero-dependency XLSX generator using Node.js built-in zlib.
 * Produces a valid .xlsx (Office Open XML) file as a Buffer.
 *
 * Usage:
 *   const { buildXlsx } = require('./xlsxWriter');
 *   const buf = buildXlsx([
 *     { name: 'Sheet1', rows: [['Header1','Header2'], ['val1', 42]] }
 *   ]);
 *   res.send(buf);
 */

const zlib = require('zlib');

// ── CRC-32 ──────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c;
    }
    return t;
})();

function crc32(buf) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

// ── ZIP builder ─────────────────────────────────────────────────────────────

function writeUInt16LE(val) {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(val, 0);
    return b;
}
function writeUInt32LE(val) {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(val >>> 0, 0);
    return b;
}

/**
 * Build a local file header + compressed data entry.
 * Returns { entry: Buffer, offset: number, crc, compressedSize, uncompressedSize }.
 */
function deflateEntry(name, content) {
    const nameBytes = Buffer.from(name, 'utf8');
    const rawBytes = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compressed = zlib.deflateRawSync(rawBytes, { level: 6 });
    const crc = crc32(rawBytes);

    const header = Buffer.concat([
        Buffer.from([0x50, 0x4B, 0x03, 0x04]), // signature
        writeUInt16LE(20),                       // version needed
        writeUInt16LE(0),                        // flags
        writeUInt16LE(8),                        // compression (deflate)
        writeUInt16LE(0), writeUInt16LE(0),      // mod time/date
        writeUInt32LE(crc),
        writeUInt32LE(compressed.length),
        writeUInt32LE(rawBytes.length),
        writeUInt16LE(nameBytes.length),
        writeUInt16LE(0),                        // extra field len
        nameBytes,
    ]);

    return {
        entry: Buffer.concat([header, compressed]),
        crc,
        compressedSize: compressed.length,
        uncompressedSize: rawBytes.length,
        nameBytes,
    };
}

function buildZip(files) {
    // files: [{ name, content }]
    const entries = [];
    const centralDirs = [];
    let offset = 0;

    for (const file of files) {
        const { entry, crc, compressedSize, uncompressedSize, nameBytes } = deflateEntry(file.name, file.content);

        // Central directory entry
        const cd = Buffer.concat([
            Buffer.from([0x50, 0x4B, 0x01, 0x02]),  // signature
            writeUInt16LE(20),                        // version made by
            writeUInt16LE(20),                        // version needed
            writeUInt16LE(0),                         // flags
            writeUInt16LE(8),                         // compression
            writeUInt16LE(0), writeUInt16LE(0),       // mod time/date
            writeUInt32LE(crc),
            writeUInt32LE(compressedSize),
            writeUInt32LE(uncompressedSize),
            writeUInt16LE(nameBytes.length),
            writeUInt16LE(0),                         // extra len
            writeUInt16LE(0),                         // comment len
            writeUInt16LE(0),                         // disk start
            writeUInt16LE(0),                         // internal attrs
            writeUInt32LE(0),                         // external attrs
            writeUInt32LE(offset),                    // local header offset
            nameBytes,
        ]);

        entries.push(entry);
        centralDirs.push(cd);
        offset += entry.length;
    }

    const centralDirBuf = Buffer.concat(centralDirs);
    const cdSize = centralDirBuf.length;
    const cdOffset = offset;

    const eocd = Buffer.concat([
        Buffer.from([0x50, 0x4B, 0x05, 0x06]),  // signature
        writeUInt16LE(0),                         // disk number
        writeUInt16LE(0),                         // disk with cd
        writeUInt16LE(files.length),              // entries on disk
        writeUInt16LE(files.length),              // total entries
        writeUInt32LE(cdSize),
        writeUInt32LE(cdOffset),
        writeUInt16LE(0),                         // comment length
    ]);

    return Buffer.concat([...entries, centralDirBuf, eocd]);
}

// ── XML helpers ─────────────────────────────────────────────────────────────

function escXml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * Determine if a value should be stored as a number in Excel.
 */
function isNumeric(v) {
    if (v === null || v === undefined || v === '') return false;
    if (typeof v === 'number') return true;
    const s = String(v).replace(/,/g, '').trim();
    return !isNaN(s) && s !== '';
}

// ── XLSX builder ─────────────────────────────────────────────────────────────

/**
 * Build an XLSX Buffer from sheet definitions.
 * @param {Array<{name: string, rows: Array<Array<any>>, headerRows?: number}>} sheets
 *   - name: sheet tab name
 *   - rows: 2D array of cell values
 *   - headerRows: number of rows to bold (default 1)
 * @returns {Buffer} xlsx binary
 */
function buildXlsx(sheets) {
    // Collect all unique string values for shared strings table
    const strings = [];
    const stringIndex = new Map();

    function getStringIndex(s) {
        const str = String(s ?? '');
        if (!stringIndex.has(str)) {
            stringIndex.set(str, strings.length);
            strings.push(str);
        }
        return stringIndex.get(str);
    }

    // Build worksheet XML for each sheet
    const sheetXmls = sheets.map((sheet, sheetIdx) => {
        const headerRows = sheet.headerRows ?? 1;
        const rows = sheet.rows ?? [];

        const rowXml = rows.map((row, rIdx) => {
            const isHeader = rIdx < headerRows;
            // Style index: 1 = bold+bg for header, 0 = normal, 2 = number
            const cells = (row ?? []).map((val, cIdx) => {
                const col = String.fromCharCode(65 + cIdx); // A, B, C...
                const ref = `${col}${rIdx + 1}`;
                
                if (val === null || val === undefined || val === '') {
                    return `<c r="${ref}"/>`;
                }
                
                const styleIdx = isHeader ? 1 : 0;
                
                if (!isHeader && isNumeric(val)) {
                    const num = parseFloat(String(val).replace(/,/g, ''));
                    return `<c r="${ref}" s="${styleIdx}"><v>${num}</v></c>`;
                } else {
                    // Inline string (safe, avoids shared string complexity issues)
                    return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t>${escXml(val)}</t></is></c>`;
                }
            }).join('');
            
            return `<row r="${rIdx + 1}">${cells}</row>`;
        }).join('');

        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXml}</sheetData>
</worksheet>`;
    });

    // Styles XML
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A5F"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

    // Workbook XML
    const sheetRefs = sheets.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 2}"/>`).join('');
    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetRefs}</sheets>
</workbook>`;

    // Workbook relationships
    const sheetRels = sheets.map((s, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
    const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${sheetRels}
</Relationships>`;

    // [Content_Types].xml
    const sheetContentTypes = sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetContentTypes}
</Types>`;

    // _rels/.rels
    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    // Build ZIP
    const files = [
        { name: '[Content_Types].xml', content: contentTypesXml },
        { name: '_rels/.rels', content: rootRelsXml },
        { name: 'xl/workbook.xml', content: workbookXml },
        { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
        { name: 'xl/styles.xml', content: stylesXml },
        ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, content: sheetXmls[i] })),
    ];

    return buildZip(files);
}

module.exports = { buildXlsx };
