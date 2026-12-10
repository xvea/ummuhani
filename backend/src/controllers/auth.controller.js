import * as service from '../services/auth.service.js';
import { ok } from '../utils/http.js';
import { env } from '../config/env.js';
import { tokenFromRequest } from '../middlewares/auth.js';

// Cookie sesi HttpOnly: tidak bisa dibaca JavaScript di browser, umurnya sama dengan token.
function cookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure, path: '/' };
}

export async function login(req, res) {
  const { grupuser } = req.body;
  const result = await service.login(req.body.login.trim(), req.body.password, grupuser);
  const maxAge = Math.max(0, new Date(result.expiresAt).getTime() - Date.now());
  res.cookie(env.cookieName, result.token, { ...cookieOptions(), maxAge });
  // Token hanya dikirim lewat cookie HttpOnly; isi respons tidak memuatnya agar tidak terbaca skrip di halaman.
  const { token: _token, ...tanpaToken } = result;
  return ok(res, tanpaToken);
}

export async function logout(req, res) {
  const result = await service.logout(tokenFromRequest(req));
  res.clearCookie(env.cookieName, cookieOptions());
  return ok(res, result);
}

export async function validasiToken(token) {
  return service.validasiToken(token);
}

export async function me(req, res) {
  return ok(res, await service.getMe(req.user.login));
}

export async function listStaff(_req, res) {
  return ok(res, await service.listStaff());
}

export async function createStaff(req, res) {
  return ok(res, await service.createStaff(req.body), 201);
}

export async function updateStaff(req, res) {
  return ok(res, await service.updateStaff(req.params.login, req.body, req.user.login));
}

export async function deleteStaff(req, res) {
  return ok(res, await service.deleteStaff(req.params.login, req.user.login));
}

// Named controller facade matching the SDD class/module terminology.
export class AuthController {
  static login(req, res) { return login(req, res); }
  static logout(req, res) { return logout(req, res); }
  static validasiToken(token) { return validasiToken(token); }
  static me(req, res) { return me(req, res); }
  static listStaff(req, res) { return listStaff(req, res); }
  static createStaff(req, res) { return createStaff(req, res); }
  static updateStaff(req, res) { return updateStaff(req, res); }
  static deleteStaff(req, res) { return deleteStaff(req, res); }
}
