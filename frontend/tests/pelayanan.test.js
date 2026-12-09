import { describe, expect, it } from 'vitest'
import { formatMenitDetik, hitungRataPelayanan, targetPelayananDetik } from '@/lib/pelayanan'

const antrian = (status, task2, task3, waktuDipanggil) => ({
  status_pendaftaran: status,
  waktu_dipanggil: waktuDipanggil,
  task: { task1: '2026-11-29T01:00:00.000Z', task2, task3, task5: null },
})

describe('Rata pelayanan loket (F29, Keputusan 5)', () => {
  it('menghitung dari dipanggil ke loket (task2) sampai Selesai (task3), bukan task3 -> task5', () => {
    const hasil = hitungRataPelayanan([
      antrian('done', '2026-11-29T02:00:00.000Z', '2026-11-29T02:03:00.000Z'),
      antrian('done', '2026-11-29T02:10:00.000Z', '2026-11-29T02:15:00.000Z'),
    ])
    expect(hasil).toEqual({ detik: 240, label: '04:00', jumlah: 2 })
  })

  it('memakai waktu_dipanggil bila task2 belum tercatat', () => {
    const hasil = hitungRataPelayanan([antrian('done', null, '2026-11-29T02:02:30.000Z', '2026-11-29T02:00:00.000Z')])
    expect(hasil.label).toBe('02:30')
  })

  it('hanya antrian Selesai yang dihitung; yang masih dilayani, menunggu, atau dilewati tidak ikut', () => {
    const hasil = hitungRataPelayanan([
      antrian('called', '2026-11-29T02:00:00.000Z', null),
      antrian('waiting', null, null),
      antrian('skipped', '2026-11-29T02:00:00.000Z', null),
      antrian('done', '2026-11-29T03:00:00.000Z', '2026-11-29T03:01:00.000Z'),
    ])
    expect(hasil).toEqual({ detik: 60, label: '01:00', jumlah: 1 })
  })

  it('belum ada pasien selesai: tidak menampilkan angka palsu 00:00', () => {
    expect(hitungRataPelayanan([antrian('called', '2026-11-29T02:00:00.000Z', null)])).toEqual({
      detik: null,
      label: '--:--',
      jumlah: 0,
    })
    expect(hitungRataPelayanan()).toEqual({ detik: null, label: '--:--', jumlah: 0 })
  })

  it('target pelayanan bawaan 05:00 dan bisa diatur lewat NEXT_PUBLIC_TARGET_PELAYANAN_MENIT', () => {
    expect(targetPelayananDetik(undefined)).toBe(300)
    expect(targetPelayananDetik('7')).toBe(420)
    expect(targetPelayananDetik('bukan angka')).toBe(300)
    expect(targetPelayananDetik('0')).toBe(300)
    expect(formatMenitDetik(300)).toBe('05:00')
  })

  it('rata-rata dihitung dari waktu asli lalu dibulatkan sekali (data uji nyata Chat 7: 5,83 + 3,59 + 3,64 detik = 00:04)', () => {
    const selesai = (mulai, akhir) => ({ status_pendaftaran: 'done', task: { task2: mulai, task3: akhir } })
    const hasil = hitungRataPelayanan([
      selesai('2026-11-29T15:27:01.482Z', '2026-11-29T15:27:07.312Z'),
      selesai('2026-11-29T15:27:07.619Z', '2026-11-29T15:27:11.208Z'),
      selesai('2026-11-29T15:27:08.960Z', '2026-11-29T15:27:12.600Z'),
    ])
    expect(hasil).toEqual({ detik: 4, label: '00:04', jumlah: 3 })
  })
})
