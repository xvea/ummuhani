import { describe, expect, it } from 'vitest'
import { formatDurasi, rataSelisih, ringkasanHariIni, statusPoli, tiketTerbaru, volumePerPoli } from '@/lib/admin-dashboard'
import { bodyJadwal, bodyPoli, galatDariBackend, geserUrutan, periksaDokter, periksaJadwal, periksaPoli, POLI_KOSONG, saringPoli } from '@/lib/manajemen-poli'

const t = (menit) => `2026-12-02T01:${String(menit).padStart(2, '0')}:00.000Z`
const r = (noindex, poli, status, task = {}, extra = {}) => ({ noindex, poli, status_pendaftaran: status, task, tiketreg: `${poli[0]}-${noindex}`, ...extra })

describe('admin-dashboard', () => {
  const rows = [
    r(1, 'UMUM', 'done', { task1: t(0), task2: t(10), task3: t(14) }),
    r(2, 'UMUM', 'called', { task1: t(2), task2: t(6) }, { loket: 2, waktu_dipanggil: t(6) }),
    r(3, 'UMUM', 'waiting', { task1: t(3) }),
    r(4, 'ANAK', 'skipped', { task1: t(4) }),
    r(5, 'ANAK', 'cancelled', { task1: t(5) }),
  ]

  it('ringkasan: jumlah per status, persen, rata tunggu task1→task2 dan layanan task2→task3', () => {
    const s = ringkasanHariIni(rows)
    expect(s).toMatchObject({ total: 5, selesai: 1, menunggu: 1, dilayani: 1, dilewati: 1, batal: 1, persenSelesai: 20, persenDilewatiBatal: 40 })
    expect(s.rataTunggu).toBe(420) // (10 + 4) / 2 menit
    expect(s.rataLayanan).toBe(240)
    expect(ringkasanHariIni([]).rataTunggu).toBeNull()
  })

  it('durasi ditulis manusiawi', () => {
    expect(formatDurasi(null)).toBe('–')
    expect(formatDurasi(45)).toBe('45 detik')
    expect(formatDurasi(420)).toBe('7 menit')
    expect(formatDurasi(3900)).toBe('1 jam 5 menit')
    expect(rataSelisih([{ task: { task1: t(5), task2: t(1) } }], 'task1', 'task2')).toBeNull()
  })

  it('volume per poli: poli buka tanpa tiket ikut tampil, terbanyak di atas', () => {
    const polies = [
      { kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1 },
      { kode_poli: 'ANAK', poli: 'Poli Anak', aktifonline: 0 },
      { kode_poli: 'MATA', poli: 'Poli Mata', aktifonline: 1 },
    ]
    const v = volumePerPoli(rows, polies)
    expect(v.map((x) => [x.kode_poli, x.total])).toEqual([['UMUM', 3], ['ANAK', 2], ['MATA', 0]])
    expect(v[1].dilewatiBatal).toBe(2)
  })

  it('status poli: nomor dilayani terbaru + loket, menunggu, dokter hadir yang praktik hari ini', () => {
    const polies = [{ kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1 }, { kode_poli: 'ANAK', poli: 'Poli Anak', aktifonline: 0 }]
    const dokter = [
      { kode_poli: 'UMUM', namadokter: 'dr. A', aktif: true, hadir: true, praktik_hari_ini: true },
      { kode_poli: 'UMUM', namadokter: 'dr. B', aktif: true, hadir: false, praktik_hari_ini: true },
      { kode_poli: 'UMUM', namadokter: 'dr. C', aktif: true, hadir: true, praktik_hari_ini: false },
    ]
    expect(statusPoli(rows, polies, dokter)).toEqual([{ kode_poli: 'UMUM', nama: 'Poli Umum', nomor: 'U-2', loket: 2, menunggu: 1, dokter: ['dr. A'] }])
    expect(tiketTerbaru(rows).map((x) => x.noindex)).toEqual([5, 4, 3, 2, 1])
  })
})

describe('manajemen-poli', () => {
  it('periksa poli: wajib, panjang, huruf antrian, kuota; kode hanya saat tambah', () => {
    expect(periksaPoli({ ...POLI_KOSONG })).toMatchObject({ kode_poli: expect.any(String), poli: expect.any(String) })
    const g = periksaPoli({ ...POLI_KOSONG, kode_poli: 'GI GI', poli: 'Gigi', huruf_antrian: '1A', kuota: '0' })
    expect(Object.keys(g).sort()).toEqual(['huruf_antrian', 'kode_poli', 'kuota'])
    expect(periksaPoli({ ...POLI_KOSONG, kode_poli: 'x'.repeat(30), poli: 'Gigi' }, { baru: false })).toEqual({})
  })

  it('body poli: kode & huruf besar, kosong → null', () => {
    expect(bodyPoli({ ...POLI_KOSONG, kode_poli: ' gigi ', poli: ' Poli Gigi ', huruf_antrian: 'g', kuota: '25' })).toEqual({
      kode_poli: 'GIGI', poli: 'Poli Gigi', huruf_antrian: 'G', deskripsi: null, lokasi: null, kuota: 25, ikon: null,
    })
  })

  it('periksa dokter dan jadwal', () => {
    expect(Object.keys(periksaDokter({ namadokter: ' ', spesialisasi: 'x'.repeat(31), kode_poli: '' })).sort()).toEqual(['kode_poli', 'namadokter', 'spesialisasi'])
    expect(periksaJadwal({ hari: '3', jam_mulai: '10:00', jam_selesai: '09:00', kuota: '' })).toEqual({ jam_selesai: 'Jam selesai harus setelah jam mulai' })
    expect(periksaJadwal({ hari: '0', jam_mulai: '8:00', jam_selesai: '12:00', kuota: '1000' })).toMatchObject({ hari: expect.any(String), jam_mulai: expect.any(String), kuota: expect.any(String) })
    expect(bodyJadwal({ hari: '2', jam_mulai: '08:00', jam_selesai: '12:00', kuota: '' })).toEqual({ hari: 2, jam_mulai: '08:00', jam_selesai: '12:00', kuota: null })
  })

  it('galat Backend per isian: pesan poli huruf kecil diberi label', () => {
    const err = { response: { data: { message: 'Data poli tidak valid', details: { fields: { kuota: 'harus bilangan bulat', huruf_antrian: 'sudah dipakai' } } } } }
    expect(galatDariBackend(err, { kuota: 'Kuota', huruf_antrian: 'Huruf antrian' })).toEqual({
      pesan: 'Data poli tidak valid',
      isian: { kuota: 'Kuota harus bilangan bulat', huruf_antrian: 'Huruf antrian sudah dipakai' },
    })
    expect(galatDariBackend({ response: { data: { message: 'Jadwal bertabrakan', details: { field: 'jam_mulai' } } } }).isian).toEqual({ jam_mulai: 'Jadwal bertabrakan' })
    expect(galatDariBackend(new Error('Network Error')).pesan).toMatch(/tidak dapat dihubungi/)
  })

  it('geser urutan dan saring poli', () => {
    const p = [{ kode_poli: 'A' }, { kode_poli: 'B' }, { kode_poli: 'C' }]
    expect(geserUrutan(p, 'B', -1)).toEqual(['B', 'A', 'C'])
    expect(geserUrutan(p, 'C', 1)).toBeNull()
    expect(saringPoli([{ kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1 }, { kode_poli: 'MATA', poli: 'Poli Mata', aktifonline: 0 }], { status: 'tutup' }).map((x) => x.kode_poli)).toEqual(['MATA'])
  })
})
