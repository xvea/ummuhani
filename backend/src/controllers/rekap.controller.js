import * as service from '../services/rekap.service.js';
import { ok } from '../utils/http.js';

export async function list(req, res) {
  const { tanggal, tanggal_mulai, tanggal_selesai, poli, status } = req.query;
  return ok(res, await service.getReport({ tanggal, tanggal_mulai, tanggal_selesai, poli, status }));
}
