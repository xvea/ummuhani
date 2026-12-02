-- Tanda "Tidak Hadir" dari petugas loket hanya berlaku untuk satu tanggal; besoknya dokter otomatis hadir lagi.
-- Kolom `aktif` tetap ada untuk dokter aktif/nonaktif yang diatur Admin.
ALTER TABLE `Dokter` ADD COLUMN `tidak_hadir_tanggal` DATE NULL;
