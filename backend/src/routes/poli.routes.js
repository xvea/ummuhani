import { Router } from 'express';
import * as c from '../controllers/poli.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = Router();
router.get('/', c.list);
router.get('/:kode_poli', c.get);
// Dokter praktik hari ini + jam praktik + tanda hadir (hanya petugas loket dan admin).
router.get('/:kode_poli/dokter-hari-ini', authenticate, authorize('petugas', 'admin'), c.dokterHariIni);
export default router;
