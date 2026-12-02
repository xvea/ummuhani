import { describe, expect, it } from 'vitest'
import {
  bisaUbahKehadiran,
  kuotaHari,
  ringkasanKehadiran,
  saringDokter,
  statusKehadiran,
  tulisanHariPraktik,
  tulisanJam,
} from '@/lib/jadwal-dokter'

const j = (hari, mulai = '08:00', selesai = '12:00', kuota = 10) => ({ hari, jam_mulai: mulai, jam_selesai: selesai, kuota })

describe('jadwal-dokter', () => {
  it('hari praktik ditulis rentang bila berurutan, daftar bila tidak', () => {
    expect(tulisanHariPraktik({ jadwal: [j(1), j(2), j(3)] })).toBe('Senin – Rabu')
    expect(tulisanHariPraktik({ jadwal: [j(1), j(3), j(4)] })).toBe('Senin, Rabu, Kamis')
    expect(tulisanHariPraktik({ jadwal: [j(6), j(7)] })).toBe('Sabtu, Minggu')
    expect(tulisanHariPraktik({ jadwal: [] })).toBe('Belum ada jadwal')
  })

  it('dua sesi sehari: jam digabung urut, kuota dijumlah; kuota kosong = tanpa batas', () => {
    const d = { jadwal: [j(3, '13:00', '15:00', 5), j(3, '08:00', '10:00', 10)] }
    expect(tulisanJam([...d.jadwal].sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai)))).toBe('08:00 – 10:00, 13:00 – 15:00 WIB')
    expect(kuotaHari(d, 3)).toBe(15)
    expect(kuotaHari({ jadwal: [j(3, '08:00', '10:00', null)] }, 3)).toBeNull()
    expect(kuotaHari(d, 1)).toBeNull()
  })

  it('status kehadiran dan siapa yang boleh diubah', () => {
    expect(statusKehadiran({ aktif: false, praktik_hari_ini: true })).toBe('nonaktif')
    expect(statusKehadiran({ aktif: true, praktik_hari_ini: false })).toBe('tidak_praktik')
    expect(statusKehadiran({ aktif: true, praktik_hari_ini: true, hadir: false })).toBe('tidak_hadir')
    expect(bisaUbahKehadiran({ aktif: true, praktik_hari_ini: true, hadir: false })).toBe(true)
    expect(bisaUbahKehadiran({ aktif: true, praktik_hari_ini: false, hadir: true })).toBe(false)
  })

  it('saring: dokter praktik hari ini di atas, filter status, cari kode dokter', () => {
    const daftar = [
      { kodedokter: 'D3', namadokter: 'C', poli: 'A', aktif: false, jadwal: [j(3)] },
      { kodedokter: 'D2', namadokter: 'B', poli: 'A', aktif: true, praktik_hari_ini: false, jadwal: [j(2)] },
      { kodedokter: 'D1', namadokter: 'A', poli: 'B', aktif: true, praktik_hari_ini: true, hadir: false, jadwal: [j(3)] },
    ]
    expect(saringDokter(daftar).map((d) => d.kodedokter)).toEqual(['D1', 'D2', 'D3'])
    expect(saringDokter(daftar, { hari: 'Rabu' }).map((d) => d.kodedokter)).toEqual(['D1', 'D3'])
    expect(saringDokter(daftar, { status: 'tidak_hadir' }).map((d) => d.kodedokter)).toEqual(['D1'])
    expect(saringDokter(daftar, { cari: 'd2' }).map((d) => d.kodedokter)).toEqual(['D2'])
    expect(ringkasanKehadiran(daftar)).toEqual({ praktikHariIni: 1, hadir: 0, tidakHadir: 1 })
  })
})
