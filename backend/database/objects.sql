-- Database Objects Sistem Antrian RS Ummu Hani (US-036, US-037, US-038)
-- Dapat diterapkan via MySQL Workbench / CLI, atau via `pnpm db:objects` (menggunakan Prisma Client).
-- Catatan Laragon MySQL: pastikan `event_scheduler = ON` di my.ini atau jalankan `SET GLOBAL event_scheduler = ON;`.

-- ============================================================================
-- 1. VIEW: vw_rekap_antrian_harian (US-036)
-- ============================================================================
-- Durasi tunggu   = task1 -> task3 (fallback ke waktu_dipanggil)
-- Durasi pelayanan = task3 (fallback waktu_dipanggil) -> task5 (fallback task2)
CREATE OR REPLACE VIEW `vw_rekap_antrian_harian` AS
SELECT
  p.`noindex`,
  p.`kodebooking`,
  p.`tiketreg`,
  p.`noantripoli`,
  p.`tanggalberobat`,
  p.`norm`,
  p.`poli`,
  po.`poli` AS `nama_poli`,
  p.`dokter`,
  p.`jamdatang`,
  p.`jenisantrian`,
  p.`status_pendaftaran`,
  p.`loket`,
  p.`petugas`,
  p.`jumlah_panggil`,
  p.`waktu_dipanggil`,
  t.`task1`,
  t.`task2`,
  t.`task3`,
  t.`task4`,
  t.`task5`,
  t.`task6`,
  t.`task7`,
  TIMESTAMPDIFF(SECOND, t.`task1`, COALESCE(t.`task3`, p.`waktu_dipanggil`)) AS `durasi_tunggu_detik`,
  TIMESTAMPDIFF(SECOND, COALESCE(t.`task3`, p.`waktu_dipanggil`), COALESCE(t.`task5`, t.`task2`)) AS `durasi_pelayanan_detik`
FROM `Pendaftaran` AS p
LEFT JOIN `Poli` AS po ON po.`kode_poli` = p.`poli`
LEFT JOIN `Task_Antrian` AS t ON t.`kodebooking` = p.`kodebooking`;

-- ============================================================================
-- 2. STORED PROCEDURE: sp_reset_antrean_harian (US-037)
-- ============================================================================
-- Penomoran antrian harian direset secara logis berdasarkan tanggal operasional (CURDATE())
-- tanpa menghapus data histori hari sebelumnya. Procedure ini mengembalikan nomor berikutnya
-- per poli untuk hari ini (bernilai 1 pada hari baru).
DROP PROCEDURE IF EXISTS `sp_reset_antrean_harian`;
DELIMITER //
CREATE PROCEDURE `sp_reset_antrean_harian`()
BEGIN
  SELECT
    po.`kode_poli`,
    po.`poli` AS `nama_poli`,
    po.`huruf_antrian`,
    CURDATE() AS `tanggal_operasional`,
    COALESCE(MAX(p.`noantripoli`), 0) + 1 AS `next_noantripoli`
  FROM `Poli` AS po
  LEFT JOIN `Pendaftaran` AS p
    ON p.`poli` = po.`kode_poli`
   AND p.`tanggalberobat` = CURDATE()
  GROUP BY po.`kode_poli`, po.`poli`, po.`huruf_antrian`
  ORDER BY po.`urutan` ASC, po.`poli` ASC;
END //
DELIMITER ;

-- ============================================================================
-- 3. MYSQL EVENT: ev_reset_antrean_harian (US-037)
-- ============================================================================
DROP EVENT IF EXISTS `ev_reset_antrean_harian`;
CREATE EVENT `ev_reset_antrean_harian`
  ON SCHEDULE EVERY 1 DAY
  STARTS (TIMESTAMP(CURRENT_DATE) + INTERVAL 1 DAY)
  DO CALL `sp_reset_antrean_harian`();

-- ============================================================================
-- 4. TRIGGERS: trg_log_insert_pendaftaran & trg_log_status_pendaftaran (US-038)
-- ============================================================================
DROP TRIGGER IF EXISTS `trg_log_insert_pendaftaran`;
DELIMITER //
CREATE TRIGGER `trg_log_insert_pendaftaran`
AFTER INSERT ON `Pendaftaran`
FOR EACH ROW
BEGIN
  INSERT INTO `Task_Antrian` (`kodebooking`, `tanggal`, `task1`)
  VALUES (NEW.`kodebooking`, NEW.`tanggalberobat`, NOW(3))
  ON DUPLICATE KEY UPDATE
    `task1` = COALESCE(`task1`, NOW(3));
END //
DELIMITER ;

DROP TRIGGER IF EXISTS `trg_log_status_pendaftaran`;
DELIMITER //
CREATE TRIGGER `trg_log_status_pendaftaran`
AFTER UPDATE ON `Pendaftaran`
FOR EACH ROW
BEGIN
  IF NEW.`status_pendaftaran` <> OLD.`status_pendaftaran` THEN
    IF NEW.`status_pendaftaran` IN ('verified', 'Diverifikasi') THEN
      INSERT INTO `Task_Antrian` (`kodebooking`, `tanggal`, `task2`)
      VALUES (NEW.`kodebooking`, NEW.`tanggalberobat`, NOW(3))
      ON DUPLICATE KEY UPDATE `task2` = COALESCE(`task2`, NOW(3));
    ELSEIF NEW.`status_pendaftaran` IN ('called', 'Dipanggil') THEN
      INSERT INTO `Task_Antrian` (`kodebooking`, `tanggal`, `task3`)
      VALUES (NEW.`kodebooking`, NEW.`tanggalberobat`, NOW(3))
      ON DUPLICATE KEY UPDATE `task3` = COALESCE(`task3`, NOW(3));
    ELSEIF NEW.`status_pendaftaran` IN ('serving', 'Sedang Dilayani') THEN
      INSERT INTO `Task_Antrian` (`kodebooking`, `tanggal`, `task4`)
      VALUES (NEW.`kodebooking`, NEW.`tanggalberobat`, NOW(3))
      ON DUPLICATE KEY UPDATE `task4` = COALESCE(`task4`, NOW(3));
    ELSEIF NEW.`status_pendaftaran` IN ('done', 'Selesai') THEN
      INSERT INTO `Task_Antrian` (`kodebooking`, `tanggal`, `task2`, `task5`)
      VALUES (NEW.`kodebooking`, NEW.`tanggalberobat`, NOW(3), NOW(3))
      ON DUPLICATE KEY UPDATE
        `task2` = COALESCE(`task2`, NOW(3)),
        `task5` = COALESCE(`task5`, NOW(3));
    END IF;
  END IF;
END //
DELIMITER ;
