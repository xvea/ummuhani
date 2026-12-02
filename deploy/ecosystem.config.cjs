// Konfigurasi PM2 untuk server RS: menjalankan Backend dan Frontend sebagai layanan
// yang otomatis dinyalakan ulang bila berhenti.
// Jalankan dari folder repo:  pm2 start deploy/ecosystem.config.cjs
const path = require('node:path')

const root = path.join(__dirname, '..')

module.exports = {
  apps: [
    {
      name: 'antrian-backend',
      cwd: path.join(root, 'backend'),
      script: 'src/server.js',
      // Alamat, port, database, dan rahasia dibaca dari backend/.env
      env: { NODE_ENV: 'production' },
      max_memory_restart: '500M',
      time: true,
    },
    {
      name: 'antrian-frontend',
      cwd: path.join(root, 'frontend'),
      script: 'node_modules/next/dist/bin/next',
      // Hanya menerima koneksi dari komputer ini; perangkat lain masuk lewat Nginx (HTTPS).
      args: 'start -H 127.0.0.1 -p 3000',
      env: { NODE_ENV: 'production' },
      max_memory_restart: '700M',
      time: true,
    },
  ],
}
