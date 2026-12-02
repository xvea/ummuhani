import { describe, expect, it } from 'vitest'
import {
  formatTanggalIndonesia,
  hitungUsia,
  samarkanNik,
  susunBuktiPendaftaran,
  waktuCetakWib,
} from '@/lib/bukti-pendaftaran'

const formDasar = {
  norm: '',
  nama: '  Budi Santoso ',
  nik: '3303011205800001',
  noBpjs: '0001234567891',
  tanggalLahir: '2005-02-02',
  telepon: '081234567890',
  alamat: 'Purbalingga',
  jenisPenjamin: 'BPJS',
  poli: 'UMUM',
  dokter: '',
  tanggalBerobat: '2026-11-29',
  keterangan: 'keluhan pribadi',
}

describe('Bukti Pendaftaran Rawat Jalan', () => {
  it('menghitung usia dalam tahun dan bulan', () => {
    expect(hitungUsia('2005-02-02', '2026-11-29')).toBe('21 Tahun 9 Bulan')
    expect(hitungUsia('', '2026-11-29')).toBe('-')
    expect(hitungUsia('2030-01-01', '2026-11-29')).toBe('-')
  })

  it('menulis tanggal dalam bahasa Indonesia', () => {
    expect(formatTanggalIndonesia('2026-11-29')).toBe('29 November 2026')
    expect(formatTanggalIndonesia('2026-01-05')).toBe('5 Januari 2026')
    expect(formatTanggalIndonesia('')).toBe('-')
  })

  it('menyamarkan bagian tengah NIK', () => {
    expect(samarkanNik('3303011205800001')).toBe('330301******0001')
    expect(samarkanNik('')).toBe('-')
  })

  it('menulis waktu cetak dalam WIB', () => {
    expect(waktuCetakWib(new Date('2026-11-29T13:21:00Z'))).toBe('29 November 2026, 20:21 WIB')
  })

  it('menyusun isi bukti dari formulir tanpa keterangan keluhan', () => {
    const bukti = susunBuktiPendaftaran({
      form: formDasar,
      poli: { kode_poli: 'UMUM', poli: 'Poli Umum', lokasi: 'Gedung A Lt. 1' },
      tiket: { tiketreg: 'A-004', kodebooking: 'BK-1' },
      loket: 'Loket 01',
      petugas: 'Siti Rahmawati, A.Md.RMIK',
      pasienBaru: true,
      tanggalHariIni: '2026-11-29',
      waktu: new Date('2026-11-29T13:21:00Z'),
    })
    expect(bukti).toMatchObject({
      nomorAntrian: 'A-004',
      norm: 'Pasien baru',
      nama: 'Budi Santoso',
      nik: '330301******0001',
      usia: '21 Tahun 9 Bulan',
      penjamin: 'BPJS Kesehatan',
      noBpjs: '0001234567891',
      namaPoli: 'Poli Umum',
      lokasiPoli: 'Gedung A Lt. 1',
      dokter: 'Dokter jaga poliklinik',
      tanggalBerobat: '29 November 2026',
    })
    expect(JSON.stringify(bukti)).not.toMatch(/keluhan pribadi/)
  })

  it('pasien Umum tidak mencetak No. BPJS', () => {
    const bukti = susunBuktiPendaftaran({ form: { ...formDasar, jenisPenjamin: 'Umum', norm: '000001' }, tanggalHariIni: '2026-11-29' })
    expect(bukti.penjamin).toBe('Umum')
    expect(bukti.noBpjs).toBe('')
    expect(bukti.norm).toBe('000001')
  })
})
