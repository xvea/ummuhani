'use client'

import { useSyncExternalStore } from 'react'
import { bacaKioskId, KIOSK_ID_BAWAAN, langgananKioskId } from '@/lib/kiosk'

export default function KioskId() {
  const id = useSyncExternalStore(langgananKioskId, bacaKioskId, () => KIOSK_ID_BAWAAN)
  return (
    <span className="font-bold tracking-wide text-[#334155]" data-testid="kiosk-id">
      KIOSK ID: {id}
    </span>
  )
}
