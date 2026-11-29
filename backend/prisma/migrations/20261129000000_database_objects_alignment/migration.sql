-- Penyelarasan View vw_rekap_antrian_harian terhadap US-036:
-- durasi_tunggu_detik    = task1 -> task3 (fallback ke waktu_dipanggil)
-- durasi_pelayanan_detik = task3 (fallback waktu_dipanggil) -> task5 (fallback task2)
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
