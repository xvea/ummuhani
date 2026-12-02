#!/usr/bin/env bash
# Backup database Sistem Antrian (server Linux).
# Menyimpan seluruh tabel, view, trigger, procedure, dan event ke file .sql.gz bertanggal,
# lalu menghapus backup yang lebih lama dari SIMPAN_HARI.
#
# Akun MySQL dibaca dari file kredensial (bukan ditulis di perintah), contoh /etc/antrian-rs/backup.cnf:
#   [client]
#   user=antrian
#   password=PASSWORD_MYSQL
# lalu: sudo chmod 600 /etc/antrian-rs/backup.cnf
#
# Jadwal harian pukul 23.30 (crontab -e):
#   30 23 * * * /opt/antrian-rs/deploy/backup/backup-database.sh >> /var/log/antrian-backup.log 2>&1
set -euo pipefail

NAMA_DB="${NAMA_DB:-rs_ummu_hani}"
FOLDER="${FOLDER_BACKUP:-/var/backups/antrian-rs}"
SIMPAN_HARI="${SIMPAN_HARI:-30}"
KREDENSIAL="${KREDENSIAL_MYSQL:-/etc/antrian-rs/backup.cnf}"

mkdir -p "$FOLDER"
BERKAS="$FOLDER/${NAMA_DB}_$(date +%Y-%m-%d_%H%M).sql.gz"
# File setengah jadi dihapus bila backup gagal (contoh: password salah, MySQL mati).
trap 'rm -f "$BERKAS.tmp"' ERR

mysqldump --defaults-extra-file="$KREDENSIAL" --single-transaction --routines --triggers --events \
  --set-gtid-purged=OFF --no-tablespaces "$NAMA_DB" | gzip > "$BERKAS.tmp"
mv "$BERKAS.tmp" "$BERKAS"

find "$FOLDER" -name "${NAMA_DB}_*.sql.gz" -mtime +"$SIMPAN_HARI" -delete
echo "$(date '+%Y-%m-%d %H:%M:%S') Backup tersimpan: $BERKAS"
