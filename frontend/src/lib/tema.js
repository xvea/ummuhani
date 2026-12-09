// Tema Dashboard Petugas & Admin: 'terang' (bawaan) atau 'gelap'.
// Tema ditandai di <html data-tema="..."> dan disimpan per komputer (localStorage). Warna diatur lewat token CSS
// di globals.css (.tema-dashboard), jadi pergantian tema tidak perlu me-render ulang halaman.

export const KUNCI_TEMA = 'tema-dashboard'

// Skrip kecil yang dijalankan sebelum halaman tampil agar tidak ada kedipan tema terang saat tema gelap dipilih.
// Dipasang di <head> root layout (src/app/layout.js); hanya berlaku di halaman /dashboard.
export const SKRIP_TEMA_AWAL = `try{if(location.pathname.indexOf('/dashboard')===0){document.documentElement.dataset.tema=localStorage.getItem('${KUNCI_TEMA}')==='gelap'?'gelap':'terang'}}catch(e){document.documentElement.dataset.tema='terang'}`

const pendengar = new Set()

export function temaSekarang() {
  if (typeof document === 'undefined') return 'terang'
  return document.documentElement.dataset.tema === 'gelap' ? 'gelap' : 'terang'
}

export function langgananTema(callback) {
  pendengar.add(callback)
  return () => pendengar.delete(callback)
}

function beriTahu() {
  pendengar.forEach((callback) => callback())
}

function terapkanTema(tema) {
  document.documentElement.dataset.tema = tema
  try {
    window.localStorage.setItem(KUNCI_TEMA, tema)
  } catch {
    // Penyimpanan browser tidak tersedia: tema tetap berganti untuk sesi ini.
  }
  beriTahu()
}

// Dipanggil saat dashboard dibuka: memakai tema yang tersimpan di komputer ini, bawaannya Terang
// (tidak mengikuti mode gelap Windows, keputusan pengguna 29 Nov 2026).
export function muatTemaTersimpan() {
  let tersimpan = null
  try {
    tersimpan = window.localStorage.getItem(KUNCI_TEMA)
  } catch {
    tersimpan = null
  }
  document.documentElement.dataset.tema = tersimpan === 'gelap' ? 'gelap' : 'terang'
  beriTahu()
}

// Mengganti tema. Tema baru muncul sebagai lingkaran dari titik `asal` (tengah sakelar) lalu menyebar ke seluruh layar.
// Browser tanpa View Transitions atau pengguna dengan "kurangi animasi" langsung berganti tanpa animasi.
export function gantiTema(asal) {
  const baru = temaSekarang() === 'gelap' ? 'terang' : 'gelap'
  const kurangiAnimasi = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (typeof document.startViewTransition !== 'function' || kurangiAnimasi) {
    terapkanTema(baru)
    return baru
  }

  const x = asal?.x ?? window.innerWidth
  const y = asal?.y ?? 0
  const jariJari = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const transisi = document.startViewTransition(() => terapkanTema(baru))
  transisi.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${jariJari}px at ${x}px ${y}px)`] },
        { duration: 600, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
      )
    })
    .catch(() => {})
  return baru
}
