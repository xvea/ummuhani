// Menjalankan tes yang membutuhkan database terhadap database tes terpisah.
// Pemakaian: isi TEST_DATABASE_URL di .env (nama database harus berakhiran _test), lalu `pnpm test:db`.
// Database tes dibuat otomatis oleh prisma migrate deploy bila belum ada. Data di dalamnya dihapus setiap tes.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.error('TEST_DATABASE_URL belum diisi di .env. Contoh: mysql://root:PASSWORD@localhost:3306/rs_ummu_hani_test');
  process.exit(1);
}
let dbName;
try { dbName = decodeURIComponent(new URL(testUrl).pathname.replace(/^\//, '')); }
catch { console.error('TEST_DATABASE_URL tidak valid.'); process.exit(1); }
if (!dbName.endsWith('_test')) {
  console.error(`Dibatalkan: nama database tes harus berakhiran _test (sekarang "${dbName}") agar data development tidak terhapus.`);
  process.exit(1);
}

const env = { ...process.env, DATABASE_URL: testUrl, DB_TEST: '1' };
const run = (args) => spawnSync(process.execPath, args, { stdio: 'inherit', env });

if (process.env.SKIP_MIGRATE !== 'true') {
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  console.log(`Menyiapkan database tes ${dbName} ...`);
  const migrate = run([prismaCli, 'migrate', 'deploy']);
  if (migrate.status !== 0) process.exit(migrate.status ?? 1);
  const objects = run(['scripts/apply-db-objects.js']);
  if (objects.status !== 0) process.exit(objects.status ?? 1);
}

const result = run(['--test', '--test-concurrency=1', 'tests/db/*.test.js']);
process.exit(result.status ?? 1);
