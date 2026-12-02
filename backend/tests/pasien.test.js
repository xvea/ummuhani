import test from 'node:test';
import assert from 'node:assert/strict';
import { validasiDataPasien, kolomUnikBentrok, bentukPasien } from '../src/services/patient.service.js';

// Isian identitas pasien di halaman Pendaftaran (Keputusan 20): diperiksa Backend, bukan hanya di layar.
const DATA_BENAR = {
  nama: '  Siti   Aminah ',
  nik: '3303024203850002',
  no_bpjs: '0001234567802',
  tgllahir: '1985-03-02',
  jenis_kelamin: 'p',
  telp: '0857-2611-0022',
  alamat: ' Desa Kalimanah Wetan RT 02 RW 03 '
};

function salahPada(fn) {
  try {
    fn();
  } catch (error) {
    assert.equal(error.status, 400);
    return error.details.fields;
  }
  assert.fail('seharusnya ditolak');
}

test('identitas pasien dirapikan: spasi berlebih, jenis kelamin huruf besar, tanggal lahir jadi tanggal', () => {
  const data = validasiDataPasien(DATA_BENAR, { hariIni: '2026-11-30' });
  assert.equal(data.nama, 'Siti Aminah');
  assert.equal(data.alamat, 'Desa Kalimanah Wetan RT 02 RW 03');
  assert.equal(data.jenis_kelamin, 'P');
  assert.equal(data.telp, '0857-2611-0022');
  assert.equal(data.tgllahir.toISOString().slice(0, 10), '1985-03-02');
  assert.equal(data.no_bpjs, '0001234567802');
});

test('NIK harus 16 digit angka; spasi dan titik di tengah diabaikan', () => {
  assert.equal(validasiDataPasien({ ...DATA_BENAR, nik: '3303 0242 0385 0002' }, { hariIni: '2026-11-30' }).nik, '3303024203850002');
  for (const nik of ['330302420385000', '33030242038500021', '33030242038500AB', '']) {
    const salah = salahPada(() => validasiDataPasien({ ...DATA_BENAR, nik }, { hariIni: '2026-11-30' }));
    assert.ok(salah.nik, `NIK "${nik}" harus ditolak`);
  }
});

test('No. BPJS 13 digit; wajib untuk pasien BPJS, boleh kosong untuk pasien Umum', () => {
  const umum = validasiDataPasien({ ...DATA_BENAR, no_bpjs: '' }, { hariIni: '2026-11-30' });
  assert.equal(umum.no_bpjs, null);
  assert.match(salahPada(() => validasiDataPasien({ ...DATA_BENAR, no_bpjs: '' }, { wajibBpjs: true, hariIni: '2026-11-30' })).no_bpjs, /wajib/);
  assert.match(salahPada(() => validasiDataPasien({ ...DATA_BENAR, no_bpjs: '00012345678' }, { hariIni: '2026-11-30' })).no_bpjs, /13 digit/);
});

test('tanggal lahir tidak boleh kosong, tidak valid, atau melewati hari ini', () => {
  for (const tgllahir of ['', '1985-02-30', '02-03-1985', '2026-12-01', '1850-01-01']) {
    const salah = salahPada(() => validasiDataPasien({ ...DATA_BENAR, tgllahir }, { hariIni: '2026-11-30' }));
    assert.ok(salah.tgllahir, `tanggal lahir "${tgllahir}" harus ditolak`);
  }
  // Bayi yang lahir hari ini boleh didaftarkan.
  assert.ok(validasiDataPasien({ ...DATA_BENAR, tgllahir: '2026-11-30' }, { hariIni: '2026-11-30' }));
});

test('jenis kelamin, telepon, nama, dan alamat wajib; semua kesalahan dilaporkan sekaligus', () => {
  const salah = salahPada(() => validasiDataPasien({ nik: '123' }, { hariIni: '2026-11-30' }));
  assert.deepEqual(Object.keys(salah).sort(), ['alamat', 'jenis_kelamin', 'nama', 'nik', 'telp', 'tgllahir']);
  assert.ok(salahPada(() => validasiDataPasien({ ...DATA_BENAR, jenis_kelamin: 'X' }, { hariIni: '2026-11-30' })).jenis_kelamin);
  assert.ok(salahPada(() => validasiDataPasien({ ...DATA_BENAR, telp: '0812' }, { hariIni: '2026-11-30' })).telp);
  assert.ok(salahPada(() => validasiDataPasien({ ...DATA_BENAR, telp: '0812-ABC-7890' }, { hariIni: '2026-11-30' })).telp);
});

test('bentrok data unik dikenali dari error Prisma (mesin bawaan maupun adapter)', () => {
  assert.equal(kolomUnikBentrok({ code: 'P2002', meta: { target: 'Pasien_nik_key' } }), 'nik');
  assert.equal(kolomUnikBentrok({ code: 'P2002', meta: { target: ['no_bpjs'] } }), 'no_bpjs');
  assert.equal(kolomUnikBentrok({ code: 'P2002', meta: { target: 'PRIMARY' } }), 'norm');
  assert.equal(
    kolomUnikBentrok({ code: 'P2002', meta: { driverAdapterError: { cause: { constraint: { index: 'Pasien_nik_key' } } } } }),
    'nik'
  );
  assert.equal(kolomUnikBentrok({ code: 'P2025' }), null);
});

test('data pasien untuk halaman memakai tanggal lahir YYYY-MM-DD', () => {
  const pasien = bentukPasien({ norm: '000001', nama: 'A', tgllahir: new Date('1978-06-15T00:00:00Z') });
  assert.equal(pasien.tgllahir, '1978-06-15');
  assert.equal(pasien.nik, null);
  assert.equal(bentukPasien(null), null);
});
