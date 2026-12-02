import { Router } from 'express';
import * as c from '../controllers/patient.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = Router();
// Data pasien hanya untuk petugas loket dan admin yang sudah login.
// GET /api/pasien?cari=... mencari pasien lama dengan No. RM, NIK, No. BPJS, atau nama.
router.get('/', authenticate, authorize('petugas', 'admin'), c.cari);
router.get('/:norm', authenticate, authorize('petugas', 'admin'), c.get);
export default router;
