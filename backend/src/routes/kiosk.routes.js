import { Router } from 'express';
import * as c from '../controllers/kiosk.controller.js';

const router = Router();
// Publik untuk layar Kiosk: tidak memuat data pasien.
router.get('/', c.state);
export default router;
