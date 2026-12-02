import { Router } from 'express';
import { AntrianController } from '../controllers/antrian.controller.js';
import { authenticate, authorize, requirePetugas } from '../middlewares/auth.js';
import { requiredBody } from '../middlewares/validate.js';

const router = Router();
router.get('/display', AntrianController.display);
router.post('/', requiredBody(['poli']), AntrianController.ambilAntrian);
// Daftar antrian: petugas loket dan Admin (monitoring Dashboard Admin, B9). Aksi panggil/simpan hanya petugas.
router.get('/', authenticate, authorize('petugas', 'admin'), AntrianController.list);
router.post('/panggil', authenticate, requirePetugas, AntrianController.panggilAntrian);
router.post('/:tiketreg/panggil-ulang', authenticate, requirePetugas, AntrianController.panggilUlang);
router.post('/:tiketreg/panggil-langsung', authenticate, requirePetugas, AntrianController.panggilLangsung);
router.post('/:tiketreg/lewati', authenticate, requirePetugas, AntrianController.lewatiAntrian);
router.post('/:tiketreg/selesai', authenticate, requirePetugas, AntrianController.selesaiPelayanan);
// Pendaftaran pasien untuk tiket yang sedang dilayani loket ini (tidak membuat tiket baru).
router.put('/:tiketreg/pendaftaran', authenticate, requirePetugas, AntrianController.simpanPendaftaran);
export default router;
