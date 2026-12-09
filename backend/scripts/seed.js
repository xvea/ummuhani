import { hashPassword } from '../src/utils/password.js';
import { prisma } from '../src/config/prisma.js';
import {
  DEMO_POLI, DEMO_DOKTER, DEMO_PETUGAS, DEMO_PASIEN, seedDemoPoli, seedDemoDokter, seedDemoPetugas, seedDemoPasien
} from './demo-data.js';

const adminLogin = process.env.SEED_ADMIN_LOGIN;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const adminName = process.env.SEED_ADMIN_NAME || 'Administrator';
const petugasPassword = process.env.SEED_PETUGAS_PASSWORD;
const seedDemo = process.env.SEED_SAMPLE_POLI !== 'false';

function passwordAman(value) {
  return typeof value === 'string' && value.length >= 8 && !value.startsWith('change-me');
}

try {
  if (seedDemo) {
    await seedDemoPoli(prisma);
    console.log(`Data demo ${DEMO_POLI.length} poli siap (urutan Kiosk: ${DEMO_POLI.map((poli) => poli.poli).join(', ')}).`);
    await seedDemoDokter(prisma);
    console.log(`Data demo ${DEMO_DOKTER.length} dokter beserta jadwal praktik siap.`);
    await seedDemoPasien(prisma);
    console.log(`Data demo ${DEMO_PASIEN.length} pasien lama siap (No. RM ${DEMO_PASIEN[0].norm}–${DEMO_PASIEN.at(-1).norm}).`);
    if (passwordAman(petugasPassword)) {
      await seedDemoPetugas(prisma, petugasPassword);
      console.log(`Akun demo petugas siap: ${DEMO_PETUGAS.map((user) => `${user.login} (Loket ${user.loket}${user.aktif ? '' : ', nonaktif'})`).join(', ')}.`);
    } else {
      console.log('Akun demo petugas tidak dibuat: isi SEED_PETUGAS_PASSWORD (minimal 8 karakter) di .env.');
    }
  }

  if (adminLogin && passwordAman(adminPassword)) {
    const password = await hashPassword(adminPassword);
    await prisma.user.upsert({
      where: { login: adminLogin },
      update: { password, namalengkap: adminName, grupuser: 'admin', poli: null, token: null, aktif: 1 },
      create: { login: adminLogin, password, namalengkap: adminName, grupuser: 'admin', poli: null, token: null }
    });
    console.log(`Akun admin seed ${adminLogin} siap digunakan.`);
  } else {
    console.log('Akun admin tidak dibuat: isi SEED_ADMIN_LOGIN dan SEED_ADMIN_PASSWORD yang aman, atau jalankan pnpm admin:create.');
  }
} catch (error) {
  console.error(`Seed gagal: ${error.message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
