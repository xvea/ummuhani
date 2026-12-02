// Ekspor tabel ke file yang bisa dibuka Excel: CSV (UTF-8 + BOM) dan Excel .xlsx asli.
// File .xlsx disusun sendiri (ZIP tanpa kompresi + XML lembar kerja) agar tidak perlu paket tambahan,
// dan selalu terbuka rapi per kolom di Excel ber-setelan bahasa mana pun (CSV berkoma bisa terbaca
// satu kolom di Excel ber-setelan Indonesia yang memakai titik koma).

// Teks yang diawali = + - @ bisa dibaca Excel sebagai rumus (contoh nama "=1+1"): diberi tanda petik di depan.
function amankanRumus(teks) {
  return /^[=+\-@\t\r]/.test(teks) ? `'${teks}` : teks
}

function teksSel(nilai) {
  if (nilai === null || nilai === undefined) return ''
  return String(nilai)
}

// `kolom` = [{ judul, ambil(baris) }]; setiap nilai dikutip agar koma, titik koma, dan baris baru aman.
export function susunCsv(kolom, baris) {
  const sel = (nilai) => {
    const teks = amankanRumus(teksSel(nilai))
    return `"${teks.replaceAll('"', '""')}"`
  }
  const isi = [kolom.map((k) => sel(k.judul)).join(','), ...baris.map((b) => kolom.map((k) => sel(k.ambil(b))).join(','))]
  // BOM agar Excel membaca huruf UTF-8 dengan benar; CRLF agar baris rapi di Windows.
  return `﻿${isi.join('\r\n')}\r\n`
}

// ---------- XLSX ----------

const TABEL_CRC = (() => {
  const tabel = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    tabel[n] = c >>> 0
  }
  return tabel
})()

export function crc32(data) {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = TABEL_CRC[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// ZIP tanpa kompresi (metode "store") – cukup untuk file .xlsx kecil sampai sedang.
export function susunZip(berkas) {
  const enc = new TextEncoder()
  const bagian = []
  const pusat = []
  let posisi = 0
  for (const { nama, isi } of berkas) {
    const namaByte = enc.encode(nama)
    const data = typeof isi === 'string' ? enc.encode(isi) : isi
    const crc = crc32(data)
    const lokal = new DataView(new ArrayBuffer(30))
    lokal.setUint32(0, 0x04034b50, true)
    lokal.setUint16(4, 20, true)
    lokal.setUint16(6, 0x0800, true) // nama berkas UTF-8
    lokal.setUint16(8, 0, true)
    lokal.setUint16(10, 0, true)
    lokal.setUint16(12, 0x21, true) // 1 Jan 1980
    lokal.setUint32(14, crc, true)
    lokal.setUint32(18, data.length, true)
    lokal.setUint32(22, data.length, true)
    lokal.setUint16(26, namaByte.length, true)
    lokal.setUint16(28, 0, true)
    bagian.push(new Uint8Array(lokal.buffer), namaByte, data)

    const sentral = new DataView(new ArrayBuffer(46))
    sentral.setUint32(0, 0x02014b50, true)
    sentral.setUint16(4, 20, true)
    sentral.setUint16(6, 20, true)
    sentral.setUint16(8, 0x0800, true)
    sentral.setUint16(10, 0, true)
    sentral.setUint16(12, 0, true)
    sentral.setUint16(14, 0x21, true)
    sentral.setUint32(16, crc, true)
    sentral.setUint32(20, data.length, true)
    sentral.setUint32(24, data.length, true)
    sentral.setUint16(28, namaByte.length, true)
    sentral.setUint32(42, posisi, true)
    pusat.push(new Uint8Array(sentral.buffer), namaByte)
    posisi += 30 + namaByte.length + data.length
  }
  const besarPusat = pusat.reduce((n, b) => n + b.length, 0)
  const akhir = new DataView(new ArrayBuffer(22))
  akhir.setUint32(0, 0x06054b50, true)
  akhir.setUint16(8, berkas.length, true)
  akhir.setUint16(10, berkas.length, true)
  akhir.setUint32(12, besarPusat, true)
  akhir.setUint32(16, posisi, true)
  const semua = [...bagian, ...pusat, new Uint8Array(akhir.buffer)]
  const hasil = new Uint8Array(semua.reduce((n, b) => n + b.length, 0))
  let i = 0
  for (const b of semua) {
    hasil.set(b, i)
    i += b.length
  }
  return hasil
}

function xml(teks) {
  return teks
    // Karakter kontrol tidak boleh ada di XML (file akan dianggap rusak oleh Excel).
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function namaKolom(indeks) {
  let nama = ''
  let n = indeks + 1
  while (n > 0) {
    const sisa = (n - 1) % 26
    nama = String.fromCharCode(65 + sisa) + nama
    n = Math.floor((n - 1) / 26)
  }
  return nama
}

function selXml(ref, nilai, gaya) {
  const s = gaya ? ` s="${gaya}"` : ''
  if (typeof nilai === 'number' && Number.isFinite(nilai)) return `<c r="${ref}"${s}><v>${nilai}</v></c>`
  const teks = teksSel(nilai)
  if (!teks) return `<c r="${ref}"${s}/>`
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(teks)}</t></is></c>`
}

// Lembar kerja: baris judul (opsional), baris kepala kolom tebal, lalu isi. Angka tetap angka.
export function susunXlsx(kolom, baris, { judul = '', namaLembar = 'Data' } = {}) {
  const semuaBaris = []
  if (judul) semuaBaris.push({ sel: [judul], gaya: 1 })
  semuaBaris.push({ sel: kolom.map((k) => k.judul), gaya: 1 })
  for (const b of baris) semuaBaris.push({ sel: kolom.map((k) => k.ambil(b)), gaya: 0 })

  const lebar = kolom.map((k, i) => {
    const terpanjang = semuaBaris.reduce((max, r) => Math.max(max, teksSel(r.sel[i]).length), 0)
    return Math.min(60, Math.max(k.lebar || 8, terpanjang + 2))
  })
  const barisKepala = judul ? 2 : 1
  const isiBaris = semuaBaris
    .map((r, i) => {
      const nomor = i + 1
      return `<row r="${nomor}">${r.sel.map((nilai, j) => selXml(`${namaKolom(j)}${nomor}`, nilai, r.gaya)).join('')}</row>`
    })
    .join('')
  const lembar =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${barisKepala}" topLeftCell="A${barisKepala + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${isiBaris}</sheetData></worksheet>`

  const namaAman = xml(namaLembar.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Data')
  return susunZip([
    {
      nama: '[Content_Types].xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    },
    {
      nama: '_rels/.rels',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      nama: 'xl/workbook.xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${namaAman}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      nama: 'xl/_rels/workbook.xml.rels',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    },
    {
      nama: 'xl/styles.xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        '</styleSheet>',
    },
    { nama: 'xl/worksheets/sheet1.xml', isi: lembar },
  ])
}

export const JENIS_BERKAS = {
  csv: 'text/csv;charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

// Mengunduh isi (teks atau byte) sebagai file di browser.
export function unduhBerkas(isi, namaBerkas, jenis) {
  const blob = new Blob([isi], { type: jenis })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = namaBerkas
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Ekspor kolom + baris ke CSV atau XLSX lalu unduh.
export function eksporTabel({ format, kolom, baris, namaBerkas, judul, namaLembar }) {
  if (format === 'xlsx') {
    unduhBerkas(susunXlsx(kolom, baris, { judul, namaLembar }), `${namaBerkas}.xlsx`, JENIS_BERKAS.xlsx)
  } else {
    unduhBerkas(susunCsv(kolom, baris), `${namaBerkas}.csv`, JENIS_BERKAS.csv)
  }
}
