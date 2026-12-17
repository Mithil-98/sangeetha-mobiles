// Voice search with the browser's own speech recognition (the Web Speech API).
//
// The browser turns speech into text: Chrome sends the recording to Google
// to do this, Safari uses Apple's service and Edge uses Microsoft's. This
// site never receives the audio, only the words that come back.
// Browsers without the API (for example Firefox) simply don't show voice search.

import { useCallback, useEffect, useRef, useState } from 'react'

// The Web Speech API isn't in TypeScript's built-in types yet, so the small
// part used here is described by hand.
interface SpeechAlternative {
  transcript: string
}
interface SpeechResult {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: SpeechAlternative
}
interface SpeechResultEvent {
  readonly resultIndex: number
  readonly results: { readonly length: number; [index: number]: SpeechResult }
}
interface SpeechErrorEvent {
  readonly error: string
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((event: SpeechResultEvent) => void) | null
  onerror: ((event: SpeechErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionConstructor = new () => Recognition

function getRecognition(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const speechWindow = window as unknown as {
    SpeechRecognition?: RecognitionConstructor
    webkitSpeechRecognition?: RecognitionConstructor
  }
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null
}

/** Plain-English reasons, for the errors the browser can report. */
const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': "Microphone access is blocked. Allow it in your browser's site settings to search by voice.",
  'service-not-allowed': "Your browser's speech service isn't available here. Try typing instead.",
  'audio-capture': 'No microphone was found.',
  network: "Voice search needs an internet connection, because your browser's speech service works online.",
  'no-speech': "Didn't catch that. Tap the microphone and try again.",
  'language-not-supported': "Your browser's speech service doesn't support this language.",
}

export type VoiceStatus = 'idle' | 'listening' | 'error'

interface VoiceSearchOptions {
  /** Called with the words heard so far, while speaking. */
  onInterim: (text: string) => void
  /** Called once with the final words. */
  onFinal: (text: string) => void
}

/** Starts and stops listening, and reports what was heard. */
export function useVoiceSearch({ onInterim, onFinal }: VoiceSearchOptions) {
  const [supported] = useState(() => getRecognition() !== null)
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<Recognition | null>(null)
  // Always call the latest callbacks, without restarting recognition.
  const callbacks = useRef({ onInterim, onFinal })
  useEffect(() => {
    callbacks.current = { onInterim, onFinal }
  })

  const stop = useCallback(() => {
    recognitionRef.current?.stop()
  }, [])

  const start = useCallback(() => {
    const Recognition = getRecognition()
    if (!Recognition || recognitionRef.current) return
    const recognition = new Recognition()
    recognition.lang = 'en-IN'
    recognition.interimResults = true
    recognition.continuous = false
    recognition.maxAlternatives = 1
    let heardFinal = false

    recognition.onresult = (event) => {
      let text = ''
      let final = false
      for (let index = 0; index < event.results.length; index++) {
        const result = event.results[index]
        text += result[0]?.transcript ?? ''
        if (result.isFinal) final = true
      }
      // Speech services sometimes add a full stop or question mark.
      text = text.replace(/[.?!]+$/, '').trim()
      if (final) {
        heardFinal = true
        callbacks.current.onFinal(text)
      } else {
        callbacks.current.onInterim(text)
      }
    }
    recognition.onerror = (event) => {
      if (event.error === 'aborted') return // stopped on purpose
      setError(ERROR_MESSAGES[event.error] ?? "Voice search didn't work this time. Try again, or type instead.")
      setStatus('error')
    }
    recognition.onend = () => {
      recognitionRef.current = null
      setStatus((current) => (current === 'error' ? 'error' : 'idle'))
      if (!heardFinal) callbacks.current.onFinal('')
    }

    recognitionRef.current = recognition
    setError(null)
    setStatus('listening')
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setError("Voice search didn't start. Try again, or type instead.")
      setStatus('error')
    }
  }, [])

  // Stop listening when search closes.
  useEffect(() => () => recognitionRef.current?.abort(), [])

  return { supported, status, listening: status === 'listening', error, start, stop }
}

// ---------------------------------------------------------------------------
// The one-time note about where the voice goes
// ---------------------------------------------------------------------------

const CONSENT_KEY = 'sangeetha-mobiles.voice-note-seen.v1'

/** Whether the voice privacy note has been read and accepted on this device. */
export function hasSeenVoiceNote(): boolean {
  try {
    return window.localStorage.getItem(CONSENT_KEY) === 'yes'
  } catch {
    return false
  }
}

export function rememberVoiceNote() {
  try {
    window.localStorage.setItem(CONSENT_KEY, 'yes')
  } catch {
    // Storage blocked: the note will simply be shown again next time.
  }
}
