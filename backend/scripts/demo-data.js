// Data demo untuk presentasi ke klien, mengikuti desain Figma (Kiosk 2, Jadwal Dokter, Manajemen Pegawai).
// Nama dan jumlah poli yang sebenarnya diatur Admin RS lewat Manajemen Poli.
// Menjalankan seed ulang akan mengembalikan data demo ke kondisi awal. Jangan jalankan di database RS.
import { hashPassword } from '../src/utils/password.js';

// Hari: 1 = Senin ... 7 = Minggu
const SENIN_JUMAT = [1, 2, 3, 4, 5];
const SENIN_SABTU = [1, 2, 3, 4, 5, 6];

export const DEMO_POLI = [
  { kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'A', urutan: 1, aktifonline: 1, kuota: 60, lokasi: 'Lantai 1, Ruang 101', deskripsi: 'Pemeriksaan & konsultasi kesehatan umum' },
  { kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2, aktifonline: 1, kuota: 50, lokasi: 'Lantai 1, Ruang 102', deskripsi: 'Kesehatan anak & imunisasi tumbuh kembang' },
  { kode_poli: 'OBGYN', poli: 'Poli Kandungan (Obgyn)', huruf_antrian: 'C', urutan: 3, aktifonline: 1, kuota: 45, lokasi: 'Lantai 1, Ruang 103', deskripsi: 'Pemeriksaan kehamilan, USG 4D' },
  { kode_poli: 'INTERNA', poli: 'Poli Penyakit Dalam', huruf_antrian: 'D', urutan: 4, aktifonline: 1, kuota: 60, lokasi: 'Lantai 2, Ruang 201', deskripsi: 'Konsultasi organ dalam, diabetes, hipertensi' },
  { kode_poli: 'MATA', poli: 'Poli Mata', huruf_antrian: 'E', urutan: 5, aktifonline: 0, kuota: 45, lokasi: 'Lantai 2, Ruang 202', deskripsi: 'Pemeriksaan penglihatan & kacamata' },
  { kode_poli: 'BEDAH', poli: 'Poli Bedah Umum', huruf_antrian: 'F', urutan: 6, aktifonline: 0, kuota: 30, lokasi: 'Lantai 2, Ruang 203', deskripsi: 'Konsultasi & tindakan bedah umum' }
];

export const DEMO_DOKTER = [
  { kodedokter: 'DOK-001', namadokter: 'dr. Rahmat Hidayat', spesialisasi: 'Dokter Umum', kode_poli: 'UMUM', aktif: 1,
    jadwal: { hari: SENIN_SABTU, jam_mulai: '08:00', jam_selesai: '14:00', kuota: 40 } },
  { kodedokter: 'DOK-002', namadokter: 'dr. Nabila, Sp.A', spesialisasi: 'Spesialis Anak', kode_poli: 'ANAK', aktif: 1,
    jadwal: { hari: [1, 3, 4, 6], jam_mulai: '09:00', jam_selesai: '13:00', kuota: 25 } },
  { kodedokter: 'DOK-003', namadokter: 'dr. Anisa, Sp.OG', spesialisasi: 'Spesialis Kebidanan', kode_poli: 'OBGYN', aktif: 1,
    jadwal: { hari: [2, 4, 6], jam_mulai: '08:00', jam_selesai: '12:30', kuota: 30 } },
  { kodedokter: 'DOK-004', namadokter: 'dr. Farhan, Sp.PD', spesialisasi: 'Spesialis Penyakit Dalam', kode_poli: 'INTERNA', aktif: 1,
    jadwal: { hari: SENIN_JUMAT, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 30 } },
  { kodedokter: 'DOK-005', namadokter: 'dr. Hendra, Sp.M', spesialisasi: 'Spesialis Mata', kode_poli: 'MATA', aktif: 1,
    jadwal: { hari: [1, 4], jam_mulai: '14:00', jam_selesai: '17:00', kuota: 20 } },
  // Contoh dokter nonaktif (diatur Admin): tampil di Jadwal Dokter tanpa sakelar hadir.
  { kodedokter: 'DOK-006', namadokter: 'dr. Bambang, Sp.B', spesialisasi: 'Spesialis Bedah', kode_poli: 'BEDAH', aktif: 0,
    jadwal: { hari: [4, 5], jam_mulai: '08:00', jam_selesai: '15:00', kuota: 20 } }
];

// Loket melayani semua poli dalam satu antrean bersama (Keputusan 3), jadi petugas diberi semua poli demo.
const SEMUA_POLI = DEMO_POLI.map((poli) => poli.kode_poli).join(',');

export const DEMO_PETUGAS = [
  { login: 'siti.loket1', namalengkap: 'Siti Rahmawati, A.Md.RMIK', nip: '199408122019032001', loket: 1, aktif: 1 },
  { login: 'dewi.loket2', namalengkap: 'Dewi Lestari, S.Tr.Kes', nip: '199611242021012005', loket: 2, aktif: 1 },
  { login: 'budi.loket3', namalengkap: 'Budi Santoso, A.Md', nip: '199304192018021003', loket: 3, aktif: 1 },
  // Contoh akun nonaktif (Figma: cuti).
  { login: 'rina.loket4', namalengkap: 'Rina Marlina', nip: '199709032022032002', loket: 4, aktif: 0 }
];

// Contoh pasien lama untuk mencoba menu Pasien Lama di Pendaftaran (data fiktif, bukan pasien sungguhan).
// NIK mengikuti pola KTP: kode wilayah + tanggal lahir (perempuan +40) + nomor urut.
export const DEMO_PASIEN = [
  { norm: '000001', nama: 'Ahmad Sutrisno', nik: '3303011506780001', no_bpjs: '0001234567801', tgllahir: '1978-06-15',
    jenis_kelamin: 'L', telp: '081227340011', alamat: 'Jl. Jenderal Sudirman No. 12, Purbalingga Lor, Purbalingga' },
  { norm: '000002', nama: 'Siti Aminah', nik: '3303024203850002', no_bpjs: '0001234567802', tgllahir: '1985-03-02',
    jenis_kelamin: 'P', telp: '085726110022', alamat: 'Desa Kalimanah Wetan RT 02 RW 03, Kalimanah, Purbalingga' },
  { norm: '000003', nama: 'Budi Hartono', nik: '3303032010600003', no_bpjs: null, tgllahir: '1960-10-20',
    jenis_kelamin: 'L', telp: '082134560033', alamat: 'Jl. Ahmad Yani No. 45, Bancar, Purbalingga' },
  { norm: '000004', nama: 'Dewi Kartika Sari', nik: '3303046907920004', no_bpjs: '0001234567804', tgllahir: '1992-07-29',
    jenis_kelamin: 'P', telp: '087837220044', alamat: 'Perum Griya Abdi Praja Blok C-7, Kandanggampang, Purbalingga' },
  { norm: '000005', nama: 'Rizky Pratama', nik: '3303050402190005', no_bpjs: '0001234567805', tgllahir: '2019-02-04',
    jenis_kelamin: 'L', telp: '081390450055', alamat: 'Desa Bojongsari RT 01 RW 05, Bojongsari, Purbalingga' }
];

export async function seedDemoPoli(prisma) {
  const kodeDemo = DEMO_POLI.map((poli) => poli.kode_poli);
  const hurufDemo = DEMO_POLI.map((poli) => poli.huruf_antrian);
  await prisma.$transaction(async (tx) => {
    const bentrok = await tx.poli.findMany({
      where: { huruf_antrian: { in: hurufDemo }, kode_poli: { notIn: kodeDemo } },
      select: { kode_poli: true, huruf_antrian: true }
    });
    if (bentrok.length) {
      const daftar = bentrok.map((poli) => `${poli.kode_poli} (huruf ${poli.huruf_antrian})`).join(', ');
      throw new Error(`Huruf antrian demo sudah dipakai poli lain: ${daftar}. Ubah huruf atau hapus poli tersebut dulu.`);
    }
    // Huruf sementara supaya huruf antar poli demo bisa ditukar tanpa melanggar aturan unik.
    const ada = await tx.poli.findMany({ where: { kode_poli: { in: kodeDemo } }, select: { kode_poli: true } });
    for (const [index, poli] of ada.entries()) {
      await tx.poli.update({ where: { kode_poli: poli.kode_poli }, data: { huruf_antrian: `#${index + 1}` } });
    }
    for (const { kode_poli, ...data } of DEMO_POLI) {
      await tx.poli.upsert({ where: { kode_poli }, update: data, create: { kode_poli, ...data } });
    }
  });
}

export async function seedDemoDokter(prisma) {
  await prisma.$transaction(async (tx) => {
    for (const { jadwal, kodedokter, ...data } of DEMO_DOKTER) {
      // Seed ulang mengembalikan tanda tidak hadir harian.
      await tx.dokter.upsert({ where: { kodedokter }, update: { ...data, tidak_hadir_tanggal: null }, create: { kodedokter, ...data } });
      await tx.jadwalDokter.deleteMany({ where: { kodedokter } });
      await tx.jadwalDokter.createMany({
        data: jadwal.hari.map((hari) => ({
          kodedokter, hari, jam_mulai: jadwal.jam_mulai, jam_selesai: jadwal.jam_selesai, kuota: jadwal.kuota
        }))
      });
    }
  });
}

export async function seedDemoPetugas(prisma, passwordPlain) {
  const password = await hashPassword(passwordPlain);
  for (const { login, ...data } of DEMO_PETUGAS) {
    const values = { ...data, password, grupuser: 'petugas', poli: SEMUA_POLI, token: null };
    await prisma.user.upsert({ where: { login }, update: values, create: { login, ...values } });
  }
}

export async function seedDemoPasien(prisma) {
  for (const { norm, tgllahir, ...data } of DEMO_PASIEN) {
    const values = { ...data, tgllahir: new Date(`${tgllahir}T00:00:00Z`) };
    await prisma.pasien.upsert({ where: { norm }, update: values, create: { norm, ...values } });
  }
}
