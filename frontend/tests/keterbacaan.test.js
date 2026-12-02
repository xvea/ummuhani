import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Keterbacaan (SRS 3.3, pengguna lansia): ukuran huruf terkecil di seluruh tampilan adalah text-xs (12 px).
// Lembar cetak (ukuran pt/mm) dan Display TV (ukuran clamp mengikuti layar) tidak termasuk.
function semuaBerkas(folder) {
  return readdirSync(folder).flatMap((nama) => {
    const jalur = join(folder, nama)
    return statSync(jalur).isDirectory() ? semuaBerkas(jalur) : /\.(jsx?|css)$/.test(nama) ? [jalur] : []
  })
}

describe('Keterbacaan huruf', () => {
  it('tidak ada kelas huruf di bawah 12 px (text-[10px], text-[11px], text-[0.6rem] ...)', () => {
    const pelanggaran = semuaBerkas('src').flatMap((berkas) =>
      [...readFileSync(berkas, 'utf8').matchAll(/text-\[(\d+(?:\.\d+)?)(px|rem)\]/g)]
        .filter(([, angka, satuan]) => (satuan === 'px' ? Number(angka) : Number(angka) * 16) < 12)
        .map(([kelas]) => `${berkas}: ${kelas}`)
    )
    expect(pelanggaran).toEqual([])
  })
})
