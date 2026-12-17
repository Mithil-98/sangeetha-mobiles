// The languages voice search listens for. The browser's own speech service
// does the listening; search then reads Hindi and Telugu (in either script)
// on the server, with no translation service.

export type VoiceLanguage = 'en-IN' | 'hi-IN' | 'te-IN'

export const VOICE_LANGUAGES: { code: VoiceLanguage; short: string; name: string }[] = [
  { code: 'en-IN', short: 'EN', name: 'English' },
  { code: 'hi-IN', short: 'हिं', name: 'हिन्दी (Hindi)' },
  { code: 'te-IN', short: 'తె', name: 'తెలుగు (Telugu)' },
]

const KEY = 'sangeetha-mobiles.voice-language.v1'
export const DEFAULT_VOICE_LANGUAGE: VoiceLanguage = 'en-IN'

export const isVoiceLanguage = (value: unknown): value is VoiceLanguage =>
  VOICE_LANGUAGES.some((language) => language.code === value)

export function loadVoiceLanguage(): VoiceLanguage {
  try {
    const saved = window.localStorage.getItem(KEY)
    return isVoiceLanguage(saved) ? saved : DEFAULT_VOICE_LANGUAGE
  } catch {
    return DEFAULT_VOICE_LANGUAGE
  }
}

export function saveVoiceLanguage(language: VoiceLanguage) {
  try {
    window.localStorage.setItem(KEY, language)
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
}

export const voiceLanguageName = (code: VoiceLanguage) =>
  VOICE_LANGUAGES.find((language) => language.code === code)?.name ?? code
