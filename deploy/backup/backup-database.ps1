# Backup database Sistem Antrian (server Windows).
# Menyimpan seluruh tabel, view, trigger, procedure, dan event ke file .zip bertanggal,
# lalu menghapus backup yang lebih lama dari SimpanHari.
#
# Akun MySQL dibaca dari file kredensial (bukan ditulis di perintah), contoh C:\AntrianRS\backup.cnf:
#   [client]
#   user=antrian
#   password=PASSWORD_MYSQL
#
# Coba sekali:
#   powershell -ExecutionPolicy Bypass -File deploy\backup\backup-database.ps1
# Jadwal harian: Task Scheduler -> Create Basic Task -> Daily 23:30 -> Start a program:
#   powershell.exe  -ExecutionPolicy Bypass -File "C:\AntrianRS\ummuhani\deploy\backup\backup-database.ps1"
param(
  [string]$NamaDb = 'rs_ummu_hani',
  [string]$Folder = 'D:\Backup\AntrianRS',
  [int]$SimpanHari = 30,
  [string]$Kredensial = 'C:\AntrianRS\backup.cnf',
  [string]$MysqlDump = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe'
)
$ErrorActionPreference = 'Stop'

New-Item -ItemType Directory -Force -Path $Folder | Out-Null
$berkas = Join-Path $Folder ('{0}_{1}.sql' -f $NamaDb, (Get-Date -Format 'yyyy-MM-dd_HHmm'))

# --result-file dipakai (bukan tanda >) agar isi file tetap UTF-8; tanda > di PowerShell mengubahnya ke UTF-16.
& $MysqlDump "--defaults-extra-file=$Kredensial" --single-transaction --routines --triggers --events `
  --set-gtid-purged=OFF --no-tablespaces "--result-file=$berkas" $NamaDb
if ($LASTEXITCODE -ne 0) {
  # File setengah jadi dihapus agar tidak disangka backup yang utuh.
  Remove-Item $berkas -ErrorAction SilentlyContinue
  throw "mysqldump gagal (kode $LASTEXITCODE)"
}

Compress-Archive -Path $berkas -DestinationPath "$berkas.zip" -Force
Remove-Item $berkas

Get-ChildItem $Folder -Filter "$($NamaDb)_*.sql.zip" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$SimpanHari) } |
  Remove-Item
Write-Host "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Backup tersimpan: $berkas.zip"
