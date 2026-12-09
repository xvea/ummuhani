'use client'

// KELAS_ISIAN_DASAR tanpa lebar (untuk bilah filter); KELAS_ISIAN selebar wadah (formulir).
export const KELAS_ISIAN_DASAR =
  'rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-500'
export const KELAS_ISIAN = `w-full ${KELAS_ISIAN_DASAR}`

// Label + isian + pesan galat per isian (Figma "Validasi Form"): galat merah di bawah isian, keterangan abu-abu.
export default function IsianForm({ id, label, wajib = false, galat, keterangan, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-bold text-slate-700">
        {label} {wajib && <span className="text-red-500">*</span>}
      </label>
      {children}
      {galat ? (
        <p id={`${id}-galat`} className="mt-1 text-xs font-bold text-red-600">
          {galat}
        </p>
      ) : keterangan ? (
        <p className="mt-1 text-xs font-medium text-slate-500">{keterangan}</p>
      ) : null}
    </div>
  )
}

export function kelasIsian(galat) {
  return `${KELAS_ISIAN} ${galat ? 'border-red-500 focus:border-red-600' : ''}`
}
