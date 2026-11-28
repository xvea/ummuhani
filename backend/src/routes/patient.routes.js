import { Router } from 'express';
import * as c from '../controllers/patient.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = Router();
// Data pasien hanya untuk petugas loket dan admin yang sudah login.
router.get('/:norm', authenticate, authorize('petugas', 'admin'), c.get);
export default router;
