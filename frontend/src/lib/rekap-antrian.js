// Penyusun isi lembar Rekap Antrian Pendaftaran Hari Ini yang dicetak dari Panel Loket (A4).
import { formatMenitDetik, hitungRataPelayanan } from '@/lib/pelayanan'
import { waktuCetakWib } from '@/lib/bukti-pendaftaran'

export const LABEL_STATUS = {
  waiting: 'Menunggu',
  called: 'Sedang dilayani',
  done: 'Selesai',
  skipped: 'Dilewati',
  cancelled: 'Batal',
}

// Status di lembar rekap; nomor yang pernah dilewati diberi keterangan berapa kali (Keputusan 21).
export function statusRekap(antrian) {
  const label = LABEL_STATUS[antrian.status_pendaftaran] || antrian.status_pendaftaran || '-'
  const lewati = Number(antrian.jumlah_lewati) || 0
  if (lewati === 0) return label
  return antrian.status_pendaftaran === 'skipped' ? `${label} (${lewati}×)` : `${label} (dilewati ${lewati}×)`
}

// Jam WIB (HH:MM) dari waktu ISO; '-' bila kosong.
export function jamWib(waktu) {
  if (!waktu) return '-'
  const tanggal = new Date(waktu)
  if (Number.isNaN(tanggal.getTime())) return '-'
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(tanggal)
}

function lamaPelayanan(antrian) {
  const mulai = antrian.task?.task2 || antrian.waktu_dipanggil
  const selesai = antrian.task?.task3
  if (antrian.status_pendaftaran !== 'done' || !mulai || !selesai) return '-'
  const detik = Math.round((new Date(selesai).getTime() - new Date(mulai).getTime()) / 1000)
  return Number.isFinite(detik) && detik >= 0 ? formatMenitDetik(detik) : '-'
}

export function susunRekapAntrian({ antrian = [], loket, petugas, waktu = new Date() }) {
  // Urutan tiket diambil (noindex) = urutan antrean bersama; jam tiket hanya sampai menit.
  const urut = [...antrian].sort(
    (a, b) =>
      (Number(a.noindex) || 0) - (Number(b.noindex) || 0) ||
      String(a.jamdatang || '').localeCompare(String(b.jamdatang || '')) ||
      String(a.tiketreg).localeCompare(String(b.tiketreg))
  )
  const hitung = (status) => antrian.filter((a) => a.status_pendaftaran === status).length
  return {
    judul: 'Rekap Antrian Pendaftaran Hari Ini',
    loket: loket || '-',
    petugas: petugas || '-',
    waktuCetak: waktuCetakWib(waktu),
    ringkasan: {
      total: antrian.length,
      menunggu: hitung('waiting'),
      dilayani: hitung('called'),
      selesai: hitung('done'),
      dilewati: hitung('skipped'),
      batal: hitung('cancelled'),
      rataPelayanan: hitungRataPelayanan(antrian).label,
    },
    baris: urut.map((a, i) => ({
      no: i + 1,
      nomor: a.tiketreg,
      jenis: String(a.jenisantrian || 'UMUM').toUpperCase() === 'BPJS' ? 'BPJS' : 'Umum',
      poli: a.poliRef?.poli || a.poli || '-',
      pasien: a.pasien?.nama || '-',
      status: statusRekap(a),
      jamTiket: a.jamdatang ? String(a.jamdatang).slice(0, 5) : '-',
      jamDipanggil: jamWib(a.task?.task2 || a.waktu_dipanggil),
      jamSelesai: a.status_pendaftaran === 'done' ? jamWib(a.task?.task3) : '-',
      lama: lamaPelayanan(a),
    })),
  }
}
