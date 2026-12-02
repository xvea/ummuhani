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

// Daftar akun untuk Manajemen Pegawai: petugas loket (dikelola Admin, FR-07) dan akun Admin (hanya ditampilkan).
// `jumlah_layanan` = jumlah antrian yang pernah dilayani (akun dengan riwayat tidak bisa dihapus).
export async function listStaff() {
  const [users, layanan] = await Promise.all([
    prisma.user.findMany({
      where: { grupuser: { in: ['petugas', 'admin'] } },
      select: STAFF_SELECT,
      orderBy: [{ grupuser: 'desc' }, { namalengkap: 'asc' }]
    }),
    prisma.pendaftaran.groupBy({ by: ['petugas'], where: { petugas: { not: null } }, _count: { _all: true } })
  ]);
  const jumlah = new Map(layanan.map((row) => [row.petugas, row._count._all]));
  return users.map((user) => ({ ...user, jumlah_layanan: jumlah.get(user.login) ?? 0 }));
}

// Username dan NIP harus unik: dicek dulu agar pesannya jelas per isian (bukan "nilai unik sudah ada").
async function pastikanUnik({ login, nip }, kecuali = null) {
  if (login) {
    const ada = await prisma.user.findUnique({ where: { login }, select: { login: true } });
    if (ada) throw new AppError(409, `Username ${login} sudah dipakai`, { field: 'login' });
  }
  if (nip) {
    const ada = await prisma.user.findUnique({ where: { nip }, select: { login: true } });
    if (ada && ada.login !== kecuali) throw new AppError(409, `NIP ${nip} sudah dipakai akun ${ada.login}`, { field: 'nip' });
  }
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
  if (typeof value !== 'string' || value.trim().length > 30) throw new AppError(400, 'NIP maksimal 30 karakter', { field: 'nip' });
  return value.trim() || null;
}

function parseOptionalLoket(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isInteger(num) || num < 1 || num > 99) throw new AppError(400, 'Nomor loket harus angka 1–99', { field: 'loket' });
  return num;
}

function parseOptionalAktif(value) {
  if (value === undefined) return undefined;
  if (![0, 1, true, false].includes(value)) throw new AppError(400, 'aktif harus bernilai 0 atau 1');
  return value === true || value === 1 ? 1 : 0;
}

export async function createStaff(data) {
  if (typeof data.login !== 'string' || !data.login.trim() || data.login.trim().length > 50) throw new AppError(400, 'Username wajib diisi dan maksimal 50 karakter', { field: 'login' });
  if (!/^[A-Za-z0-9._-]+$/.test(data.login.trim())) throw new AppError(400, 'Username hanya huruf, angka, titik, garis bawah, dan tanda hubung (tanpa spasi)', { field: 'login' });
  if (typeof data.namalengkap !== 'string' || !data.namalengkap.trim() || data.namalengkap.trim().length > 50) throw new AppError(400, 'Nama lengkap wajib diisi dan maksimal 50 karakter', { field: 'namalengkap' });
  if (typeof data.password !== 'string' || data.password.length < 8) throw new AppError(400, 'Password minimal 8 karakter', { field: 'password' });
  if (data.password.length > 72) throw new AppError(400, 'Password maksimal 72 karakter', { field: 'password' });
  const poli = await validateAssignedPoli(data.poli ?? null);
  const nip = parseOptionalNip(data.nip);
  const loket = parseOptionalLoket(data.loket);
  const aktif = parseOptionalAktif(data.aktif);
  await pastikanUnik({ login: data.login.trim(), nip });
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
  if (data.nip !== undefined) {
    update.nip = parseOptionalNip(data.nip);
    await pastikanUnik({ nip: update.nip }, login);
  }
  if (data.loket !== undefined) update.loket = parseOptionalLoket(data.loket);
  if (data.aktif !== undefined) {
    update.aktif = parseOptionalAktif(data.aktif);
    if (update.aktif === 0) update.token = null;
  }
  if (data.password !== undefined && data.password !== '') {
    if (typeof data.password !== 'string' || data.password.length < 8) throw new AppError(400, 'Password baru minimal 8 karakter', { field: 'password' });
    if (data.password.length > 72) throw new AppError(400, 'Password maksimal 72 karakter', { field: 'password' });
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
  // Riwayat pelayanan (petugas di tiap antrian) dipakai Rekap: akun yang pernah melayani cukup dinonaktifkan.
  const layanan = await prisma.pendaftaran.count({ where: { petugas: login } });
  if (layanan > 0) {
    throw new AppError(409, `Akun ${login} sudah melayani ${layanan} antrian; nonaktifkan saja agar riwayat rekap tetap lengkap`);
  }
  await prisma.user.delete({ where: { login } });
  return { message: 'Akun petugas berhasil dihapus' };
}
