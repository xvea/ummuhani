'use client'

import { speakIndonesianTts } from '@/lib/tts'

export default function DisplayAudioFooterBar({ loketLabel }) {
  const handleTestVoice = () => {
    speakIndonesianTts(
      `Uji coba suara panggilan. Nomor antrian A-033, silakan menuju ${loketLabel || 'Loket 01'} Pendaftaran.`,
      { page: '/dashboard/petugas/antrian' }
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white bg-white/95 px-5 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#005A8A] text-white">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <rect x="2" y="4" width="20" height="14" rx="2" strokeWidth="2" />
            <path strokeLinecap="round" strokeWidth="2" d="M8 21h8M12 18v3" />
          </svg>
        </div>
        <div>
          <p className="text-xs font-black text-slate-800">Display Audio & Monitor Hall Sentral</p>
          <p className="text-[11px] font-medium text-slate-500">
            Suara panggilan otomatis Bahasa Indonesia aktif • {loketLabel || 'Loket 01'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleTestVoice}
        className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-extrabold text-slate-700 transition hover:bg-emerald-50 hover:text-[#0D631B]"
      >
        Uji Coba Suara Chime
      </button>
    </div>
  )
}
