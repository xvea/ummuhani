import { hashPassword, comparePassword } from '../utils/password.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { generateToken, verifyToken, decodeToken } from '../utils/jwt.js';
import { env } from '../config/env.js';

const ALLOWED_ROLES = new Set(['admin', 'petugas']);
const ROLE_LABEL = { admin: 'Administrator', petugas: 'Petugas Loket' };

function publicUser(user) {
  return {
    login: user.login,
    namalengkap: user.namalengkap,
    grupuser: user.grupuser,
    poli: user.poli ?? null,
    nip: user.nip ?? null,
    loket: user.loket ?? null
  };
}

// grupuser = tab yang dipilih di halaman Login (opsional). Dicek sebelum token dibuat,
// supaya salah pilih tab tidak memutus sesi akun yang sedang aktif di perangkat lain.
export async function login(login, password, grupuser = undefined) {
  const user = await prisma.user.findFirst({ where: { OR: [{ login }, { nip: login }] } });
  // Pesan sama untuk username tidak ada maupun password salah (FR-01).
  if (!user || !(await comparePassword(password, user.password))) throw new AppError(401, 'Login Gagal');
  if (!ALLOWED_ROLES.has(user.grupuser)) throw new AppError(403, 'Role pengguna tidak diizinkan');
  if (user.aktif === 0) throw new AppError(403, 'Akun Anda dinonaktifkan. Hubungi Administrator.');
  if (grupuser !== undefined && grupuser !== user.grupuser) {
    throw new AppError(403, `Akun ini terdaftar sebagai ${ROLE_LABEL[user.grupuser]}. Silakan pilih tab ${ROLE_LABEL[user.grupuser]}.`);
  }

  const token = generateToken(user);
  const { exp } = decodeToken(token);
  await prisma.user.update({ where: { login: user.login }, data: { token, terakhir_login: new Date() } });
  return {
    token,
    tokenType: 'Bearer',
    expiresIn: env.jwtExpiresIn,
    expiresAt: new Date(exp * 1000).toISOString(),
    user: publicUser(user)
  };
}

export async function validasiToken(token) {
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new AppError(401, 'Token tidak valid atau sudah kedaluwarsa');
  }
  const user = await prisma.user.findUnique({ where: { login: payload.login } });
  if (!user || !user.token || user.token !== token) throw new AppError(401, 'Sesi tidak valid atau sudah berakhir');
  if (user.aktif === 0) throw new AppError(401, 'Akun Anda dinonaktifkan. Hubungi Administrator.');
  return user;
}

// Keluar tetap berhasil walaupun sesi sudah kedaluwarsa; token di database hanya dihapus bila masih berlaku.
export async function logout(token) {
  if (token) {
    try {
      const user = await validasiToken(token);
      await prisma.user.update({ where: { login: user.login }, data: { token: null } });
    } catch {
      // Sesi sudah tidak berlaku, cukup hapus cookie di browser.
    }
  }
  return { message: 'Logout berhasil' };
}

export async function getMe(login) {
  const user = await prisma.user.findUnique({ where: { login } });
  if (!user) throw new AppError(404, 'Pengguna tidak ditemukan');
  return publicUser(user);
}

const STAFF_SELECT = {
  login: true,
  namalengkap: true,
  grupuser: true,
  poli: true,
  aktif: true,
  nip: true,
  loket: true,
  terakhir_login: true
};

export async function listStaff() {
  return prisma.user.findMany({
    where: { grupuser: 'petugas' },
    select: STAFF_SELECT,
    orderBy: { namalengkap: 'asc' }
  });
}

async function validateAssignedPoli(poli) {
  if (poli === undefined || poli === null || String(poli).trim() === '') return null;
  const rawCodes = String(poli).split(',').map((item) => item.trim().toUpperCase()).filter(Boolean);
  const codes = [...new Set(rawCodes)];
  if (!codes.length) return null;
  if (codes.some((code) => code.length > 20)) throw new AppError(400, 'Kode poli maksimal 20 karakter');
  const joined = codes.join(',');
  if (joined.length > 50) throw new AppError(400, 'Daftar poli penugasan maksimal 50 karakter');
  const rows = await prisma.poli.findMany({ where: { kode_poli: { in: codes } }, select: { kode_poli: true } });
  const found = new Set(rows.map((row) => row.kode_poli));
  const invalid = codes.filter((code) => !found.has(code));
  if (invalid.length) throw new AppError(400, 'Poli penugasan tidak ditemukan', { poli: invalid });
  return joined;
}

function parseOptionalNip(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 30) throw new AppError(400, 'nip harus berupa string maksimal 30 karakter');
  return value.trim();
}

function parseOptionalLoket(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const num = typeof value === 'number' ? value : Number.parseInt(String(value), 10);
  if (!Number.isInteger(num) || num < 1) throw new AppError(400, 'loket harus berupa bilangan bulat lebih dari 0');
  return num;
}

function parseOptionalAktif(value) {
  if (value === undefined) return undefined;
  if (![0, 1, true, false].includes(value)) throw new AppError(400, 'aktif harus bernilai 0 atau 1');
  return value === true || value === 1 ? 1 : 0;
}

export async function createStaff(data) {
  if (typeof data.login !== 'string' || !data.login.trim() || data.login.trim().length > 50) throw new AppError(400, 'login wajib diisi dan maksimal 50 karakter');
  if (typeof data.namalengkap !== 'string' || !data.namalengkap.trim() || data.namalengkap.trim().length > 50) throw new AppError(400, 'namalengkap wajib diisi dan maksimal 50 karakter');
  if (typeof data.password !== 'string' || data.password.length < 8) throw new AppError(400, 'Password minimal 8 karakter');
  const poli = await validateAssignedPoli(data.poli ?? null);
  const nip = parseOptionalNip(data.nip);
  const loket = parseOptionalLoket(data.loket);
  const aktif = parseOptionalAktif(data.aktif);
  const password = await hashPassword(data.password);
  const user = await prisma.user.create({
    data: {
      login: data.login.trim(),
      password,
      namalengkap: data.namalengkap.trim(),
      poli,
      grupuser: 'petugas',
      token: null,
      ...(nip !== undefined ? { nip } : {}),
      ...(loket !== undefined ? { loket } : {}),
      ...(aktif !== undefined ? { aktif } : {})
    },
    select: STAFF_SELECT
  });
  return user;
}

export async function updateStaff(login, data) {
  const existing = await prisma.user.findUnique({ where: { login } });
  if (!existing) throw new AppError(404, 'Akun petugas tidak ditemukan');
  if (existing.grupuser !== 'petugas') throw new AppError(403, 'Hanya akun petugas yang dapat diperbarui melalui endpoint ini');

  const update = {};
  if (data.namalengkap !== undefined) {
    if (typeof data.namalengkap !== 'string' || !data.namalengkap.trim()) throw new AppError(400, 'namalengkap tidak boleh kosong');
    if (data.namalengkap.trim().length > 50) throw new AppError(400, 'namalengkap maksimal 50 karakter');
    update.namalengkap = data.namalengkap.trim();
  }
  if (data.poli !== undefined) update.poli = await validateAssignedPoli(data.poli);
  if (data.nip !== undefined) update.nip = parseOptionalNip(data.nip);
  if (data.loket !== undefined) update.loket = parseOptionalLoket(data.loket);
  if (data.aktif !== undefined) {
    update.aktif = parseOptionalAktif(data.aktif);
    if (update.aktif === 0) update.token = null;
  }
  if (data.password !== undefined && data.password !== '') {
    if (typeof data.password !== 'string' || data.password.length < 8) throw new AppError(400, 'Password baru minimal 8 karakter');
    update.password = await hashPassword(data.password);
    update.token = null; // revoke any existing session when credentials change
  }
  if (Object.keys(update).length === 0) throw new AppError(400, 'Tidak ada field yang diperbarui');

  return prisma.user.update({
    where: { login }, data: update,
    select: STAFF_SELECT
  });
}

export async function deleteStaff(login, actorLogin) {
  if (login === actorLogin) throw new AppError(409, 'Admin tidak dapat menghapus akun yang sedang digunakan');
  const existing = await prisma.user.findUnique({ where: { login }, select: { grupuser: true } });
  if (!existing) throw new AppError(404, 'Akun petugas tidak ditemukan');
  if (existing.grupuser !== 'petugas') throw new AppError(403, 'Endpoint ini hanya dapat menghapus akun petugas');
  await prisma.user.delete({ where: { login } });
  return { message: 'Akun petugas berhasil dihapus' };
}
