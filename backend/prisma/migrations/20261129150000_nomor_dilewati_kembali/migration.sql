-- Keputusan 21: nomor yang dilewati kembali ke antrean, paling banyak dilewati beberapa kali lalu berstatus Batal (cancelled).
-- AlterTable
ALTER TABLE `Pendaftaran` ADD COLUMN `jumlah_lewati` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `waktu_dilewati` DATETIME(3) NULL;
