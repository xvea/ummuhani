import { Router } from 'express';
import * as c from '../controllers/dokter.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';

// Jadwal Dokter halaman Petugas (Keputusan 10): baca jadwal, jam, kuota; ubah kehadiran hari ini saja.
const router = Router();
router.use(authenticate, authorize('petugas', 'admin'));
router.get('/', c.list);
router.patch('/:kodedokter/kehadiran', c.ubahKehadiran);
export default router;
