-- Selaraskan view rekap dengan kode task BPJS/Kemenkes (task1 ambil tiket, task2 dipanggil ke loket, task3 selesai di loket):
-- durasi_tunggu_detik    = task1 -> task2 (cadangan: waktu_dipanggil)
-- durasi_pelayanan_detik = task2 (cadangan: waktu_dipanggil) -> task3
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
  TIMESTAMPDIFF(SECOND, t.`task1`, COALESCE(t.`task2`, p.`waktu_dipanggil`)) AS `durasi_tunggu_detik`,
  TIMESTAMPDIFF(SECOND, COALESCE(t.`task2`, p.`waktu_dipanggil`), t.`task3`) AS `durasi_pelayanan_detik`
FROM `Pendaftaran` AS p
LEFT JOIN `Poli` AS po ON po.`kode_poli` = p.`poli`
LEFT JOIN `Task_Antrian` AS t ON t.`kodebooking` = p.`kodebooking`;
