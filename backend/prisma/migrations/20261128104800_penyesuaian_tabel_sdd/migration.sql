-- Penyesuaian tabel terhadap SDD Bab 2 untuk alur final:
-- satu tiket, satu kali panggilan ke loket, nomor tiket huruf poli + 3 digit (A-033).
-- Data lama dipertahankan: kolom wajib baru diisi dulu sebelum dibuat NOT NULL.

-- DropForeignKey
ALTER TABLE `Task_Antrian` DROP FOREIGN KEY `Task_Antrian_kodebooking_tanggal_fkey`;

-- DropIndex (digantikan unique poli + tanggal + nomor di bawah)
DROP INDEX `Pendaftaran_tanggalberobat_poli_noantripoli_idx` ON `Pendaftaran`;

-- AlterTable
ALTER TABLE `User` ADD COLUMN `aktif` TINYINT NOT NULL DEFAULT 1,
    ADD COLUMN `loket` INTEGER NULL,
    ADD COLUMN `nip` VARCHAR(30) NULL,
    ADD COLUMN `terakhir_login` DATETIME(3) NULL;

-- AlterTable: huruf_antrian diisi dulu untuk poli yang sudah ada
ALTER TABLE `Poli` ADD COLUMN `huruf_antrian` VARCHAR(3) NULL,
    ADD COLUMN `kuota` INTEGER NULL,
    ADD COLUMN `lokasi` VARCHAR(100) NULL,
    ADD COLUMN `urutan` INTEGER NOT NULL DEFAULT 0,
    MODIFY `aktifonline` TINYINT NOT NULL DEFAULT 0;

-- Poli lama mendapat urutan 1, 2, 3, ... dan huruf A, B, C, ... (berdasarkan nama).
-- Lebih dari 26 poli: huruf diberi angka di belakang (A1, B1, ...). Admin dapat mengubahnya nanti.
UPDATE `Poli` AS po
JOIN (
  SELECT `kode_poli`, ROW_NUMBER() OVER (ORDER BY `poli`, `kode_poli`) AS rn FROM `Poli`
) AS urut ON urut.`kode_poli` = po.`kode_poli`
SET po.`urutan` = urut.rn,
    po.`huruf_antrian` = CONCAT(
      CHAR(64 + ((urut.rn - 1) % 26) + 1),
      IF(urut.rn > 26, CAST(FLOOR((urut.rn - 1) / 26) AS CHAR), '')
    );

ALTER TABLE `Poli` MODIFY `huruf_antrian` VARCHAR(3) NOT NULL;

-- AlterTable
ALTER TABLE `Pasien` ADD COLUMN `jenis_kelamin` CHAR(1) NULL,
    ADD COLUMN `nik` VARCHAR(16) NULL,
    ADD COLUMN `no_bpjs` VARCHAR(13) NULL;

-- AlterTable
ALTER TABLE `Dokter` ADD COLUMN `kode_poli` VARCHAR(20) NULL;

-- AlterTable: kodebooking diisi dulu untuk tiket yang sudah ada
ALTER TABLE `Pendaftaran` ADD COLUMN `jumlah_panggil` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `keterangan` VARCHAR(255) NULL,
    ADD COLUMN `kodebooking` VARCHAR(50) NULL,
    ADD COLUMN `loket` INTEGER NULL,
    ADD COLUMN `petugas` VARCHAR(50) NULL,
    ADD COLUMN `waktu_dipanggil` DATETIME(3) NULL;

UPDATE `Pendaftaran`
SET `kodebooking` = CONCAT(DATE_FORMAT(`tanggalberobat`, '%Y%m%d'), '-', `tiketreg`)
WHERE `kodebooking` IS NULL;

ALTER TABLE `Pendaftaran` MODIFY `kodebooking` VARCHAR(50) NOT NULL;

-- Task_Antrian lama memakai tiketreg; disambungkan ulang ke kodebooking pendaftaran.
UPDATE `Task_Antrian` AS t
JOIN `Pendaftaran` AS p ON p.`tiketreg` = t.`kodebooking` AND p.`tanggalberobat` = t.`tanggal`
SET t.`kodebooking` = p.`kodebooking`;

-- AlterTable
ALTER TABLE `Task_Antrian` DROP PRIMARY KEY,
    ADD PRIMARY KEY (`kodebooking`);

-- CreateTable
CREATE TABLE `Jadwal_Dokter` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kodedokter` VARCHAR(50) NOT NULL,
    `hari` TINYINT NOT NULL,
    `jam_mulai` VARCHAR(5) NOT NULL,
    `jam_selesai` VARCHAR(5) NOT NULL,
    `kuota` INTEGER NULL,

    INDEX `Jadwal_Dokter_hari_idx`(`hari`),
    UNIQUE INDEX `Jadwal_Dokter_kodedokter_hari_jam_mulai_key`(`kodedokter`, `hari`, `jam_mulai`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `User_nip_key` ON `User`(`nip`);

-- CreateIndex
CREATE UNIQUE INDEX `Poli_huruf_antrian_key` ON `Poli`(`huruf_antrian`);

-- CreateIndex
CREATE INDEX `Poli_urutan_idx` ON `Poli`(`urutan`);

-- CreateIndex
CREATE UNIQUE INDEX `Pasien_nik_key` ON `Pasien`(`nik`);

-- CreateIndex
CREATE UNIQUE INDEX `Pasien_no_bpjs_key` ON `Pasien`(`no_bpjs`);

-- CreateIndex
CREATE INDEX `Dokter_kode_poli_idx` ON `Dokter`(`kode_poli`);

-- CreateIndex
CREATE UNIQUE INDEX `Pendaftaran_kodebooking_key` ON `Pendaftaran`(`kodebooking`);

-- CreateIndex
CREATE INDEX `Pendaftaran_tanggalberobat_status_pendaftaran_idx` ON `Pendaftaran`(`tanggalberobat`, `status_pendaftaran`);

-- CreateIndex
CREATE INDEX `Pendaftaran_petugas_idx` ON `Pendaftaran`(`petugas`);

-- CreateIndex
CREATE UNIQUE INDEX `Pendaftaran_poli_tanggalberobat_noantripoli_key` ON `Pendaftaran`(`poli`, `tanggalberobat`, `noantripoli`);

-- CreateIndex
CREATE INDEX `Task_Antrian_tanggal_idx` ON `Task_Antrian`(`tanggal`);

-- AddForeignKey
ALTER TABLE `Dokter` ADD CONSTRAINT `Dokter_kode_poli_fkey` FOREIGN KEY (`kode_poli`) REFERENCES `Poli`(`kode_poli`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Jadwal_Dokter` ADD CONSTRAINT `Jadwal_Dokter_kodedokter_fkey` FOREIGN KEY (`kodedokter`) REFERENCES `Dokter`(`kodedokter`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Pendaftaran` ADD CONSTRAINT `Pendaftaran_petugas_fkey` FOREIGN KEY (`petugas`) REFERENCES `User`(`login`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Task_Antrian` ADD CONSTRAINT `Task_Antrian_kodebooking_fkey` FOREIGN KEY (`kodebooking`) REFERENCES `Pendaftaran`(`kodebooking`) ON DELETE CASCADE ON UPDATE CASCADE;

-- View rekap harian (SDD 2.3), diselaraskan dengan alur satu kali panggilan ke loket:
-- waktu tunggu   = tiket diambil (task1) -> dipanggil ke loket (waktu_dipanggil)
-- durasi layanan = dipanggil ke loket -> selesai didaftarkan petugas (task2)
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
  TIMESTAMPDIFF(SECOND, t.`task1`, p.`waktu_dipanggil`) AS `durasi_tunggu_detik`,
  TIMESTAMPDIFF(SECOND, p.`waktu_dipanggil`, t.`task2`) AS `durasi_pelayanan_detik`
FROM `Pendaftaran` AS p
LEFT JOIN `Poli` AS po ON po.`kode_poli` = p.`poli`
LEFT JOIN `Task_Antrian` AS t ON t.`kodebooking` = p.`kodebooking`;
