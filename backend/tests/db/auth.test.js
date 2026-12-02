import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { skipDb, resetDatabase, prisma } from '../helpers/database.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';
import { env } from '../../src/config/env.js';

// Skenario FR-01 dan Activity Diagram #7 (Melakukan Autentikasi) dengan database tes.
const app = createApp();
const PASSWORD = 'rahasia123';

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  const password = await hashPassword(PASSWORD);
  await prisma.user.createMany({
    data: [
      { login: 'admin.tes', password, grupuser: 'admin', namalengkap: 'Admin Tes' },
      { login: 'siti.loket1', password, grupuser: 'petugas', namalengkap: 'Siti Aminah', loket: 1, nip: '198701012010012001' },
      { login: 'rina.loket4', password, grupuser: 'petugas', namalengkap: 'Rina Nonaktif', loket: 4, aktif: 0 }
    ]
  });
});
after(async () => { await prisma.$disconnect(); });

function cookieSesi(res) {
  return (res.headers['set-cookie'] || []).find((item) => item.startsWith(`${env.cookieName}=`));
}

async function login(body) {
  return request(app).post('/api/auth/login').send(body);
}

test('login benar menyimpan sesi di cookie HttpOnly dan mencatat waktu login', { skip: skipDb }, async () => {
  const sebelum = new Date(Date.now() - 1000);
  const res = await login({ login: 'siti.loket1', password: PASSWORD, grupuser: 'petugas' });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.grupuser, 'petugas');
  assert.equal(res.body.data.user.loket, 1);
  assert.equal(res.body.data.user.password, undefined);
  assert.ok(res.body.data.expiresAt, 'waktu berakhir sesi dikirim ke Frontend');

  const cookie = cookieSesi(res);
  assert.ok(cookie, 'cookie sesi dibuat oleh Backend');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\//);

  const user = await prisma.user.findUnique({ where: { login: 'siti.loket1' } });
  assert.ok(user.token);
  assert.ok(user.terakhir_login >= sebelum, 'terakhir_login terisi saat login');
});

test('login bisa memakai NIP selain username', { skip: skipDb }, async () => {
  const res = await login({ login: '198701012010012001', password: PASSWORD, grupuser: 'petugas' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.login, 'siti.loket1');
});

test('password salah atau akun tidak ada → "Login Gagal" tanpa cookie', { skip: skipDb }, async () => {
  for (const body of [
    { login: 'siti.loket1', password: 'salah-sekali' },
    { login: 'tidak.ada', password: PASSWORD }
  ]) {
    const res = await login(body);
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Login Gagal');
    assert.equal(cookieSesi(res), undefined);
  }
});

test('akun nonaktif ditolak dan tidak mendapat sesi', { skip: skipDb }, async () => {
  const res = await login({ login: 'rina.loket4', password: PASSWORD, grupuser: 'petugas' });
  assert.equal(res.status, 403);
  assert.match(res.body.message, /dinonaktifkan/);
  assert.equal(cookieSesi(res), undefined);
  const user = await prisma.user.findUnique({ where: { login: 'rina.loket4' } });
  assert.equal(user.token, null);
  assert.equal(user.terakhir_login, null);
});

test('login lewat tab yang salah ditolak tanpa memutus sesi yang sedang aktif', { skip: skipDb }, async () => {
  const pertama = await login({ login: 'admin.tes', password: PASSWORD, grupuser: 'admin' });
  const tokenAktif = cookieSesi(pertama).split(';')[0].split('=')[1];

  const res = await login({ login: 'admin.tes', password: PASSWORD, grupuser: 'petugas' });
  assert.equal(res.status, 403);
  assert.match(res.body.message, /Administrator/);
  assert.equal(cookieSesi(res), undefined);

  const user = await prisma.user.findUnique({ where: { login: 'admin.tes' } });
  assert.equal(user.token, tokenAktif, 'sesi admin yang sudah ada tetap berlaku');
});

test('cookie sesi bisa dipakai untuk /api/auth/me', { skip: skipDb }, async () => {
  const res = await login({ login: 'siti.loket1', password: PASSWORD });
  const cookie = cookieSesi(res).split(';')[0];
  const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.login, 'siti.loket1');
  assert.equal(me.body.data.namalengkap, 'Siti Aminah');
  assert.equal(me.body.data.loket, 1);
});

test('logout menghapus sesi di database dan cookie, token lama tidak berlaku lagi', { skip: skipDb }, async () => {
  const res = await login({ login: 'siti.loket1', password: PASSWORD });
  const cookie = cookieSesi(res).split(';')[0];

  const keluar = await request(app).post('/api/auth/logout').set('Cookie', cookie);
  assert.equal(keluar.status, 200);
  assert.match(cookieSesi(keluar), /Expires=Thu, 01 Jan 1970/);

  const user = await prisma.user.findUnique({ where: { login: 'siti.loket1' } });
  assert.equal(user.token, null);
  const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
  assert.equal(me.status, 401);
});

test('logout tetap berhasil walaupun sesi sudah kedaluwarsa', { skip: skipDb }, async () => {
  const keluar = await request(app).post('/api/auth/logout').set('Cookie', `${env.cookieName}=token-rusak`);
  assert.equal(keluar.status, 200);
  assert.match(cookieSesi(keluar), /Expires=Thu, 01 Jan 1970/);
});

test('login di perangkat lain membuat sesi lama tidak berlaku (satu akun satu sesi)', { skip: skipDb }, async () => {
  const lama = await login({ login: 'siti.loket1', password: PASSWORD });
  const cookieLama = cookieSesi(lama).split(';')[0];
  await new Promise((resolve) => setTimeout(resolve, 1100)); // token baru harus berbeda
  await login({ login: 'siti.loket1', password: PASSWORD });

  const me = await request(app).get('/api/auth/me').set('Cookie', cookieLama);
  assert.equal(me.status, 401);
});

test('token kedaluwarsa ditolak dengan 401', { skip: skipDb }, async () => {
  const kedaluwarsa = jwt.sign({ login: 'siti.loket1', grupuser: 'petugas', exp: Math.floor(Date.now() / 1000) - 60 }, env.jwtSecret);
  await prisma.user.update({ where: { login: 'siti.loket1' }, data: { token: kedaluwarsa } });
  const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${kedaluwarsa}`);
  assert.equal(me.status, 401);
  assert.match(me.body.message, /kedaluwarsa/);
});

test('akun yang dinonaktifkan Admin langsung kehilangan sesinya', { skip: skipDb }, async () => {
  const res = await login({ login: 'siti.loket1', password: PASSWORD });
  const cookie = cookieSesi(res).split(';')[0];
  await prisma.user.update({ where: { login: 'siti.loket1' }, data: { aktif: 0 } });
  const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
  assert.equal(me.status, 401);
});

test('data pasien hanya bisa dibuka petugas atau admin yang login', { skip: skipDb }, async () => {
  await prisma.pasien.create({ data: { norm: '000001', nama: 'Pasien Tes', tgllahir: new Date('1990-01-01') } });
  const tanpaLogin = await request(app).get('/api/pasien/000001');
  assert.equal(tanpaLogin.status, 401);

  const res = await login({ login: 'siti.loket1', password: PASSWORD });
  const cookie = cookieSesi(res).split(';')[0];
  const denganLogin = await request(app).get('/api/pasien/000001').set('Cookie', cookie);
  assert.equal(denganLogin.status, 200);
  assert.equal(denganLogin.body.data.norm, '000001');
});

test('CRUD akun petugas mendukung multi-poli, nip, loket, dan aktif tanpa mengembalikan password/token (US-028..032)', { skip: skipDb }, async () => {
  await prisma.poli.createMany({
    data: [
      { kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'A', aktifonline: 1, urutan: 1 },
      { kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', aktifonline: 1, urutan: 2 }
    ]
  });
  const adminRes = await login({ login: 'admin.tes', password: PASSWORD, grupuser: 'admin' });
  const token = cookieSesi(adminRes).split(';')[0].split('=')[1];

  const created = await request(app)
    .post('/api/admin/users')
    .set('Authorization', `Bearer ${token}`)
    .send({ login: 'multi.loket', password: 'Password123', namalengkap: 'Petugas Multi', poli: 'umum, anak', nip: '199001012020011001', loket: 5, aktif: 1 });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.poli, 'UMUM,ANAK');
  assert.equal(created.body.data.loket, 5);
  assert.equal(created.body.data.nip, '199001012020011001');
  assert.equal(created.body.data.aktif, 1);
  assert.equal(created.body.data.password, undefined);
  assert.equal(created.body.data.token, undefined);

  const updated = await request(app)
    .put('/api/admin/users/multi.loket')
    .set('Authorization', `Bearer ${token}`)
    .send({ poli: 'ANAK', loket: 6, aktif: 0 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.poli, 'ANAK');
  assert.equal(updated.body.data.loket, 6);
  assert.equal(updated.body.data.aktif, 0);
});

test('respons login tidak memuat token; token hanya di cookie HttpOnly', { skip: skipDb }, async () => {
  const res = await login({ login: 'siti.loket1', password: PASSWORD });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.token, undefined);
  assert.equal(JSON.stringify(res.body).includes(cookieSesi(res).split(';')[0].split('=')[1]), false);
  assert.match(cookieSesi(res), /HttpOnly/i);
  assert.equal(res.body.data.user.login, 'siti.loket1');
});
