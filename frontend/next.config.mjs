// Alamat Backend yang dihubungi oleh server Next.js (bukan oleh browser).
// Diatur lewat BACKEND_URL di .env.local; bawaan untuk development lokal.
const backendUrl = (process.env.BACKEND_URL || 'http://localhost:3001').replace(/\/$/, '')

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Socket.io memakai alamat berakhiran garis miring (/socket.io/), jangan dialihkan.
  skipTrailingSlashRedirect: true,
  // Halaman utama diarahkan ke login petugas/admin; Kiosk dan Display TV dibuka lewat alamatnya sendiri.
  // Dilakukan di sini (bukan redirect() di page.js) agar tidak mengganggu prerender Cache Components.
  async redirects() {
    return [{ source: '/', destination: '/login', permanent: false }]
  },
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${backendUrl}/api/:path*` },
      // Socket.io selalu memakai /socket.io/ (dengan garis miring di akhir).
      { source: '/socket.io/', destination: `${backendUrl}/socket.io/` },
      { source: '/socket.io/:path+', destination: `${backendUrl}/socket.io/:path+` },
    ]
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
