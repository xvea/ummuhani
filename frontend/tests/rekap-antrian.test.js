import { describe, expect, it } from 'vitest'
import { jamWib, susunRekapAntrian } from '@/lib/rekap-antrian'

describe('Rekap Antrian Pendaftaran Hari Ini', () => {
  it('menulis jam dalam WIB', () => {
    expect(jamWib('2026-11-29T01:15:00.000Z')).toBe('08:15')
    expect(jamWib(null)).toBe('-')
    expect(jamWib('bukan-waktu')).toBe('-')
  })

  it('menyusun ringkasan dan baris urut jam ambil tiket', () => {
    const rekap = susunRekapAntrian({
      antrian: [
        { tiketreg: 'B-001', poli: 'ANAK', jenisantrian: 'UMUM', status_pendaftaran: 'waiting', jamdatang: '09:00:00' },
        {
          tiketreg: 'A-001',
          poliRef: { poli: 'Poli Umum' },
          jenisantrian: 'BPJS',
          status_pendaftaran: 'done',
          jamdatang: '08:00:00',
          pasien: { nama: 'Budi' },
          task: { task2: '2026-11-29T01:10:00.000Z', task3: '2026-11-29T01:13:00.000Z' },
        },
        { tiketreg: 'A-002', status_pendaftaran: 'skipped', jamdatang: '08:30:00', waktu_dipanggil: '2026-11-29T01:40:00.000Z' },
      ],
      loket: 'Loket 01',
      petugas: 'Siti',
      waktu: new Date('2026-11-29T05:00:00Z'),
    })
    expect(rekap.ringkasan).toEqual({ total: 3, menunggu: 1, dilayani: 0, selesai: 1, dilewati: 1, rataPelayanan: '03:00' })
    expect(rekap.waktuCetak).toBe('29 November 2026, 12:00 WIB')
    expect(rekap.baris.map((b) => b.nomor)).toEqual(['A-001', 'A-002', 'B-001'])
    expect(rekap.baris[0]).toMatchObject({ no: 1, jenis: 'BPJS', poli: 'Poli Umum', pasien: 'Budi', status: 'Selesai', jamTiket: '08:00', jamDipanggil: '08:10', jamSelesai: '08:13', lama: '03:00' })
    expect(rekap.baris[1]).toMatchObject({ status: 'Dilewati', jamDipanggil: '08:40', jamSelesai: '-', lama: '-' })
    expect(rekap.baris[2]).toMatchObject({ jenis: 'Umum', poli: 'ANAK', pasien: '-', jamDipanggil: '-' })
  })
})
