'use client'

import { useSesi } from '@/components/dashboard/DashboardShell'
import { formatLoket } from '@/components/dashboard/menu'
import BuktiPendaftaranCetak from '@/components/dashboard/petugas/pendaftaranpasien/BuktiPendaftaranCetak'
import ActiveTicketHeaderBar from '@/components/dashboard/petugas/pendaftaranpasien/ActiveTicketHeaderBar'
import ClinicDoctorFormCard from '@/components/dashboard/petugas/pendaftaranpasien/ClinicDoctorFormCard'
import PatientIdentityFormCard from '@/components/dashboard/petugas/pendaftaranpasien/PatientIdentityFormCard'
import PatientLookupSection from '@/components/dashboard/petugas/pendaftaranpasien/PatientLookupSection'
import RegistrationActionFooter from '@/components/dashboard/petugas/pendaftaranpasien/RegistrationActionFooter'
import api, { sesiBerakhir } from '@/lib/api'
import { susunBuktiPendaftaran } from '@/lib/bukti-pendaftaran'
import { useEffect, useState } from 'react'

function getTodayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
}

function createInitialForm(todayIso = '') {
  return {
    norm: '',
    nama: '',
    nik: '',
    noBpjs: '',
    tanggalLahir: '',
    telepon: '',
    alamat: '',
    jenisPenjamin: 'BPJS',
    poli: '',
    dokter: '',
    tanggalBerobat: todayIso,
    keterangan: '',
  }
}

export default function PendaftaranPasienPage() {
  const { user } = useSesi()
  const [mode, setMode] = useState('lama')
  const [normQuery, setNormQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [foundPatient, setFoundPatient] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [polies, setPolies] = useState([])
  const [activeTicket, setActiveTicket] = useState(null)
  const [form, setForm] = useState(() => createInitialForm(''))
  const [todayIso, setTodayIso] = useState('')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [bukti, setBukti] = useState(null)

  // Cetak dipanggil setelah lembar bukti tampil di layar (bukan di tengah proses simpan), agar yang tercetak
  // adalah Bukti Pendaftaran yang sudah lengkap, bukan tampilan halaman yang belum diperbarui.
  useEffect(() => {
    if (!bukti) return undefined
    const selesai = () => setBukti(null)
    window.addEventListener('afterprint', selesai)
    window.print()
    return () => window.removeEventListener('afterprint', selesai)
  }, [bukti])

  useEffect(() => {
    const id = setTimeout(() => {
      const today = getTodayIso()
      setTodayIso(today)
      setForm((prev) => (prev.tanggalBerobat ? prev : { ...prev, tanggalBerobat: today }))
    }, 0)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [poliRes, antrianRes] = await Promise.all([
          api.get('/poli'),
          api.get('/antrian?status=called').catch(() => ({ data: { data: [] } })),
        ])
        if (!active) return

        const poliData = poliRes.data?.data || []
        setPolies(Array.isArray(poliData) ? poliData : [])

        const calledRows = antrianRes.data?.data || []
        const current = Array.isArray(calledRows) ? calledRows[0] || null : null
        setActiveTicket(current)
        if (current?.poli) {
          setForm((prev) => ({
            ...prev,
            poli: prev.poli || current.poli,
            jenisPenjamin: (current.jenisantrian || 'BPJS').toLowerCase() === 'bpjs' ? 'BPJS' : 'Umum',
          }))
        }
      } catch (err) {
        // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
        if (!sesiBerakhir(err)) console.error('Gagal memuat data awal pendaftaran:', err)
      }
    })()

    return () => {
      active = false
    }
  }, [])

  const loketLabel = formatLoket(user?.loket) || 'Loket 01'

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSearchPatient = async () => {
    const trimmed = normQuery.trim()
    if (!trimmed) return

    setSearching(true)
    setLookupError('')
    setFoundPatient(null)

    try {
      const res = await api.get(`/pasien/${encodeURIComponent(trimmed)}`)
      const pasien = res.data?.data
      if (pasien) {
        setFoundPatient(pasien)
        setForm((prev) => ({
          ...prev,
          norm: pasien.norm || trimmed,
          nama: pasien.nama || prev.nama,
        }))
      }
    } catch (err) {
      setLookupError(err?.response?.data?.message || 'Pasien tidak ditemukan berdasarkan nomor rekam medis.')
    } finally {
      setSearching(false)
    }
  }

  const handleReset = () => {
    setForm(createInitialForm(todayIso))
    setFoundPatient(null)
    setLookupError('')
    setNormQuery('')
    setFeedback(null)
  }

  const handleSubmit = async (shouldPrint) => {
    setFeedback(null)
    if (!form.nama.trim() || !form.poli) {
      setFeedback({
        type: 'error',
        message: 'Nama Lengkap Pasien dan Poliklinik Tujuan wajib diisi terlebih dahulu.',
      })
      return
    }

    setSaving(true)
    try {
      if (!activeTicket) {
        await api.post('/antrian', {
          poli: form.poli,
          norm: form.norm || null,
          jenisantrian: form.jenisPenjamin,
        })
      }

      setFeedback({
        type: 'success',
        message: shouldPrint
          ? 'Data pendaftaran tersimpan dan bukti pendaftaran siap dicetak.'
          : 'Data pendaftaran pasien berhasil disimpan.',
      })

      if (shouldPrint) {
        setBukti(
          susunBuktiPendaftaran({
            form,
            poli: polies.find((p) => p.kode_poli === form.poli),
            tiket: activeTicket,
            loket: loketLabel,
            petugas: user?.namalengkap,
            pasienBaru: mode === 'baru',
            tanggalHariIni: todayIso,
          })
        )
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Gagal menyimpan pendaftaran pasien.',
      })
    } finally {
      setSaving(false)
    }
  }


  return (
    <section className="space-y-5">
      <ActiveTicketHeaderBar activeTicket={activeTicket} loketLabel={loketLabel} />

      <PatientLookupSection
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode)
          setLookupError('')
          if (nextMode === 'baru') setFoundPatient(null)
        }}
        normQuery={normQuery}
        onNormQueryChange={setNormQuery}
        onSearch={handleSearchPatient}
        searching={searching}
        foundPatient={foundPatient}
        lookupError={lookupError}
      />

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-[#0D631B]'
          }`}
        >
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-4 opacity-75 hover:opacity-100">
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <PatientIdentityFormCard form={form} todayIso={todayIso} onChange={handleFieldChange} mode={mode} />
        <ClinicDoctorFormCard form={form} polies={polies} onChange={handleFieldChange} />
      </div>

      <RegistrationActionFooter
        activeTicket={activeTicket}
        loketLabel={loketLabel}
        petugasName={user?.namalengkap}
        saving={saving}
        onReset={handleReset}
        onSaveOnly={() => handleSubmit(false)}
        onSaveAndPrint={() => handleSubmit(true)}
      />

      <BuktiPendaftaranCetak bukti={bukti} />
    </section>
  )
}
