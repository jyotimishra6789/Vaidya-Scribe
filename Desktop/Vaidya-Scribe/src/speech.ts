export interface SpeechAlternativeLike {
  transcript: string
}

export interface SpeechResultLike extends ArrayLike<SpeechAlternativeLike> {
  isFinal: boolean
}

export interface SpeechResultEventLike {
  results: ArrayLike<SpeechResultLike>
}

export interface SpeechErrorEventLike {
  error: string
}

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechResultEventLike) => void) | null
  onerror: ((event: SpeechErrorEventLike) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike
  webkitSpeechRecognition?: new () => SpeechRecognitionLike
}

export function createSpeechRecognition(): SpeechRecognitionLike | null {
  const speechWindow = window as SpeechWindow
  const Constructor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
  return Constructor ? new Constructor() : null
}

export function speechLanguage(language: string): string {
  if (language === 'Marathi') return 'mr-IN'
  if (language === 'English') return 'en-IN'
  return 'hi-IN'
}

export function speak(text: string, language: string): void {
  if (!('speechSynthesis' in window)) throw new Error('Text-to-speech is not available in this browser.')
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = speechLanguage(language)
  utterance.rate = 0.9
  window.speechSynthesis.speak(utterance)
}
