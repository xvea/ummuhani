import * as service from '../services/kiosk.service.js';
import { ok } from '../utils/http.js';

export async function state(_req, res) {
  return ok(res, await service.getKioskState());
}
