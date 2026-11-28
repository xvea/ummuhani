import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';

// Tes API tanpa database: memeriksa jalur, validasi input, dan proteksi token.
// Skenario yang membutuhkan data (login berhasil, CRUD) ditambahkan bersama fitur terkait.
const app = createApp();

test('GET /api/health mengembalikan status ok', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.status, 'ok');
});

test('route yang tidak ada mengembalikan 404 dengan format respons seragam', async () => {
  const res = await request(app).get('/api/tidak-ada');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.match(res.body.message, /tidak ditemukan/);
});

test('login tanpa username dan password ditolak dengan 400', async () => {
  const res = await request(app).post('/api/auth/login').send({});
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'Field wajib belum diisi');
});

test('login dengan JSON rusak ditolak dengan 400', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .set('Content-Type', 'application/json')
    .send('{"login": "admin",');
  assert.equal(res.status, 400);
  assert.equal(res.body.message, 'JSON request body tidak valid');
});

test('GET /api/auth/me tanpa token ditolak dengan 401', async () => {
  const res = await request(app).get('/api/auth/me');
  assert.equal(res.status, 401);
  assert.equal(res.body.message, 'Token autentikasi diperlukan');
});

test('halaman admin tanpa token ditolak dengan 401', async () => {
  for (const path of ['/api/admin/poli', '/api/admin/users', '/api/admin/rekap']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 401, `${path} harus menolak tanpa token`);
  }
});

test('aksi petugas loket tanpa token ditolak dengan 401', async () => {
  const res = await request(app).post('/api/antrian/panggil').send({ poli: 'UMUM' });
  assert.equal(res.status, 401);
});

test('CORS mengizinkan alamat Frontend yang terdaftar', async () => {
  const res = await request(app).get('/api/health').set('Origin', 'http://localhost:3000');
  assert.equal(res.status, 200);
  assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:3000');
});

test('CORS menolak alamat yang tidak terdaftar dengan 403 dan pesan jelas', async () => {
  const res = await request(app).get('/api/health').set('Origin', 'http://192.168.1.99:3000');
  assert.equal(res.status, 403);
  assert.equal(res.body.success, false);
  assert.match(res.body.message, /CORS_ORIGINS/);
});

test('logout tanpa sesi tetap berhasil dan menghapus cookie', async () => {
  const res = await request(app).post('/api/auth/logout');
  assert.equal(res.status, 200);
  assert.ok((res.headers['set-cookie'] || []).some((item) => item.includes('Expires=Thu, 01 Jan 1970')));
});

test('data pasien tanpa token ditolak dengan 401', async () => {
  for (const path of ['/api/pasien/000001', '/api/patients/000001']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 401, `${path} harus menolak tanpa token`);
  }
});
