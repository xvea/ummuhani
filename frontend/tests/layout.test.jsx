import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font-uji' }) }))

const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect: (path) => redirect(path) }))

describe('Tata letak dasar', () => {
  it('memakai judul sistem dan bahasa Indonesia, bukan bawaan template', async () => {
    const { default: RootLayout, metadata } = await import('@/app/layout')
    expect(metadata.title).toBe('Sistem Antrian RS Ummu Hani')

    const html = RootLayout({ children: null })
    expect(html.props.lang).toBe('id')
  })

  it('tidak mengunduh font dari Google saat build (server RS tanpa internet)', () => {
    const layout = readFileSync('src/app/layout.js', 'utf8')
    expect(layout).not.toMatch(/next\/font\/google/)
  })

  it('halaman utama diarahkan ke halaman login', async () => {
    const { default: Home } = await import('@/app/page')
    Home()
    expect(redirect).toHaveBeenCalledWith('/login')
  })
})
