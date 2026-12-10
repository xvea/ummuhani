// `FOR UPDATE SKIP LOCKED` baru ada di MySQL 8.0 dan MariaDB 10.6. Server lama (misalnya MariaDB 10.4
// bawaan XAMPP) menolak perintah itu dengan galat sintaks, sehingga panggilan antrian harus memakai
// `FOR UPDATE` biasa: loket yang menekan bersamaan menunggu sebentar, lalu mendapat nomor berikutnya.
export function mendukungSkipLocked(versi) {
  const teks = String(versi ?? '');
  const mariadb = teks.match(/(\d+)\.(\d+)\.\d+-MariaDB/i);
  if (mariadb) {
    const [mayor, minor] = [Number(mariadb[1]), Number(mariadb[2])];
    return mayor > 10 || (mayor === 10 && minor >= 6);
  }
  if (/mariadb/i.test(teks)) return false;
  const mysql = teks.match(/^(\d+)\.(\d+)/);
  return mysql ? Number(mysql[1]) >= 8 : false;
}
