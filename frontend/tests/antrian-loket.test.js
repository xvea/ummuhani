import { describe, expect, it } from 'vitest'
import { bisaDipanggilLangsung, gabungAntrian, keteranganDilewati, milikLoketIni, pesanAksi } from '@/lib/antrian-loket'

const siti = { login: 'siti.loket1', loket: 1 }

describe('Aturan tampilan Panel Loket', () => {
  it('antrian milik loket ini: dari nomor loket yang sama, atau dipanggil petugas ini', () => {
    expect(milikLoketIni({ loket: 1, petugas: 'lain' }, siti)).toBe(true)
    expect(milikLoketIni({ loket: 5, petugas: 'siti.loket1' }, siti)).toBe(true)
    expect(milikLoketIni({ loket: 2, petugas: 'dewi.loket2' }, siti)).toBe(false)
    expect(milikLoketIni({ loket: 1 }, null)).toBe(false)
    expect(milikLoketIni({ loket: null, petugas: null }, { login: 'x', loket: null })).toBe(false)
  })

  it('panggil langsung hanya untuk nomor Dilewati atau yang kembali menunggu setelah dilewati', () => {
    expect(bisaDipanggilLangsung({ status_pendaftaran: 'skipped' })).toBe(true)
    expect(bisaDipanggilLangsung({ status_pendaftaran: 'waiting', jumlah_lewati: 1 })).toBe(true)
    expect(bisaDipanggilLangsung({ status_pendaftaran: 'waiting', jumlah_lewati: 0 })).toBe(false)
    expect(bisaDipanggilLangsung({ status_pendaftaran: 'cancelled', jumlah_lewati: 2 })).toBe(false)
    expect(bisaDipanggilLangsung({ status_pendaftaran: 'done', jumlah_lewati: 1 })).toBe(false)
  })

  it('antrian yang berubah digabung ke daftar tanpa menghapus data lama', () => {
    const daftar = [{ tiketreg: 'A-001', status_pendaftaran: 'waiting', pasien: { nama: 'Budi' } }]
    const hasil = gabungAntrian(daftar, { tiketreg: 'A-001', status_pendaftaran: 'called' })
    expect(hasil[0]).toEqual({ tiketreg: 'A-001', status_pendaftaran: 'called', pasien: { nama: 'Budi' } })
    expect(gabungAntrian(daftar, { tiketreg: 'A-002' })).toHaveLength(2)
    expect(gabungAntrian(daftar, null)).toBe(daftar)
  })

  it('pesan berhasil memakai kalimat SRS', () => {
    expect(pesanAksi('recall', { tiketreg: 'A-001', jumlah_panggil: 3 }).judul).toBe('Berhasil dipanggil ulang')
    expect(pesanAksi('skip', { tiketreg: 'A-001', status_pendaftaran: 'skipped', kembali_dalam: 3 }).judul).toBe('Antrian berhasil dilewati')
    expect(pesanAksi('done', { tiketreg: 'A-001' }).judul).toBe('Selesai')
    expect(pesanAksi('skip', { tiketreg: 'A-001', status_pendaftaran: 'skipped' }).detail).toContain('beberapa pasien lain')
    expect(pesanAksi('lain', {})).toBeNull()
  })

  it('keterangan kartu nomor yang dilewati', () => {
    expect(keteranganDilewati({ status_pendaftaran: 'skipped', kembali_dalam: 2 })).toBe('Kembali setelah 2 pasien')
    expect(keteranganDilewati({ status_pendaftaran: 'skipped', kembali_dalam: 0 })).toBe('Segera kembali ke antrean')
    expect(keteranganDilewati({ status_pendaftaran: 'skipped' })).toBe('Bisa dipanggil kembali')
    expect(keteranganDilewati({ status_pendaftaran: 'waiting', jumlah_lewati: 1 })).toBe('Kembali dari dilewati')
    expect(keteranganDilewati({ status_pendaftaran: 'cancelled', jumlah_lewati: 2 })).toBe('Batal · dilewati 2×')
  })
})
