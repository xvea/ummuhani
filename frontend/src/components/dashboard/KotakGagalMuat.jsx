'use client'

// Data yang gagal dimuat tidak boleh tampil seolah kosong: kotak merah + alasan + Coba Lagi.
export default function KotakGagalMuat({ judul = 'Data tidak dapat dimuat', pesan, onCobaLagi, memuat = false, testId }) {
  return (
    <div
      role="alert"
      data-testid={testId}
      className="kotak-timbul timbul-merah flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-8"
    >
      <div>
        <p className="text-base font-extrabold text-red-800">{judul}</p>
        {pesan && <p className="mt-1 text-sm font-semibold text-red-700">{pesan}</p>}
      </div>
      {onCobaLagi && (
        <button
          type="button"
          onClick={onCobaLagi}
          disabled={memuat}
          className="interaksi-rs rounded-xl bg-red-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-red-800 disabled:opacity-50"
        >
          {memuat ? 'Memuat...' : 'Coba Lagi'}
        </button>
      )}
    </div>
  )
}

// Pesan galat yang mudah dipahami dari jawaban axios.
export function pesanGagal(err) {
  return (
    err?.response?.data?.message ||
    (err?.response ? 'Server menolak permintaan.' : 'Server tidak dapat dihubungi. Periksa jaringan atau server.')
  )
}
