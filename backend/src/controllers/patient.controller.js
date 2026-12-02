import { cariPasien, getPatient } from '../services/patient.service.js';
import { ok } from '../utils/http.js';

export async function cari(req, res) {
  return ok(res, await cariPasien(req.query.cari ?? req.query.q));
}

export async function get(req, res) {
  return ok(res, await getPatient(req.params.norm));
}
