import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { SocketManager, dataAntrianPublik, kalimatPanggilan } from '../src/sockets/index.js';

// Proxy Next.js meneruskan /socket.io/ tanpa garis miring di akhir,
// jadi server Socket.io harus menerima kedua bentuk alamat.
test('Socket.io menerima alamat /socket.io dengan dan tanpa garis miring di akhir', { timeout: 5000 }, async () => {
  const server = http.createServer();
  const sockets = new SocketManager(server);
  try {
    for (const path of ['/socket.io/?EIO=4&transport=polling', '/socket.io?EIO=4&transport=polling']) {
      const res = await request(server).get(path).timeout(3000);
      assert.equal(res.status, 200, `${path} harus diterima`);
      assert.match(res.text, /"sid"/);
    }
  } finally {
    sockets.io.close();
  }
});

// Contoh data antrean lengkap seperti hasil service (termasuk data pasien yang tidak boleh sampai ke layar umum).
const antrean = {
  noindex: 7, tiketreg: 'A-033', kodebooking: '20261129-A-033', noantripoli: 33, poli: 'UMUM',
  status_pendaftaran: 'called', loket: 1, jumlah_panggil: 1, norm: 'RM-000123', petugas: 'siti.loket1',
  jenisantrian: 'BPJS', dokter: 'DOK-001',
  pasien: { norm: 'RM-000123', nama: 'Budi Santoso' },
  poliRef: { kode_poli: 'UMUM', poli: 'Poli Umum', lokasi: 'Lantai 1' },
  dokterRef: { kodedokter: 'DOK-001', namadokter: 'dr. Farhan' },
  task: { task1: new Date(), task2: new Date() }
};

test('kalimat panggilan hanya menyebut nomor dan loket, tanpa nama poli (Keputusan 3)', () => {
  assert.equal(kalimatPanggilan(antrean), 'Nomor antrian A-033, silakan menuju Loket 01');
  assert.equal(kalimatPanggilan({ ...antrean, loket: 12 }), 'Nomor antrian A-033, silakan menuju Loket 12');
  assert.equal(kalimatPanggilan({ ...antrean, loket: null }), 'Nomor antrian A-033, silakan menuju loket pendaftaran');
});

test('data antrean untuk layar umum tidak memuat data pasien, dokter, atau petugas (B13)', () => {
  const publik = dataAntrianPublik(antrean);
  assert.deepEqual(publik, {
    tiketreg: 'A-033', noantripoli: 33, poli: 'UMUM', status_pendaftaran: 'called', loket: 1, jumlah_panggil: 1
  });
  assert.doesNotMatch(JSON.stringify(publik), /Budi|RM-000123|siti|DOK-001|Farhan/);
});

// --- Uji siaran sungguhan lewat Socket.io ---

async function siapkanServer() {
  const server = http.createServer();
  // Sesi petugas pura-pura: hanya token "token-petugas" yang dianggap login.
  const validasiSesi = async (token) => {
    if (token !== 'token-petugas') throw new Error('sesi tidak berlaku');
    return { login: 'siti.loket1', grupuser: 'petugas', poli: 'UMUM', loket: 1 };
  };
  const sockets = new SocketManager(server, { validasiSesi });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const klien = [];
  const sambung = async (cookie) => {
    const socket = ioClient(url, { transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : {} });
    klien.push(socket);
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    return socket;
  };
  const tutup = async () => {
    for (const socket of klien) socket.disconnect();
    sockets.io.close();
    await new Promise((resolve) => server.close(resolve));
  };
  return { sockets, sambung, tutup };
}

// Mengumpulkan semua event dengan nama tertentu yang diterima sebuah socket.
function rekam(socket, event) {
  const diterima = [];
  socket.on(event, (payload) => diterima.push(payload));
  return diterima;
}

const jeda = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function gabung(socket, event, value) {
  socket.emit(event, value);
  await jeda(50);
}

test('Display dan Kiosk menerima siaran antrean sekali, tanpa data pasien (B13)', { timeout: 10000 }, async () => {
  const { sockets, sambung, tutup } = await siapkanServer();
  try {
    const tv = await sambung();
    const kiosk = await sambung();
    await gabung(tv, 'join:display');
    await gabung(kiosk, 'join:kiosk');
    const diTv = rekam(tv, 'queue:update');
    const diKiosk = rekam(kiosk, 'queue:update');
    const semua = rekam(tv, 'queue:update:all');

    sockets.broadcastUpdate({ queue: antrean, actionType: 'call' });
    await jeda(150);

    assert.equal(diTv.length, 1, 'Display hanya menerima satu kali');
    assert.equal(diKiosk.length, 1, 'Kiosk hanya menerima satu kali');
    assert.equal(semua.length, 0, 'tidak ada siaran data lengkap ke semua perangkat');
    assert.deepEqual(diTv[0], { actionType: 'call', queue: dataAntrianPublik(antrean) });
    assert.doesNotMatch(JSON.stringify(diKiosk[0]), /Budi|RM-000123/);
  } finally {
    await tutup();
  }
});

test('perangkat tanpa login tidak bisa ikut ruang poli/loket untuk mengintip data pasien', { timeout: 10000 }, async () => {
  const { sockets, sambung, tutup } = await siapkanServer();
  try {
    const penyusup = await sambung('rs_queue_token=token-palsu');
    await gabung(penyusup, 'join:loket', 'UMUM');
    await gabung(penyusup, 'join:poli', 'UMUM');
    const diterima = rekam(penyusup, 'queue:update');

    sockets.broadcastUpdate({ queue: antrean, actionType: 'call' });
    await jeda(150);

    assert.equal(diterima.length, 0);
  } finally {
    await tutup();
  }
});

test('petugas yang login menerima data antrean lengkap sekali walaupun ikut beberapa ruang', { timeout: 10000 }, async () => {
  const { sockets, sambung, tutup } = await siapkanServer();
  try {
    const loket = await sambung('lain=1; rs_queue_token=token-petugas');
    await gabung(loket, 'join:loket', 'UMUM');
    const diterima = rekam(loket, 'queue:update');

    sockets.broadcastUpdate({ queue: antrean, actionType: 'call' });
    await jeda(150);

    assert.equal(diterima.length, 1);
    assert.equal(diterima[0].queue.pasien.nama, 'Budi Santoso', 'petugas tetap mendapat data pasien');
  } finally {
    await tutup();
  }
});

test('suara panggilan dikirim sekali ke Display dengan kalimat nomor + loket dan tanpa data pasien', { timeout: 10000 }, async () => {
  const { sockets, sambung, tutup } = await siapkanServer();
  try {
    const tv = await sambung();
    await gabung(tv, 'join:display');
    const suara = rekam(tv, 'queue:tts');

    sockets.emitTTS({ queue: antrean, actionType: 'call' });
    sockets.emitTTS({ queue: { ...antrean, jumlah_panggil: 2 }, actionType: 'recall' });
    await jeda(150);

    assert.equal(suara.length, 2, 'panggil dan panggil ulang masing-masing diputar');
    assert.equal(suara[0].text, 'Nomor antrian A-033, silakan menuju Loket 01');
    assert.equal(suara[0].loket, 1);
    assert.equal(suara[1].actionType, 'recall');
    assert.equal(suara[1].jumlah_panggil, 2);
    assert.doesNotMatch(JSON.stringify(suara), /Budi|RM-000123|Poli Umum|siti/);
  } finally {
    await tutup();
  }
});

test('perubahan poli sampai ke Kiosk satu kali', { timeout: 10000 }, async () => {
  const { sockets, sambung, tutup } = await siapkanServer();
  try {
    const kiosk = await sambung();
    await gabung(kiosk, 'join:kiosk');
    const diterima = rekam(kiosk, 'poli:update');

    sockets.broadcastUpdate({ actionType: 'status', poli: { kode_poli: 'UMUM', aktifonline: 1 } });
    await jeda(150);

    assert.equal(diterima.length, 1);
  } finally {
    await tutup();
  }
});
