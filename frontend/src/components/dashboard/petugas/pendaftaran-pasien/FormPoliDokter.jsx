'use client'

import { formatTanggalIndonesia } from '@/lib/bukti-pendaftaran'
import { labelDokter } from '@/lib/pendaftaran'

function keteranganDokter({ status, data }) {
  if (status === 'memuat') return 'Memuat jadwal dokter hari ini…'
  if (status === 'gagal') return 'Jadwal dokter tidak dapat dimuat. Pasien tetap bisa didaftarkan ke dokter jaga poliklinik.'
  if (status !== 'siap') return ''
  if (!data?.length) return 'Tidak ada jadwal dokter poli ini hari ini; pasien dilayani dokter jaga poliklinik.'
  const tidakHadir = data.filter((d) => !d.hadir).length
  return tidakHadir ? `${tidakHadir} dokter ditandai tidak hadir hari ini dan tidak bisa dipilih.` : ''
}

export default function FormPoliDokter({
  form,
  namaPoli,
  daftarDokter = { status: 'kosong', data: [] },
  peringatanDokter = '',
  onChange,
}) {
  return (
    <div className="kotak-timbul rounded-3xl p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1.5 rounded-full bg-sky-700" />
          <h2 className="text-base font-black text-slate-800">Tujuan Klinik & Dokter</h2>
        </div>
        <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">UNIT & PEMBAYARAN</span>
      </div>

      <div className="space-y-4">
        {/* Jenis Penjamin */}
        <div>
          <label className="mb-2 block text-xs font-bold text-slate-700">
            Jenis Penjamin / Cara Bayar <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border-[1.5px] p-3.5 transition ${
                form.jenisPenjamin === 'BPJS'
                  ? 'border-emerald-600 bg-emerald-50 shadow-[0_2px_0_rgba(13,99,27,0.3)]'
                  : 'border-slate-300 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="jenisPenjamin"
                value="BPJS"
                checked={form.jenisPenjamin === 'BPJS'}
                onChange={() => onChange('jenisPenjamin', 'BPJS')}
                className="mt-1 accent-[#0D631B]"
              />
              <div>
                <span className="block text-xs font-black text-slate-800">BPJS Kesehatan</span>
                <span className="block text-xs font-medium text-slate-500">Hak Kelas • Rujukan Faskes 1</span>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border-[1.5px] p-3.5 transition ${
                form.jenisPenjamin === 'Umum'
                  ? 'border-sky-600 bg-sky-50 shadow-[0_2px_0_rgba(0,90,138,0.3)]'
                  : 'border-slate-300 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="jenisPenjamin"
                value="Umum"
                checked={form.jenisPenjamin === 'Umum'}
                onChange={() => onChange('jenisPenjamin', 'Umum')}
                className="mt-1 accent-sky-700"
              />
              <div>
                <span className="block text-xs font-black text-slate-800">Pasien Umum</span>
                <span className="block text-xs font-medium text-slate-500">Mandiri / Tunai / QRIS</span>
              </div>
            </label>
          </div>
        </div>

        {/* Poliklinik Tujuan: mengikuti tiket Kiosk (Keputusan 20 B). Poli salah = pasien mengambil nomor baru. */}
        <div>
          <label htmlFor="poli-tujuan" className="mb-1.5 block text-xs font-bold text-slate-700">
            Poliklinik Tujuan
          </label>
          <input
            id="poli-tujuan"
            type="text"
            readOnly
            value={namaPoli || '-'}
            className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-700"
          />
          <p className="mt-1 text-xs font-medium text-slate-500">
            Sesuai tiket dari Kiosk. Bila poli tidak sesuai, pasien mengambil nomor antrian baru.
          </p>
        </div>

        {/* Dokter Pemeriksa: dokter poli ini yang praktik hari ini (jadwal dari database) */}
        <div>
          <label htmlFor="dokter-pemeriksa" className="mb-1.5 block text-xs font-bold text-slate-700">
            Dokter Pemeriksa & Jam Praktik
          </label>
          <select
            id="dokter-pemeriksa"
            value={form.dokter}
            onChange={(e) => onChange('dokter', e.target.value)}
            disabled={daftarDokter.status !== 'siap'}
            className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-500"
          >
            <option value="">Dokter jaga poliklinik</option>
            {(daftarDokter.data || []).map((d) => (
              <option key={d.kodedokter} value={d.kodedokter} disabled={!d.hadir}>
                {labelDokter(d)}
              </option>
            ))}
          </select>
          <p data-testid="info-dokter" className="mt-1 text-xs font-medium text-slate-500">
            {keteranganDokter(daftarDokter)}
          </p>
          {peringatanDokter && (
            <p
              role="status"
              data-testid="peringatan-dokter"
              className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800"
            >
              {peringatanDokter}
            </p>
          )}
        </div>

        {/* Tanggal Berobat: hari ini (Keputusan 20 D) */}
        <div>
          <label htmlFor="tanggal-berobat" className="mb-1.5 block text-xs font-bold text-slate-700">
            Tanggal Berobat
          </label>
          <input
            id="tanggal-berobat"
            type="text"
            readOnly
            value={formatTanggalIndonesia(form.tanggalBerobat)}
            className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-700"
          />
        </div>

        {/* Keterangan */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Keterangan / Keluhan Awal & Catatan Rujukan
          </label>
          <textarea
            rows={3}
            maxLength={255}
            value={form.keterangan}
            onChange={(e) => onChange('keterangan', e.target.value)}
            placeholder="Catatan keluhan awal atau nomor rujukan Faskes 1..."
            className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
          />
        </div>
      </div>
    </div>
  )
}
