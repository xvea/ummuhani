import { Router } from 'express';
import * as c from '../controllers/dokter.controller.js';
import { authenticate, requireAdmin } from '../middlewares/auth.js';

// Jadwal praktik dan kuota dokter hanya bisa diubah Admin (Keputusan 10); petugas loket ditolak 403.
const router = Router();
router.use(authenticate, requireAdmin);
router.get('/', c.list);
router.post('/', c.tambahDokterAdmin);
router.put('/:kodedokter', c.ubahDokterAdmin);
router.post('/:kodedokter/jadwal', c.tambah);
router.put('/jadwal/:id', c.ubah);
router.delete('/jadwal/:id', c.hapus);
export default router;
