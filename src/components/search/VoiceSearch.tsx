import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { Mic, MicOff } from 'lucide-react'
import { easePremium } from '../../utils/motion'
import { VOICE_LANGUAGES, isVoiceLanguage, voiceLanguageName, type VoiceLanguage } from '../../utils/voiceLanguage'

/** The short, honest explanation of where the voice goes. */
export const VOICE_PRIVACY_TEXT =
  "Your browser turns your voice into text. Chrome sends the recording to Google to do this; Safari and Edge use Apple's or Microsoft's services. This store only receives the words, never the audio."

/** The microphone button inside the search field. */
export function MicButton({ listening, onClick }: { listening: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={listening ? 'Stop listening' : 'Search by voice'}
      aria-pressed={listening}
      title={listening ? 'Stop listening' : 'Search by voice'}
      className={`relative inline-flex size-8 shrink-0 items-center justify-center rounded-full transition ${
        listening ? 'bg-ink text-canvas' : 'text-ink-muted hover:bg-black/[0.06] hover:text-ink'
      }`}
    >
      {listening && (
        // A soft ring that grows and fades, so it's clear the mic is on
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-ink/30 motion-reduce:hidden"
          animate={{ scale: [1, 1.7], opacity: [0.6, 0] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
        />
      )}
      {listening ? <MicOff className="relative size-4" strokeWidth={2} /> : <Mic className="size-[18px]" strokeWidth={1.75} />}
    </button>
  )
}

/**
 * The language voice search listens in: a compact chip beside the mic.
 * A real <select> sits over it (invisible), so keyboards and screen
 * readers get a native control with the full language names.
 */
export function VoiceLanguageChip({
  value,
  onChange,
  className = '',
}: {
  value: VoiceLanguage
  onChange: (language: VoiceLanguage) => void
  className?: string
}) {
  const current = VOICE_LANGUAGES.find((language) => language.code === value) ?? VOICE_LANGUAGES[0]
  return (
    <span
      title={`Voice language: ${current.name}`}
      className={`relative inline-flex h-7 shrink-0 items-center rounded-full px-2 text-xs font-medium text-ink-muted ring-1 ring-black/10 transition focus-within:ring-2 focus-within:ring-ink hover:text-ink ${className}`}
    >
      <span aria-hidden="true" lang={current.code}>
        {current.short}
      </span>
      <select
        aria-label="Voice search language"
        value={value}
        onChange={(event) => {
          if (isVoiceLanguage(event.target.value)) onChange(event.target.value)
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {VOICE_LANGUAGES.map((language) => (
          <option key={language.code} value={language.code} lang={language.code}>
            {language.name}
          </option>
        ))}
      </select>
    </span>
  )
}

/** Shown under the field while listening: a small sound-wave, how to finish, and the privacy line. */
export function ListeningBar({
  language,
  onLanguage,
}: {
  language: VoiceLanguage
  /** On phones the language chip lives here, not in the crowded search box. */
  onLanguage: (language: VoiceLanguage) => void
}) {
  return (
    <div className="px-5 pb-3 sm:px-6">
      <p className="flex items-center gap-3 text-sm font-medium text-ink">
        <span aria-hidden="true" className="flex h-4 items-end gap-[3px]">
          {[0, 1, 2, 3].map((bar) => (
            <motion.span
              key={bar}
              className="w-[3px] rounded-full bg-ink motion-reduce:h-2"
              animate={{ height: ['30%', '100%', '45%', '80%', '30%'] }}
              transition={{ duration: 1, repeat: Infinity, delay: bar * 0.12, ease: easePremium }}
            />
          ))}
        </span>
        Listening in {voiceLanguageName(language)}…
        <VoiceLanguageChip value={language} onChange={onLanguage} className="ml-auto sm:hidden" />
      </p>
      <p className="mt-1 text-xs text-ink-muted">Take your time: short pauses are fine. Tap the mic when you're done.</p>
      <p className="mt-1.5 text-xs text-ink-muted">{VOICE_PRIVACY_TEXT}</p>
    </div>
  )
}

/** Asked once, before the microphone is first used. */
export function VoiceNote({ onAccept, onDecline }: { onAccept: () => void; onDecline: () => void }) {
  const acceptRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    acceptRef.current?.focus()
  }, [])
  return (
    <motion.div
      role="group"
      aria-labelledby="voice-note-title"
      aria-describedby="voice-note-text"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: easePremium }}
      className="mx-4 mb-3 rounded-2xl bg-white/60 p-4 ring-1 ring-black/[0.07] sm:mx-5"
    >
      <p id="voice-note-title" className="flex items-center gap-2 font-medium text-ink">
        <Mic aria-hidden="true" className="size-4" strokeWidth={1.75} />
        Search with your voice
      </p>
      <p id="voice-note-text" className="mt-1.5 text-sm text-ink-muted">
        {VOICE_PRIVACY_TEXT}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          ref={acceptRef}
          type="button"
          onClick={onAccept}
          className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-canvas transition hover:bg-ink/85"
        >
          Turn on and listen
        </button>
        <button
          type="button"
          onClick={onDecline}
          className="rounded-full px-4 py-2 text-sm font-medium text-ink transition hover:bg-black/[0.06]"
        >
          Not now
        </button>
      </div>
    </motion.div>
  )
}
