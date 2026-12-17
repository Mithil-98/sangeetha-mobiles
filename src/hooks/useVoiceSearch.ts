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
  'language-not-supported': "Your browser's speech service doesn't support this language yet. Try English, or type instead.",
}

/** Not errors: nothing was heard, so say so gently. */
const NOTHING_HEARD = "Didn't hear anything. Tap the microphone and try again."

// How patient listening is. Browsers end a recognition session after a
// short pause; this hook quietly starts a new one, so a 1–2 second pause
// mid-sentence never cuts the shopper off.
export const SILENCE_AFTER_SPEECH_MS = 2500 // stop this long after the last words
export const WAIT_FOR_SPEECH_MS = 8000 // give up if nothing is said at all
export const MAX_LISTEN_MS = 20000 // a hard stop, however long it goes on
const MAX_RESTARTS = 8

export type VoiceStatus = 'idle' | 'listening' | 'error'

interface VoiceSearchOptions {
  /** The language to listen for, e.g. "hi-IN" */
  lang: string
  /** Called with the words heard so far, while speaking. */
  onInterim: (text: string) => void
  /** Called once with the final words ("" if nothing was heard). */
  onFinal: (text: string) => void
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').replace(/[.?!।]+$/, '').trim()

/**
 * Starts and stops listening, and reports what was heard. Listening goes on
 * through short pauses and ends when the shopper taps stop, after a
 * longer silence once they've spoken, or on a real error.
 */
export function useVoiceSearch({ lang, onInterim, onFinal }: VoiceSearchOptions) {
  const [supported] = useState(() => getRecognition() !== null)
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const recognitionRef = useRef<Recognition | null>(null)
  const sessionRef = useRef<{ stop: () => void; cancel: () => void } | null>(null)
  // Always call the latest callbacks, without restarting recognition.
  const callbacks = useRef({ onInterim, onFinal })
  useEffect(() => {
    callbacks.current = { onInterim, onFinal }
  })

  /** Finish now, keeping the words heard so far (the mic button). */
  const stop = useCallback(() => {
    sessionRef.current?.stop()
  }, [])
  /** Stop and forget what was heard (Esc): the box goes back to what it had. */
  const cancel = useCallback(() => {
    sessionRef.current?.cancel()
  }, [])

  const start = useCallback(
    (language: string = lang) => {
      const Recognition = getRecognition()
      if (!Recognition || sessionRef.current) return
      const startedAt = Date.now()
      let kept = '' // final words from earlier sessions
      let sessionFinal = ''
      let interim = ''
      let stopping = false
      let failed = false
      let cancelled = false
      let ended = false
      let restarts = 0
      const timers: { silence?: ReturnType<typeof setTimeout>; max?: ReturnType<typeof setTimeout> } = {}

      const words = () => tidy(`${kept} ${sessionFinal} ${interim}`)
      const clearTimers = () => {
        clearTimeout(timers.silence)
        clearTimeout(timers.max)
      }
      const finish = () => {
        if (stopping) return
        stopping = true
        clearTimers()
        try {
          recognitionRef.current?.stop()
        } catch {
          end()
        }
      }
      const waitFor = (ms: number) => {
        clearTimeout(timers.silence)
        timers.silence = setTimeout(finish, ms)
      }
      // Called once, when listening is really over.
      const end = () => {
        if (ended) return
        ended = true
        clearTimers()
        recognitionRef.current = null
        sessionRef.current = null
        const text = cancelled ? '' : words()
        if (failed) setStatus('error')
        else {
          setStatus('idle')
          if (!text && !cancelled) setNotice(NOTHING_HEARD)
        }
        callbacks.current.onFinal(text)
      }

      const listen = () => {
        const recognition = new Recognition()
        recognition.lang = language
        recognition.interimResults = true
        recognition.continuous = true
        recognition.maxAlternatives = 1
        sessionFinal = ''
        interim = ''

        recognition.onresult = (event) => {
          let finalText = ''
          let interimText = ''
          for (let index = 0; index < event.results.length; index++) {
            const result = event.results[index]
            // Speech services end each phrase with a full stop: drop it, so
            // phrases joined across a pause read as one search.
            const transcript = tidy(result[0]?.transcript ?? '')
            if (result.isFinal) finalText += ` ${transcript}`
            else interimText += ` ${transcript}`
          }
          sessionFinal = finalText
          interim = interimText
          const text = words()
          if (text) {
            callbacks.current.onInterim(text)
            waitFor(SILENCE_AFTER_SPEECH_MS) // each new word resets the pause
          }
        }
        recognition.onerror = (event) => {
          // A pause or nothing said yet: not a failure, keep listening.
          if (event.error === 'no-speech' || event.error === 'aborted') return
          failed = true
          setError(ERROR_MESSAGES[event.error] ?? "Voice search didn't work this time. Try again, or type instead.")
          finish()
        }
        recognition.onend = () => {
          // The browser ended the session on a pause: start another one,
          // keeping the words heard so far.
          const timeLeft = MAX_LISTEN_MS - (Date.now() - startedAt)
          if (!stopping && !failed && timeLeft > 500 && restarts < MAX_RESTARTS) {
            kept = tidy(`${kept} ${sessionFinal} ${interim}`)
            restarts += 1
            try {
              listen()
              return
            } catch {
              // fall through and end
            }
          }
          end()
        }
        recognitionRef.current = recognition
        recognition.start()
      }

      sessionRef.current = {
        stop: finish,
        cancel: () => {
          stopping = true
          cancelled = true
          const recognition = recognitionRef.current
          if (recognition) {
            recognition.onresult = recognition.onerror = recognition.onend = null
            recognition.abort()
          }
          end()
        },
      }
      setError(null)
      setNotice(null)
      setStatus('listening')
      waitFor(WAIT_FOR_SPEECH_MS)
      timers.max = setTimeout(finish, MAX_LISTEN_MS)
      try {
        listen()
      } catch {
        clearTimers()
        recognitionRef.current = null
        sessionRef.current = null
        setError("Voice search didn't start. Try again, or type instead.")
        setStatus('error')
      }
    },
    [lang],
  )

  // Stop listening when search closes.
  useEffect(
    () => () => {
      const recognition = recognitionRef.current
      if (recognition) {
        recognition.onresult = recognition.onerror = recognition.onend = null
        recognition.abort()
      }
      sessionRef.current = null
    },
    [],
  )

  return {
    supported,
    status,
    listening: status === 'listening',
    error,
    notice,
    start,
    stop,
    cancel,
    dismissNotice: () => setNotice(null),
  }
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
