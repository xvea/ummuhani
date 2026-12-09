import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { skipDb, resetDatabase, prisma } from '../helpers/database.js';
import { createApp } from '../../src/app.js';
import { SocketManager } from '../../src/sockets/index.js';
import { hashPassword } from '../../src/utils/password.js';
import { env } from '../../src/config/env.js';

// Socket.io memakai sesi login yang sama dengan REST API (cookie HttpOnly):
// hanya petugas yang sesinya masih berlaku yang menerima data pasien lewat siaran antrean (B13).
const PASSWORD = 'rahasia123';

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  await prisma.user.create({
    data: { login: 'siti.loket1', password: await hashPassword(PASSWORD), grupuser: 'petugas', namalengkap: 'Siti Aminah', loket: 1 }
  });
});
after(async () => { await prisma.$disconnect(); });

const antrean = {
  tiketreg: 'A-001', noantripoli: 1, poli: 'UMUM', status_pendaftaran: 'called', loket: 1, jumlah_panggil: 1,
  pasien: { norm: 'RM-000001', nama: 'Budi Santoso' }
};

async function terimaSatuSiaran(cookie) {
  const app = createApp();
  const server = http.createServer(app);
  const sockets = new SocketManager(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const socket = ioClient(`http://127.0.0.1:${server.address().port}`, {
    transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : {}
  });
  try {
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    socket.emit('join:display');
    await new Promise((resolve) => setTimeout(resolve, 100));
    const diterima = new Promise((resolve) => socket.once('queue:update', resolve));
    sockets.broadcastUpdate({ queue: antrean, actionType: 'call' });
    return await diterima;
  } finally {
    socket.disconnect();
    sockets.io.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('socket dengan cookie sesi petugas yang berlaku menerima data antrean lengkap', { skip: skipDb, timeout: 15000 }, async () => {
  const res = await request(createApp()).post('/api/auth/login').send({ login: 'siti.loket1', password: PASSWORD, grupuser: 'petugas' });
  assert.equal(res.status, 200);
  const cookie = res.headers['set-cookie'].find((item) => item.startsWith(`${env.cookieName}=`)).split(';')[0];

  const payload = await terimaSatuSiaran(cookie);
  assert.equal(payload.queue.pasien.nama, 'Budi Santoso');
});

test('socket dengan sesi yang sudah keluar hanya menerima data umum', { skip: skipDb, timeout: 15000 }, async () => {
  const app = createApp();
  const res = await request(app).post('/api/auth/login').send({ login: 'siti.loket1', password: PASSWORD, grupuser: 'petugas' });
  const cookie = res.headers['set-cookie'].find((item) => item.startsWith(`${env.cookieName}=`)).split(';')[0];
  await request(app).post('/api/auth/logout').set('Cookie', cookie);

  const payload = await terimaSatuSiaran(cookie);
  assert.equal(payload.queue.pasien, undefined);
  assert.equal(payload.queue.tiketreg, 'A-001');
});

test('data pasien yang baru didaftarkan hanya dikabarkan ke perangkat petugas, tidak ke Display/Kiosk', { skip: skipDb, timeout: 15000 }, async () => {
  const res = await request(createApp()).post('/api/auth/login').send({ login: 'siti.loket1', password: PASSWORD, grupuser: 'petugas' });
  const cookie = res.headers['set-cookie'].find((item) => item.startsWith(`${env.cookieName}=`)).split(';')[0];

  const app = createApp();
  const server = http.createServer(app);
  const sockets = new SocketManager(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const alamat = `http://127.0.0.1:${server.address().port}`;
  const petugas = ioClient(alamat, { transports: ['websocket'], forceNew: true, extraHeaders: { cookie } });
  const tv = ioClient(alamat, { transports: ['websocket'], forceNew: true });
  try {
    await Promise.all([petugas, tv].map((s) => new Promise((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); })));
    tv.emit('join:display');
    tv.emit('join:kiosk');
    await new Promise((resolve) => setTimeout(resolve, 100));
    const diTv = [];
    tv.on('queue:update', (event) => diTv.push(event));
    const diterima = new Promise((resolve) => petugas.once('queue:update', resolve));
    sockets.kabarkanPetugas({ queue: { ...antrean, pasien: { norm: '000001', nama: 'Wahyu Nugroho' } }, actionType: 'register' });
    const payload = await diterima;
    assert.equal(payload.actionType, 'register');
    assert.equal(payload.queue.pasien.nama, 'Wahyu Nugroho');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(diTv.length, 0, 'Display/Kiosk tidak menerima kabar pendaftaran');
  } finally {
    petugas.disconnect();
    tv.disconnect();
    sockets.io.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
