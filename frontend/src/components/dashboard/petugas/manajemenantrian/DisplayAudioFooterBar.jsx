'use client'

import { speakIndonesianTts } from '@/lib/tts'

export default function DisplayAudioFooterBar({ loketLabel }) {
  const handleTestVoice = () => {
    speakIndonesianTts(
      `Uji coba suara panggilan. Nomor antrian A-033, silakan menuju ${loketLabel || 'Loket 01'}.`,
      { page: '/dashboard/petugas/antrian' }
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 kotak-timbul rounded-2xl px-5 py-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#005A8A] text-white">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <rect x="2" y="4" width="20" height="14" rx="2" strokeWidth="2" />
            <path strokeLinecap="round" strokeWidth="2" d="M8 21h8M12 18v3" />
          </svg>
        </div>
        <div>
          <p className="text-sm font-black text-slate-800">Suara Panggilan & Layar TV Ruang Tunggu</p>
          <p className="text-sm font-medium text-slate-600">
            Suara panggilan otomatis Bahasa Indonesia aktif • {loketLabel || 'Loket 01'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleTestVoice}
        className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2 text-sm font-extrabold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-emerald-50 hover:text-[#0D631B]"
      >
        Uji Coba Suara Panggilan
      </button>
    </div>
  )
}
