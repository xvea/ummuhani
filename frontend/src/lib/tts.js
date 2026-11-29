import api from '@/lib/api'

const NATURAL_FEMALE_KEYWORDS = ['microsoft gadis', 'gadis online', 'google bahasa indonesia']
const FEMALE_ID_KEYWORDS = ['gadis', 'female', 'perempuan', 'wanita', 'google bahasa indonesia', 'damayanti']

const DIGIT_ID = {
  0: 'kosong',
  1: 'satu',
  2: 'dua',
  3: 'tiga',
  4: 'empat',
  5: 'lima',
  6: 'enam',
  7: 'tujuh',
  8: 'delapan',
  9: 'sembilan',
}

export function normalizeIndonesianTtsText(text) {
  if (!text) return ''
  // Ubah format kode tiket seperti "A-033" menjadi "A, kosong, tiga, tiga" agar jelas dibaca dalam Bahasa Indonesia.
  return String(text).replace(/\b([A-Z]{1,3})-(\d{1,4})\b/gi, (_, prefix, digits) => {
    const spokenDigits = digits
      .split('')
      .map((d) => DIGIT_ID[d] ?? d)
      .join(', ')
    return `${prefix.toUpperCase()}, ${spokenDigits}`
  })
}

export function selectBestIndonesianVoice(voices = []) {
  if (!Array.isArray(voices) || voices.length === 0) return null

  const idVoices = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith('id'))
  if (idVoices.length === 0) return null

  // Prioritas 1: Natural/Online Indonesian female voice
  const priority1 = idVoices.find((v) => {
    const name = String(v.name || '').toLowerCase()
    return NATURAL_FEMALE_KEYWORDS.some((kw) => name.includes(kw))
  })
  if (priority1) return priority1

  // Prioritas 2: Indonesian voice dengan kata kunci suara perempuan
  const priority2 = idVoices.find((v) => {
    const name = String(v.name || '').toLowerCase()
    return FEMALE_ID_KEYWORDS.some((kw) => name.includes(kw))
  })
  if (priority2) return priority2

  // Prioritas 3: Suara id-ID mana pun yang tersedia (jangan fallback ke en-US)
  return idVoices[0]
}

async function logAudioError(message, code = 'AUDIO_TTS_ERROR', extra = {}) {
  try {
    await api.post('/logs/audio-error', {
      message: String(message).slice(0, 500),
      code,
      ...extra,
    })
  } catch {
    // Abaikan jika logging gagal
  }
}

export function speakIndonesianTts(text, options = {}) {
  const { page = '/display', poli, tiketreg, onBlocked } = options

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onBlocked?.()
    logAudioError('Browser tidak mendukung Web Speech API (speechSynthesis)', 'TTS_UNSUPPORTED', {
      page,
      poli,
      tiketreg,
    })
    return
  }

  const synth = window.speechSynthesis
  const spokenText = normalizeIndonesianTtsText(text)

  const doSpeak = (voices) => {
    try {
      synth.cancel()
      const utterance = new SpeechSynthesisUtterance(spokenText)
      utterance.lang = 'id-ID'
      utterance.rate = 0.94
      utterance.pitch = 1.05

      const voice = selectBestIndonesianVoice(voices)
      if (voice) {
        utterance.voice = voice
      }

      utterance.onerror = (event) => {
        const errType = event?.error || 'unknown'
        if (errType === 'not-allowed' || errType === 'audio-busy') {
          onBlocked?.()
        }
        logAudioError(`SpeechSynthesis error: ${errType}`, 'TTS_PLAYBACK_ERROR', {
          page,
          poli,
          tiketreg,
        })
      }

      synth.speak(utterance)
    } catch (err) {
      onBlocked?.()
      logAudioError(err?.message || 'Gagal memutar suara TTS', 'TTS_EXCEPTION', {
        page,
        poli,
        tiketreg,
      })
    }
  }

  const voices = synth.getVoices()
  if (voices.length > 0) {
    doSpeak(voices)
    return
  }

  // Tangani pemuatan voices secara asinkron di browser (Chrome/Edge)
  let handled = false
  const handleVoicesChanged = () => {
    if (handled) return
    handled = true
    synth.removeEventListener?.('voiceschanged', handleVoicesChanged)
    doSpeak(synth.getVoices())
  }

  synth.addEventListener?.('voiceschanged', handleVoicesChanged)
  setTimeout(() => {
    if (!handled) {
      handled = true
      synth.removeEventListener?.('voiceschanged', handleVoicesChanged)
      doSpeak(synth.getVoices())
    }
  }, 250)
}
