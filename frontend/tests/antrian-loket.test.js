import { describe, expect, it } from 'vitest'
import {
  BATAS_KARTU_LOKET,
  bisaDipanggilLangsung,
  gabungAntrian,
  keteranganDilewati,
  milikLoketIni,
  pesanAksi,
  susunDaftarLoket,
} from '@/lib/antrian-loket'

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

describe('Daftar 12 kartu Panel Loket', () => {
  const q = (tiketreg, status, noindex, extra = {}) => ({ tiketreg, status_pendaftaran: status, noindex, ...extra })

  it('urutan: dilayani (loket ini dulu), menunggu sesuai urutan panggil, dilewati, lalu selesai/batal terbaru', () => {
    const daftar = [
      q('A-001', 'done', 1, { task: { task3: '2026-11-30T01:00:00Z' } }),
      q('A-002', 'done', 2, { task: { task3: '2026-11-30T02:00:00Z' } }),
      q('A-003', 'skipped', 3),
      q('A-004', 'called', 4, { loket: 2 }),
      q('A-005', 'called', 5, { loket: 1 }),
      q('A-006', 'waiting', 7),
      q('A-007', 'waiting', 6),
      q('A-008', 'cancelled', 8, { waktu_dilewati: '2026-11-30T03:00:00Z' }),
    ]
    const { tampil, jumlahCocok } = susunDaftarLoket(daftar, { user: { loket: 1 } })
    expect(tampil.map((x) => x.tiketreg)).toEqual(['A-005', 'A-004', 'A-007', 'A-006', 'A-003', 'A-002', 'A-001', 'A-008'])
    expect(jumlahCocok).toBe(8)
  })

  it('paling banyak 12 kartu; nomor selesai tidak menggeser yang perlu tindakan', () => {
    const daftar = [
      ...Array.from({ length: 10 }, (_, i) => q(`A-${String(i + 1).padStart(3, '0')}`, 'done', i + 1)),
      ...Array.from({ length: 14 }, (_, i) => q(`B-${String(i + 1).padStart(3, '0')}`, 'waiting', i + 11)),
    ]
    const { tampil, jumlahCocok } = susunDaftarLoket(daftar)
    expect(BATAS_KARTU_LOKET).toBe(12)
    expect(tampil).toHaveLength(12)
    expect(tampil.every((x) => x.status_pendaftaran === 'waiting')).toBe(true)
    expect(jumlahCocok).toBe(24)
  })

  it('filter status dan pencarian tetap bisa menemukan nomor di luar 12 kartu', () => {
    const daftar = Array.from({ length: 20 }, (_, i) => q(`A-${String(i + 1).padStart(3, '0')}`, i < 18 ? 'waiting' : 'done', i + 1))
    expect(susunDaftarLoket(daftar, { cari: 'a-018' }).tampil.map((x) => x.tiketreg)).toEqual(['A-018'])
    const selesai = susunDaftarLoket(daftar, { statusFilter: 'done' })
    expect(selesai.tampil.map((x) => x.tiketreg).sort()).toEqual(['A-019', 'A-020'])
    expect(selesai.jumlahCocok).toBe(2)
  })

  it('nomor yang dilewati tetap terlihat walaupun pasien menunggu lebih dari 12', () => {
    const daftar = [
      q('A-001', 'called', 1, { loket: 1 }),
      q('A-002', 'skipped', 2),
      q('A-003', 'skipped', 3),
      ...Array.from({ length: 20 }, (_, i) => q(`B-${String(i + 1).padStart(3, '0')}`, 'waiting', i + 10)),
    ]
    const { tampil } = susunDaftarLoket(daftar, { user: { loket: 1 } })
    expect(tampil).toHaveLength(12)
    expect(tampil.map((x) => x.tiketreg)).toEqual(['A-001', ...Array.from({ length: 9 }, (_, i) => `B-${String(i + 1).padStart(3, '0')}`), 'A-002', 'A-003'])
  })

  it('banyak nomor dilewati: tetap ada minimal 4 kartu pasien menunggu', () => {
    const daftar = [
      ...Array.from({ length: 15 }, (_, i) => q(`A-${String(i + 1).padStart(3, '0')}`, 'skipped', i + 1)),
      ...Array.from({ length: 10 }, (_, i) => q(`B-${String(i + 1).padStart(3, '0')}`, 'waiting', i + 20)),
    ]
    const { tampil } = susunDaftarLoket(daftar)
    expect(tampil).toHaveLength(12)
    expect(tampil.filter((x) => x.status_pendaftaran === 'waiting')).toHaveLength(4)
    expect(tampil.filter((x) => x.status_pendaftaran === 'skipped')).toHaveLength(8)
  })
})
