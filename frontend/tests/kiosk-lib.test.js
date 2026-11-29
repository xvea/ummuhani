import { describe, expect, it } from 'vitest'
import { alasanTidakTersedia, buatKunciKiosk, jadwalUtama, statusPoli, teksDokterKartu } from '@/lib/kiosk'

const pagi = { namadokter: 'dr. Pagi', hadir: true, jam_mulai: '08:00', jam_selesai: '12:00' }
const sore = { namadokter: 'dr. Sore', hadir: true, jam_mulai: '14:00', jam_selesai: '17:00' }
const absen = { namadokter: 'dr. Absen', hadir: false, jam_mulai: '08:00', jam_selesai: '12:00' }
const tutup = (dokter) => ({ aktifonline: 0, penuh: false, dokter })

describe('Logika Kiosk', () => {
  it('kunci permintaan unik, berawalan kiosk-, dan lolos aturan Backend', () => {
    const a = buatKunciKiosk()
    const b = buatKunciKiosk()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9-]{8,64}$/)
    expect(a.startsWith('kiosk-')).toBe(true)
  })

  it('status poli: tutup, penuh, atau buka', () => {
    expect(statusPoli({ aktifonline: 0, penuh: true })).toBe('tutup')
    expect(statusPoli({ aktifonline: 1, penuh: true })).toBe('penuh')
    expect(statusPoli({ aktifonline: true, penuh: false })).toBe('buka')
  })

  it('alasan poli tutup mengikuti jadwal dokter hari ini', () => {
    expect(alasanTidakTersedia(tutup([]), '10:00').singkat).toBe('Tidak ada jadwal praktek hari ini')
    expect(alasanTidakTersedia(tutup([absen]), '10:00').singkat).toBe('Dokter berhalangan hadir')
    expect(alasanTidakTersedia(tutup([sore]), '10:00').singkat).toBe('Praktek buka pukul 14:00 WIB')
    expect(alasanTidakTersedia(tutup([pagi]), '13:00').singkat).toBe('Praktek hari ini sudah selesai')
    expect(alasanTidakTersedia(tutup([pagi]), '10:00').kode).toBe('tutup')
    expect(alasanTidakTersedia({ aktifonline: 1, penuh: true, dokter: [pagi] }, '10:00').kode).toBe('penuh')
  })

  it('jadwal utama: dokter hadir yang masih/akan praktik didahulukan', () => {
    expect(jadwalUtama({ dokter: [pagi, sore] }, '13:00')).toBe(sore)
    expect(jadwalUtama({ dokter: [absen, pagi] }, '09:00')).toBe(pagi)
    expect(jadwalUtama({ dokter: [absen] }, '09:00')).toBe(absen)
    expect(jadwalUtama({ dokter: [] }, '09:00')).toBeNull()
  })

  it('teks dokter di kartu: nama, jam, dan jumlah dokter lain yang hadir', () => {
    expect(teksDokterKartu({ dokter: [pagi] }, '09:00')).toEqual({ nama: 'dr. Pagi', jam: '08:00–12:00' })
    expect(teksDokterKartu({ dokter: [pagi, sore, absen] }, '09:00')).toEqual({ nama: 'dr. Pagi +1 dokter', jam: '08:00–12:00' })
    expect(teksDokterKartu({ dokter: [absen] }, '09:00')).toBeNull()
  })
})
