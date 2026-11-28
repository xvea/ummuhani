import { NextResponse } from 'next/server'

// Proteksi halaman dashboard (FR-01, Activity Diagram #7 "Melakukan Autentikasi").
// Sesi disimpan Backend di cookie HttpOnly; keabsahannya selalu ditanyakan ke Backend
// (GET /api/auth/me), sehingga token kedaluwarsa, sesi yang diganti login di perangkat lain,
// atau akun yang dinonaktifkan Admin langsung diarahkan ke halaman login.
const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:3001').replace(/\/$/, '')
// Harus sama dengan COOKIE_NAME di .env Backend.
const COOKIE_NAME = process.env.COOKIE_NAME || 'rs_queue_token'

const DASHBOARD = { admin: '/dashboard/admin', petugas: '/dashboard/petugas' }

// Hasil: { status: 'tanpa-sesi' } | { status: 'tidak-valid' } | { status: 'terputus' } | { status: 'valid', user }
async function periksaSesi(request) {
  if (!request.cookies.get(COOKIE_NAME)?.value) return { status: 'tanpa-sesi' }
  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
      headers: { cookie: request.headers.get('cookie') },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (res.status === 401 || res.status === 403 || res.status === 404) return { status: 'tidak-valid' }
    if (!res.ok) return { status: 'terputus' }
    const body = await res.json()
    const user = body?.data
    if (!DASHBOARD[user?.grupuser]) return { status: 'tidak-valid' }
    return { status: 'valid', user }
  } catch {
    return { status: 'terputus' }
  }
}

function alihkan(request, path, { hapusCookie = false } = {}) {
  const res = NextResponse.redirect(new URL(path, request.url))
  if (hapusCookie) res.cookies.delete(COOKIE_NAME)
  return res
}

export async function proxy(request) {
  const { pathname } = request.nextUrl
  const sesi = await periksaSesi(request)

  if (pathname === '/login') {
    if (sesi.status === 'valid') return alihkan(request, DASHBOARD[sesi.user.grupuser])
    const res = NextResponse.next()
    if (sesi.status === 'tidak-valid') res.cookies.delete(COOKIE_NAME)
    return res
  }

  // Semua halaman /dashboard/...
  if (sesi.status === 'tanpa-sesi') return alihkan(request, '/login')
  if (sesi.status === 'tidak-valid') return alihkan(request, '/login?sesi=berakhir', { hapusCookie: true })
  if (sesi.status === 'terputus') return alihkan(request, '/login?server=terputus')

  const tujuan = DASHBOARD[sesi.user.grupuser]
  // /dashboard, atau halaman milik role lain → dashboard sesuai role.
  if (pathname !== tujuan && !pathname.startsWith(`${tujuan}/`)) return alihkan(request, tujuan)
  return NextResponse.next()
}

export const config = {
  // Hanya halaman yang perlu login. Kiosk, Display, /api, dan /socket.io tidak melewati proxy ini.
  matcher: ['/login', '/dashboard', '/dashboard/:path*'],
}
