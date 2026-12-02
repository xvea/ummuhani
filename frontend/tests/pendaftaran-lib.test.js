import { describe, expect, it } from 'vitest'
import {
  isianPendaftaran,
  kunciTiket,
  labelDokter,
  penjaminDariTiket,
  pesanKesalahan,
  tiketDilayaniLoket,
} from '@/lib/pendaftaran'

// Fungsi bantu halaman Pendaftaran Pasien (Chat 8, Keputusan 20 dan F45).

const siti = { login: 'siti.loket1', loket: 1 }
const tiket = (tiketreg, extra = {}) => ({
  tiketreg,
  kodebooking: `20261202${tiketreg}`,
  status_pendaftaran: 'called',
  loket: 1,
  petugas: 'siti.loket1',
  waktu_dipanggil: '2026-12-02T01:00:00.000Z',
  ...extra,
})

describe('tiketDilayaniLoket', () => {
  it('hanya mengambil tiket yang dipanggil loket ini, bukan tiket pertama dari loket lain (F45)', () => {
    const rows = [tiket('B001', { loket: 2, petugas: 'dewi.loket2' }), tiket('A002')]
    expect(tiketDilayaniLoket(rows, siti).tiketreg).toBe('A002')
  })

  it('mengembalikan null bila loket ini belum memanggil pasien', () => {
    expect(tiketDilayaniLoket([tiket('B001', { loket: 2, petugas: 'dewi.loket2' })], siti)).toBeNull()
    expect(tiketDilayaniLoket([], siti)).toBeNull()
    expect(tiketDilayaniLoket(null, siti)).toBeNull()
    expect(tiketDilayaniLoket([tiket('A001')], null)).toBeNull()
  })

  it('mengabaikan tiket loket ini yang sudah selesai atau batal', () => {
    const rows = [tiket('A001', { status_pendaftaran: 'done' }), tiket('A002', { status_pendaftaran: 'cancelled' })]
    expect(tiketDilayaniLoket(rows, siti)).toBeNull()
  })

  it('mengenali tiket yang dipanggil petugas ini sebelum nomor loketnya dipindah Admin', () => {
    expect(tiketDilayaniLoket([tiket('A003', { loket: 4 })], siti).tiketreg).toBe('A003')
  })

  it('bila ada lebih dari satu, memilih panggilan terbaru', () => {
    const rows = [tiket('A001'), tiket('A004', { waktu_dipanggil: '2026-12-02T02:00:00.000Z' })]
    expect(tiketDilayaniLoket(rows, siti).tiketreg).toBe('A004')
  })
})

describe('kunciTiket dan penjaminDariTiket', () => {
  it('memakai kodebooking sebagai penanda tiket', () => {
    expect(kunciTiket(tiket('A001'))).toBe('20261202A001')
    expect(kunciTiket({ tiketreg: 'A001', tanggalberobat: '2026-12-02' })).toBe('A001|2026-12-02')
    expect(kunciTiket(null)).toBeNull()
  })

  it('penjamin awal mengikuti tiket Kiosk', () => {
    expect(penjaminDariTiket({ jenisantrian: 'UMUM' })).toBe('Umum')
    expect(penjaminDariTiket({ jenisantrian: 'umum' })).toBe('Umum')
    expect(penjaminDariTiket({ jenisantrian: 'BPJS' })).toBe('BPJS')
    expect(penjaminDariTiket(null)).toBe('BPJS')
  })
})

describe('labelDokter', () => {
  it('menampilkan nama dan jam praktik, dua jadwal digabung', () => {
    const dokter = {
      namadokter: 'dr. Rahmat',
      hadir: true,
      jadwal: [
        { jam_mulai: '08:00', jam_selesai: '12:00' },
        { jam_mulai: '16:00', jam_selesai: '19:00' },
      ],
    }
    expect(labelDokter(dokter)).toBe('dr. Rahmat — 08:00–12:00, 16:00–19:00')
  })

  it('menandai dokter yang tidak hadir', () => {
    expect(labelDokter({ namadokter: 'dr. Sari', hadir: false, jadwal: [] })).toBe('dr. Sari (tidak hadir)')
    expect(labelDokter(null)).toBe('')
  })
})

describe('isianPendaftaran', () => {
  const form = {
    norm: '000003',
    nama: 'Budi',
    nik: '3303010101900001',
    noBpjs: '0001234567891',
    tanggalLahir: '1990-01-01',
    jenisKelamin: 'L',
    telepon: '081234567890',
    alamat: 'Purbalingga',
    jenisPenjamin: 'BPJS',
    dokter: 'DOK-1',
    keterangan: 'Batuk',
  }

  it('Pasien Lama mengirim No. RM; penjamin BPJS mengirim No. BPJS', () => {
    expect(isianPendaftaran(form, 'lama')).toEqual({
      pasien: {
        mode: 'lama',
        norm: '000003',
        nama: 'Budi',
        nik: '3303010101900001',
        no_bpjs: '0001234567891',
        tgllahir: '1990-01-01',
        jenis_kelamin: 'L',
        telp: '081234567890',
        alamat: 'Purbalingga',
      },
      jenisantrian: 'BPJS',
      dokter: 'DOK-1',
      keterangan: 'Batuk',
    })
  })

  it('Pasien Baru tidak mengirim No. RM; pasien Umum tidak mengirim No. BPJS; dokter kosong = dokter jaga', () => {
    const isi = isianPendaftaran({ ...form, jenisPenjamin: 'Umum', dokter: '' }, 'baru')
    expect(isi.pasien.mode).toBe('baru')
    expect(isi.pasien.norm).toBe('')
    expect(isi.pasien.no_bpjs).toBe('')
    expect(isi.jenisantrian).toBe('UMUM')
    expect(isi.dokter).toBe('')
  })
})

describe('pesanKesalahan', () => {
  it('pesan utama dari Backend dan isian lain yang juga salah', () => {
    const err = {
      response: {
        status: 400,
        data: { message: 'NIK wajib diisi', details: { fields: { nik: 'NIK wajib diisi', telp: 'Nomor telepon wajib diisi' } } },
      },
    }
    expect(pesanKesalahan(err)).toEqual({ pesan: 'NIK wajib diisi', rincian: ['Nomor telepon wajib diisi'] })
  })

  it('server tidak terhubung dan pesan kosong', () => {
    expect(pesanKesalahan(new Error('Network Error')).pesan).toMatch(/Server tidak dapat dihubungi/)
    expect(pesanKesalahan({ response: { status: 500, data: {} } })).toEqual({
      pesan: 'Gagal menyimpan pendaftaran pasien.',
      rincian: [],
    })
  })
})

describe('identitas pasien (Langkah 4)', () => {
  it('isianDariPasien mengisi seluruh data dan IDENTITAS_KOSONG mengosongkannya', async () => {
    const { isianDariPasien, IDENTITAS_KOSONG } = await import('@/lib/pendaftaran')
    const pasien = {
      norm: '000003', nama: 'Budi', nik: '3303010101800003', no_bpjs: null,
      tgllahir: '1980-01-01', jenis_kelamin: 'L', telp: '0812', alamat: 'Purbalingga',
    }
    expect(isianDariPasien(pasien)).toEqual({
      norm: '000003', nama: 'Budi', nik: '3303010101800003', noBpjs: '',
      tanggalLahir: '1980-01-01', jenisKelamin: 'L', telepon: '0812', alamat: 'Purbalingga',
    })
    expect(Object.keys(IDENTITAS_KOSONG).sort()).toEqual(Object.keys(isianDariPasien(pasien)).sort())
    expect(Object.values(IDENTITAS_KOSONG).every((v) => v === '')).toBe(true)
    expect(isianDariPasien(null)).toEqual({ ...IDENTITAS_KOSONG })
  })

  it('nikLengkap dan pemilikIdentitas', async () => {
    const { nikLengkap, pemilikIdentitas } = await import('@/lib/pendaftaran')
    expect(nikLengkap('3303 0101-0180.0003')).toBe('3303010101800003')
    expect(nikLengkap('330301010180000')).toBeNull()
    expect(nikLengkap('33030101018000031')).toBeNull()
    const galat = (status, details) => ({ response: { status, data: { details } } })
    expect(pemilikIdentitas(galat(409, { field: 'nik', norm: '000003' }))).toEqual({ norm: '000003', field: 'nik' })
    expect(pemilikIdentitas(galat(409, { field: 'no_bpjs', norm: '000001' }))).toEqual({ norm: '000001', field: 'no_bpjs' })
    expect(pemilikIdentitas(galat(409, { field: 'dokter' }))).toBeNull()
    expect(pemilikIdentitas(galat(400, { field: 'nik', norm: '000003' }))).toBeNull()
    expect(pemilikIdentitas(new Error('x'))).toBeNull()
  })
})
