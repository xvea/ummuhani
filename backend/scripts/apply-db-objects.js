// Menerapkan objek database MySQL (View, Stored Procedure, Event, Trigger) dari database/objects.sql
// menggunakan `prisma db execute --stdin` sehingga mendukung CREATE PROCEDURE/TRIGGER/EVENT
// tanpa memerlukan mysql CLI.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { prisma } from '../src/config/prisma.js';

export const DB_OBJECT_STATEMENTS = [
  `CREATE OR REPLACE VIEW \`vw_rekap_antrian_harian\` AS
SELECT
  p.\`noindex\`,
  p.\`kodebooking\`,
  p.\`tiketreg\`,
  p.\`noantripoli\`,
  p.\`tanggalberobat\`,
  p.\`norm\`,
  p.\`poli\`,
  po.\`poli\` AS \`nama_poli\`,
  p.\`dokter\`,
  p.\`jamdatang\`,
  p.\`jenisantrian\`,
  p.\`status_pendaftaran\`,
  p.\`loket\`,
  p.\`petugas\`,
  p.\`jumlah_panggil\`,
  p.\`waktu_dipanggil\`,
  t.\`task1\`,
  t.\`task2\`,
  t.\`task3\`,
  t.\`task4\`,
  t.\`task5\`,
  t.\`task6\`,
  t.\`task7\`,
  TIMESTAMPDIFF(SECOND, t.\`task1\`, COALESCE(t.\`task3\`, p.\`waktu_dipanggil\`)) AS \`durasi_tunggu_detik\`,
  TIMESTAMPDIFF(SECOND, COALESCE(t.\`task3\`, p.\`waktu_dipanggil\`), COALESCE(t.\`task5\`, t.\`task2\`)) AS \`durasi_pelayanan_detik\`
FROM \`Pendaftaran\` AS p
LEFT JOIN \`Poli\` AS po ON po.\`kode_poli\` = p.\`poli\`
LEFT JOIN \`Task_Antrian\` AS t ON t.\`kodebooking\` = p.\`kodebooking\``,

  `DROP PROCEDURE IF EXISTS \`sp_reset_antrean_harian\``,

  `CREATE PROCEDURE \`sp_reset_antrean_harian\`()
BEGIN
  SELECT
    po.\`kode_poli\`,
    po.\`poli\` AS \`nama_poli\`,
    po.\`huruf_antrian\`,
    CURDATE() AS \`tanggal_operasional\`,
    COALESCE(MAX(p.\`noantripoli\`), 0) + 1 AS \`next_noantripoli\`
  FROM \`Poli\` AS po
  LEFT JOIN \`Pendaftaran\` AS p
    ON p.\`poli\` = po.\`kode_poli\`
   AND p.\`tanggalberobat\` = CURDATE()
  GROUP BY po.\`kode_poli\`, po.\`poli\`, po.\`huruf_antrian\`
  ORDER BY po.\`urutan\` ASC, po.\`poli\` ASC;
END`,

  `DROP EVENT IF EXISTS \`ev_reset_antrean_harian\``,

  `CREATE EVENT \`ev_reset_antrean_harian\`
  ON SCHEDULE EVERY 1 DAY
  STARTS (TIMESTAMP(CURRENT_DATE) + INTERVAL 1 DAY)
  DO CALL \`sp_reset_antrean_harian\`()`,

  `DROP TRIGGER IF EXISTS \`trg_log_insert_pendaftaran\``,

  `CREATE TRIGGER \`trg_log_insert_pendaftaran\`
AFTER INSERT ON \`Pendaftaran\`
FOR EACH ROW
BEGIN
  INSERT INTO \`Task_Antrian\` (\`kodebooking\`, \`tanggal\`, \`task1\`)
  VALUES (NEW.\`kodebooking\`, NEW.\`tanggalberobat\`, NOW(3))
  ON DUPLICATE KEY UPDATE
    \`task1\` = COALESCE(\`task1\`, NOW(3));
END`,

  `DROP TRIGGER IF EXISTS \`trg_log_status_pendaftaran\``,

  `CREATE TRIGGER \`trg_log_status_pendaftaran\`
AFTER UPDATE ON \`Pendaftaran\`
FOR EACH ROW
BEGIN
  IF NEW.\`status_pendaftaran\` <> OLD.\`status_pendaftaran\` THEN
    IF NEW.\`status_pendaftaran\` IN ('verified', 'Diverifikasi') THEN
      INSERT INTO \`Task_Antrian\` (\`kodebooking\`, \`tanggal\`, \`task2\`)
      VALUES (NEW.\`kodebooking\`, NEW.\`tanggalberobat\`, NOW(3))
      ON DUPLICATE KEY UPDATE \`task2\` = COALESCE(\`task2\`, NOW(3));
    ELSEIF NEW.\`status_pendaftaran\` IN ('called', 'Dipanggil') THEN
      INSERT INTO \`Task_Antrian\` (\`kodebooking\`, \`tanggal\`, \`task3\`)
      VALUES (NEW.\`kodebooking\`, NEW.\`tanggalberobat\`, NOW(3))
      ON DUPLICATE KEY UPDATE \`task3\` = COALESCE(\`task3\`, NOW(3));
    ELSEIF NEW.\`status_pendaftaran\` IN ('serving', 'Sedang Dilayani') THEN
      INSERT INTO \`Task_Antrian\` (\`kodebooking\`, \`tanggal\`, \`task4\`)
      VALUES (NEW.\`kodebooking\`, NEW.\`tanggalberobat\`, NOW(3))
      ON DUPLICATE KEY UPDATE \`task4\` = COALESCE(\`task4\`, NOW(3));
    ELSEIF NEW.\`status_pendaftaran\` IN ('done', 'Selesai') THEN
      INSERT INTO \`Task_Antrian\` (\`kodebooking\`, \`tanggal\`, \`task2\`, \`task5\`)
      VALUES (NEW.\`kodebooking\`, NEW.\`tanggalberobat\`, NOW(3), NOW(3))
      ON DUPLICATE KEY UPDATE
        \`task2\` = COALESCE(\`task2\`, NOW(3)),
        \`task5\` = COALESCE(\`task5\`, NOW(3));
    END IF;
  END IF;
END`
];

export async function applyDbObjects(client = prisma) {
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  for (const sql of DB_OBJECT_STATEMENTS) {
    const res = spawnSync(process.execPath, [prismaCli, 'db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'], {
      input: `${sql};`,
      encoding: 'utf8',
      env: process.env
    });
    if (res.status !== 0) {
      throw new Error((res.stderr || res.stdout || 'prisma db execute gagal').trim());
    }
  }
  let eventScheduler = 'UNKNOWN';
  try {
    const rows = await client.$queryRawUnsafe(`SHOW VARIABLES LIKE 'event_scheduler'`);
    eventScheduler = rows?.[0]?.Value ?? rows?.[0]?.value ?? 'UNKNOWN';
  } catch {
    // Abaikan jika hak akses tidak mengizinkan SHOW VARIABLES.
  }
  return { applied: DB_OBJECT_STATEMENTS.length, eventScheduler };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  try {
    const result = await applyDbObjects(prisma);
    console.log(`Objek database berhasil diterapkan (view, procedure, event, trigger). event_scheduler=${result.eventScheduler}`);
    if (String(result.eventScheduler).toUpperCase() !== 'ON') {
      console.warn('Peringatan: MySQL event_scheduler belum ON. Jalankan `SET GLOBAL event_scheduler = ON;` atau aktifkan di my.ini Laragon agar ev_reset_antrean_harian berjalan otomatis.');
    }
  } catch (error) {
    console.error(`Gagal menerapkan objek database: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
