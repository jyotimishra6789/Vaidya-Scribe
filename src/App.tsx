import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, AudioLines, Check, CheckCircle2,
  ClipboardList, Clock3, FileText, History, Languages, Mic, MicOff, Pill, Printer,
  Send, ShieldCheck, Sparkles, Stethoscope, Trash2, UserRound, Volume2, WifiOff,
} from 'lucide-react'
import { emptyPatient, getBlockingIssues, getDoseInMilligrams, SAMPLE_TRANSCRIPTS, structureConsultation, updateMedicineField } from './parser'
import { COMMON_DRUG_COUNT } from './drugCatalog'
import LandingPage from './LandingPage'
import { createSpeechRecognition, speak, speechLanguage, type SpeechRecognitionLike } from './speech'
import { deleteDraftSnapshot, deleteVisit, initializeVisits, loadLatestDraftSnapshot, saveDraftSnapshot, type DraftSnapshot, saveVisit } from './storage'
import type { Language, Medicine, MedicineField, Patient, SavedVisit, VisitDraft } from './types'

type Screen = 'home' | 'visit' | 'draft' | 'output' | 'history'
type VoiceMode = 'checkin' | 'checkin-confirm' | 'phone' | 'consultation' | 'push-to-talk' | 'edit' | 'search'

const languageOptions: Language[] = ['Hindi', 'Marathi', 'English']
function makeEmptyMedicine(): Medicine {
  return {
    id: crypto.randomUUID(),
    drug: '',
    strength: '',
    dose: '',
    frequency: '',
    timing: '',
    duration: '',
    confidence: 'low',
    fieldConfidence: { drug: 'low', strength: 'low', dose: 'low', frequency: 'low', timing: 'low', duration: 'low' },
    drugCandidates: [],
    doseAcknowledged: false,
  }
}
function friendlyDate(date: string): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date))
}

function getPatientMessage(draft: VisitDraft): string {
  const patientName = draft.patient.name.trim() || 'Patient'
  const translate = (value: string) => {
    if (draft.patient.language === 'Marathi') {
      return value
        .replace('3 times daily', 'दिवसातून 3 वेळा')
        .replace('Twice daily', 'दिवसातून 2 वेळा')
        .replace('Once daily', 'दिवसातून 1 वेळा')
        .replace('After food', 'जेवणानंतर')
        .replace('Before food', 'जेवणापूर्वी')
        .replace('Morning', 'सकाळी')
        .replace(/(\d+)\s*days?/i, '$1 दिवस')
    }
    if (draft.patient.language === 'Hindi') {
      return value
        .replace('3 times daily', 'दिन में 3 बार')
        .replace('Twice daily', 'दिन में 2 बार')
        .replace('Once daily', 'दिन में 1 बार')
        .replace('After food', 'खाने के बाद')
        .replace('Before food', 'खाने से पहले')
        .replace('Morning', 'सुबह')
        .replace(/(\d+)\s*days?/i, '$1 दिन')
    }
    return value
      .replace('3 times daily', '3 times a day')
      .replace('Twice daily', '2 times a day')
      .replace('Once daily', 'once a day')
      .replace('After food', 'after food')
      .replace('Before food', 'before food')
      .replace('Morning', 'in the morning')
  }
  const medicineText = draft.medicines.map((medicine) => {
    const instructions = [medicine.frequency, medicine.timing, medicine.duration].filter(Boolean).map(translate).join(', ')
    return `${medicine.drug}${medicine.dose ? ` ${medicine.dose}` : ''}${instructions ? ` — ${instructions}` : ''}`
  }).join('\n')
  const adviceText = draft.advice.map((advice) => {
    const key = advice.toLocaleLowerCase()
    if (draft.patient.language === 'Hindi' && key === 'drink plenty of water') return 'पानी ज़्यादा पिएँ'
    if (draft.patient.language === 'Marathi' && key === 'drink plenty of water') return 'पाणी भरपूर प्या'
    return advice
  })
  const followUp = translate(draft.followUp)
  if (draft.patient.language === 'Marathi') {
    return `${patientName} जी, डॉक्टरांनी लिहिलेल्या सूचना:\n${medicineText || 'तुमच्या डॉक्टरांनी दिलेल्या सूचनांनुसार औषधे घ्या.'}${adviceText.length ? `\nसल्ला: ${adviceText.join(', ')}` : ''}${followUp ? `\n${followUp} नंतर पुन्हा भेटा.` : ''}`
  }
  if (draft.patient.language === 'English') {
    return `Hello ${patientName}, please follow your doctor's instructions:\n${medicineText || 'Take medicines as discussed with your doctor.'}${adviceText.length ? `\nAdvice: ${adviceText.join(', ')}` : ''}${followUp ? `\nPlease follow up in ${followUp}.` : ''}`
  }
  return `${patientName} जी, डॉक्टर की बताई दवाइयाँ:\n${medicineText || 'दवा डॉक्टर की बताई हुई सलाह के अनुसार लें।'}${adviceText.length ? `\nसलाह: ${adviceText.join(', ')}` : ''}${followUp ? `\n${followUp} बाद दोबारा दिखाएँ।` : ''}`
}

function getVoicePatient(spoken: string, previous: Patient): Patient {
  const ageMatch = spoken.match(/\b(\d{1,3})\s*(?:saal|sal|years?|वर्ष|साल)\b/i)
  const phoneMatch = spoken.match(/(?:phone|mobile|number|फोन)\s*([+\dXx\s-]{8,})/i)
  const nameMatch = spoken.match(/(?:naya\s+patient|new\s+patient|patient)\s*[,:\-]?\s*(.+?)(?=,?\s*\d{1,3}\s*(?:saal|sal|years?|वर्ष|साल))/i)
  const phone = phoneMatch?.[1].replace(/[\s-]/g, '').trim() ?? previous.phone
  return {
    ...previous,
    name: nameMatch?.[1].replace(/[,.]+$/, '').trim() ?? previous.name,
    age: ageMatch?.[1] ?? previous.age,
    phone,
  }
}

function speakCheckin(patient: Patient): string {
  return `${patient.name || 'Patient'}, ${patient.age || 'age not provided'}, ${patient.phone || 'phone not provided'}. Sahi hai?`
}

function applyVoiceEdit(command: string, draft: VisitDraft): VisitDraft {
  const duration = command.match(/(?:duration|avadhi)\s*(\d+|teen|tin|paanch)\s*(?:din|days?)?/i)
  const dose = command.match(/(?:dose|dawai)\s*(\d+)\s*(?:mg)?/i)
  if (!duration && !dose) return draft
  const medicines = [...draft.medicines]
  if (!medicines.length) return draft
  const field: MedicineField = duration ? 'duration' : 'dose'
  const raw = duration?.[1] ?? dose?.[1] ?? ''
  const normalized = raw.toLowerCase() === 'teen' || raw.toLowerCase() === 'tin' ? '3' : raw.toLowerCase() === 'paanch' ? '5' : raw
  medicines[0] = updateMedicineField(medicines[0], field, field === 'duration' ? `${normalized} days` : `${normalized} mg`)
  return { ...draft, medicines }
}

function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [patient, setPatient] = useState<Patient>(() => emptyPatient())
  const [consent, setConsent] = useState(false)
  const [voiceConfirmation, setVoiceConfirmation] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [draft, setDraft] = useState<VisitDraft | null>(null)
  const [savedVisit, setSavedVisit] = useState<SavedVisit | null>(null)
  const [visits, setVisits] = useState<SavedVisit[]>([])
  const [recording, setRecording] = useState(false)
  const [pushToTalkMode, setPushToTalkMode] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [noiseLevel, setNoiseLevel] = useState(0)
  const [noiseWarning, setNoiseWarning] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState('')
  const [storageReady, setStorageReady] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const animationRef = useRef<number | null>(null)
  const highNoiseSince = useRef<number | null>(null)
  const warningSpoken = useRef(false)
  const activeVoiceModeRef = useRef<VoiceMode | null>(null)
  const pushToTalkModeRef = useRef(false)
  const consultationActiveRef = useRef(false)
  const recognitionFailedRef = useRef(false)
  const queuedDraftRef = useRef<DraftSnapshot | null>(null)
  const warnedDoseRef = useRef(new Set<string>())
  const toastTimer = useRef<number | null>(null)

  const notify = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3800)
  }, [])

  async function processQueuedDraft(snapshot: DraftSnapshot) {
    if (!import.meta.env.VITE_STRUCTURING_ENDPOINT?.trim()) return
    try {
      const structured = await structureConsultation(snapshot.transcript, snapshot.draft.patient)
      if (queuedDraftRef.current?.id !== snapshot.id) return
      const updatedSnapshot = { ...snapshot, updatedAt: new Date().toISOString(), draft: structured }
      queuedDraftRef.current = updatedSnapshot
      setDraft(structured)
      setPatient(structured.patient)
      await saveDraftSnapshot(updatedSnapshot)
      notify('Connection restored. Review the updated draft before confirming.')
    } catch (error) {
      console.error('Offline draft processing failed after reconnect.', error)
      notify('Connection restored, but the draft could not be processed. Your saved transcript is still here.')
    }
  }

  useEffect(() => {
    let active = true
    initializeVisits().then(async (items) => {
      const snapshot = await loadLatestDraftSnapshot()
      if (active) {
        setVisits(items)
        setStorageReady(true)
        if (snapshot) {
          queuedDraftRef.current = snapshot
          setPatient(snapshot.draft.patient)
          setTranscript(snapshot.transcript)
          setDraft(snapshot.draft)
          setScreen('draft')
          if (navigator.onLine) void processQueuedDraft(snapshot)
        }
      }
    }).catch((error: unknown) => {
      console.error('Unable to initialize local visit storage.', error)
      if (active) notify('Local storage could not be opened. Please enable site storage in Chrome.')
    })
    return () => { active = false }
  }, [notify])

  useEffect(() => {
    const updateNetwork = () => {
      setOnline(navigator.onLine)
      const queued = queuedDraftRef.current
      if (navigator.onLine && queued) void processQueuedDraft(queued)
    }
    window.addEventListener('online', updateNetwork)
    window.addEventListener('offline', updateNetwork)
    return () => {
      window.removeEventListener('online', updateNetwork)
      window.removeEventListener('offline', updateNetwork)
    }
  }, [])

  useEffect(() => {
    if (!draft || online || screen !== 'draft') return
    const snapshot: DraftSnapshot = {
      id: `draft:${draft.patient.phone || 'new'}`,
      updatedAt: new Date().toISOString(),
      transcript,
      draft,
    }
    queuedDraftRef.current = snapshot
    saveDraftSnapshot(snapshot).catch((error: unknown) => {
      console.error('Offline draft update could not be saved.', error)
      notify('Offline draft could not be saved. Check available device storage.')
    })
  }, [draft, online, screen, transcript, notify])

  useEffect(() => {
    if (!recording) return
    const interval = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(interval)
  }, [recording])

  useEffect(() => () => {
    recognitionRef.current?.abort()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current)
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') void audioContextRef.current.close()
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
  }, [])

  const blockingIssues = useMemo(() => draft ? getBlockingIssues(draft.medicines) : [], [draft])
  useEffect(() => {
    if (!draft) return
    for (const medicine of draft.medicines) {
      const dose = getDoseInMilligrams(medicine.dose)
      const drugName = medicine.drug.toLocaleLowerCase()
      const hasDemoLimit = drugName.includes('paracetamol') || drugName === 'acetaminophen' || ['dolo', 'dolo 650', 'crocin', 'calpol'].includes(drugName)
      if (!hasDemoLimit || dose === null || dose <= 1000 || medicine.doseAcknowledged) continue
      const key = `${medicine.id}:${medicine.dose}`
      if (warnedDoseRef.current.has(key)) continue
      warnedDoseRef.current.add(key)
      try { speak('Dose check karein.', draft.patient.language) } catch (error) {
        console.warn('Dose warning could not be spoken.', error)
      }
    }
  }, [draft])
  const filteredVisits = useMemo(() => {
    const search = query.trim().toLocaleLowerCase()
    if (!search) return visits
    return visits.filter((visit) => `${visit.patient.name} ${visit.patient.phone} ${visit.diagnosis} ${visit.complaints.join(' ')}`.toLocaleLowerCase().includes(search))
  }, [query, visits])

  function stopAudioResources() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current)
    animationRef.current = null
    const context = audioContextRef.current
    audioContextRef.current = null
    if (context && context.state !== 'closed') void context.close()
  }

  function setupNoiseMeter(stream: MediaStream) {
    try {
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      context.createMediaStreamSource(stream).connect(analyser)
      audioContextRef.current = context
      const sample = new Uint8Array(analyser.fftSize)
      const measure = () => {
        analyser.getByteTimeDomainData(sample)
        let energy = 0
        for (const value of sample) energy += (value - 128) ** 2
        const rms = Math.sqrt(energy / sample.length)
        const level = Math.min(100, Math.round(rms * 3.2))
        setNoiseLevel(level)
        if (level > 30) {
          if (highNoiseSince.current === null) highNoiseSince.current = Date.now()
          if (!warningSpoken.current && Date.now() - highNoiseSince.current >= 3000) {
            warningSpoken.current = true
            setNoiseWarning(true)
            try { speak('Kamra shor hai. Phone ko mooh ke paas rakhein.', patient.language) } catch (error) {
              console.warn('Noise warning could not be spoken.', error)
            }
          }
        } else {
          highNoiseSince.current = null
        }
        animationRef.current = requestAnimationFrame(measure)
      }
      measure()
    } catch (error) {
      console.warn('Noise meter is unavailable.', error)
    }
  }

  function beginVoice(mode: VoiceMode) {
    const recognition = createSpeechRecognition()
    if (!recognition) {
      notify('Speech recognition is not available here. Please type the transcript instead.')
      return
    }
    recognitionRef.current = recognition
    activeVoiceModeRef.current = mode
    recognition.lang = speechLanguage(patient.language)
    recognition.continuous = mode === 'consultation'
    recognition.interimResults = true
    if (mode === 'consultation') {
      pushToTalkModeRef.current = false
      consultationActiveRef.current = true
      recognitionFailedRef.current = false
      setRecording(true)
      setSeconds(0)
      setNoiseWarning(false)
      highNoiseSince.current = null
      warningSpoken.current = false
    }
    recognition.onresult = (event) => {
      const lastResult = event.results[event.results.length - 1]
      if (mode !== 'consultation' && lastResult && !lastResult.isFinal) return
      const spoken = Array.from({ length: event.results.length }, (_, index) => event.results[index][0]?.transcript ?? '').join(' ').trim()
      if (mode === 'consultation') {
        setTranscript(spoken)
      } else if (mode === 'push-to-talk') {
        setTranscript((current) => [current.trim(), spoken].filter(Boolean).join(' '))
      } else if (mode === 'checkin') {
        const nextPatient = getVoicePatient(spoken, patient)
        setPatient(nextPatient)
        setVoiceConfirmation(true)
        try { speak(speakCheckin(nextPatient), patient.language) } catch (error) {
          console.warn('Patient detail confirmation could not be spoken.', error)
        }
      } else if (mode === 'checkin-confirm') {
        if (/\b(haan|ha|yes|sahi|theek)\b/i.test(spoken)) {
          acceptVoiceCheckin()
        } else if (/(phone|number).*(galat|wrong|incorrect)/i.test(spoken)) {
          setPatient((current) => ({ ...current, phone: '' }))
          setVoiceConfirmation(false)
          notify('Please say the correct phone number.')
          window.setTimeout(() => beginVoice('phone'), 250)
        } else {
          notify('Please say “haan” to confirm or “phone galat” to edit the phone number.')
        }
      } else if (mode === 'phone') {
        const match = spoken.match(/(?:phone|number|is)?\s*([+\dXx][\dXx\s-]{7,})/i)
        if (match) {
          const nextPatient = { ...patient, phone: match[1].replace(/[\s-]/g, '') }
          setPatient(nextPatient)
          setVoiceConfirmation(true)
          try { speak(speakCheckin(nextPatient), patient.language) } catch (error) {
            console.warn('Phone confirmation could not be spoken.', error)
          }
        } else {
          notify('Awaaz nahi mili. Please say the phone number again or type it.')
        }
      } else if (mode === 'edit' && draft) {
        setDraft(applyVoiceEdit(spoken, draft))
        notify('Voice edit added. Please review the updated field.')
      } else if (mode === 'search') {
        setQuery(spoken.replace(/\s+(?:ke|ki)\s+(?:pichle|pichhla|last)\b.*$/i, '').trim())
      }
    }
    recognition.onerror = (event) => {
      const message = event.error === 'not-allowed'
        ? 'Microphone permission is blocked. Allow microphone access or type instead.'
        : 'Awaaz nahi mili. Dobara bolein ya type karein.'
      notify(message)
      if (mode === 'consultation') recognitionFailedRef.current = true
    }
    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null
        activeVoiceModeRef.current = null
      }
      if (mode === 'consultation' && consultationActiveRef.current && !pushToTalkModeRef.current && !recognitionFailedRef.current) {
        window.setTimeout(() => {
          if (consultationActiveRef.current && !pushToTalkModeRef.current && !recognitionRef.current) beginVoice('consultation')
        }, 300)
      }
    }
    try {
      recognition.start()
    } catch (error) {
      if (recognitionRef.current === recognition) recognitionRef.current = null
      activeVoiceModeRef.current = null
      if (mode === 'consultation') consultationActiveRef.current = false
      console.error('Speech recognition could not start.', error)
      notify('Could not start the microphone. Check permission or use the transcript box.')
    }
  }

  async function startConsultation() {
    if (!consent) {
      notify('Please confirm patient consent before recording.')
      return
    }
    if (!patient.name.trim()) {
      notify('Enter the patient name before starting.')
      return
    }
    if (!createSpeechRecognition()) {
      notify('Speech recognition is not available here. Paste or type the transcript below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      setupNoiseMeter(stream)
      beginVoice('consultation')
    } catch (error) {
      console.error('Microphone permission was not granted.', error)
      notify('Microphone permission denied. You can still paste or type the transcript below.')
    }
  }

  function stopConsultation() {
    consultationActiveRef.current = false
    pushToTalkModeRef.current = false
    recognitionRef.current?.stop()
    setRecording(false)
    setPushToTalkMode(false)
    stopAudioResources()
    setNoiseLevel(0)
    if (!transcript.trim()) {
      notify('Awaaz nahi mili. Dobara bolein ya type karein.')
      return
    }
    createDraft(transcript)
  }

  function switchToPushToTalk() {
    pushToTalkModeRef.current = true
    setPushToTalkMode(true)
    recognitionRef.current?.stop()
    notify('Push-to-talk enabled. Press and hold the mic while speaking.')
  }

  function startPushToTalkCapture() {
    if (recognitionRef.current) return
    beginVoice('push-to-talk')
  }

  function stopPushToTalkCapture() {
    if (recognitionRef.current && activeVoiceModeRef.current === 'push-to-talk') recognitionRef.current.stop()
  }

  async function createDraft(text: string) {
    if (!text.trim()) {
      notify('Add a transcript before creating a draft.')
      return
    }
    try {
      const next = await structureConsultation(text, patient)
      setTranscript(text)
      setDraft(next)
      setSavedVisit(null)
      setScreen('draft')
      if (!online) {
        const snapshot = {
          id: `draft:${patient.phone || 'new'}`,
          updatedAt: new Date().toISOString(),
          transcript: text,
          draft: next,
        }
        queuedDraftRef.current = snapshot
        await saveDraftSnapshot(snapshot)
        notify('Offline: transcript and draft saved on this device.')
      }
    } catch (error) {
      console.error('Transcript could not be structured.', error)
      notify(error instanceof Error ? error.message : 'Could not create a safe draft. Please check the transcript.')
    }
  }

  function updateDraftField(field: 'diagnosis' | 'followUp', value: string) {
    setDraft((current) => current ? { ...current, [field]: value } : current)
  }

  function updateDraftList(field: 'complaints' | 'vitals' | 'advice', value: string) {
    const items = value.split('\n').map((item) => item.trim()).filter(Boolean)
    setDraft((current) => current ? { ...current, [field]: items } : current)
  }

  function updateMedicine(index: number, field: MedicineField, value: string) {
    setDraft((current) => {
      if (!current) return current
      const medicines = [...current.medicines]
      medicines[index] = updateMedicineField(medicines[index], field, value)
      return { ...current, medicines }
    })
  }

  function selectCandidate(index: number, candidate: string) {
    updateMedicine(index, 'drug', candidate)
  }

  function acknowledgeDose(index: number, checked: boolean) {
    setDraft((current) => {
      if (!current) return current
      const medicines = [...current.medicines]
      medicines[index] = { ...medicines[index], doseAcknowledged: checked }
      return { ...current, medicines }
    })
  }

  async function confirmDraft() {
    if (!draft || blockingIssues.length) return
    const visit: SavedVisit = {
      ...draft,
      id: savedVisit?.id ?? crypto.randomUUID(),
      createdAt: savedVisit?.createdAt ?? new Date().toISOString(),
      confirmed: true,
    }
    try {
      await saveVisit(visit)
      setSavedVisit(visit)
      setVisits((current) => [visit, ...current.filter((item) => item.id !== visit.id)])
      const draftId = `draft:${visit.patient.phone || 'new'}`
      if (queuedDraftRef.current?.id === draftId) queuedDraftRef.current = null
      await deleteDraftSnapshot(draftId).catch((error: unknown) => {
        console.error('Confirmed draft snapshot could not be removed.', error)
      })
      setScreen('output')
    } catch (error) {
      console.error('Confirmed visit could not be saved.', error)
      notify('Could not save this visit on the device. Nothing was sent.')
    }
  }

  async function removeVisit() {
    const id = savedVisit?.id
    if (id) {
      try {
        await deleteVisit(id)
        setVisits((current) => current.filter((visit) => visit.id !== id))
      } catch (error) {
        console.error('Visit could not be deleted.', error)
        notify('Could not delete the saved visit.')
        return
      }
    }
    const draftId = `draft:${draft?.patient.phone || patient.phone || 'new'}`
    if (queuedDraftRef.current?.id === draftId) queuedDraftRef.current = null
    await deleteDraftSnapshot(draftId).catch((error: unknown) => {
      console.error('Draft snapshot could not be deleted.', error)
    })
    setDraft(null)
    setSavedVisit(null)
    setTranscript('')
    setPatient(emptyPatient())
    setConsent(false)
    setScreen('visit')
    notify('Visit deleted from this device.')
  }

  function startNewPatient() {
    setDraft(null)
    setSavedVisit(null)
    setTranscript('')
    setPatient(emptyPatient())
    setConsent(false)
    setVoiceConfirmation(false)
    setScreen('visit')
  }

  function startFromLanding() {
    if (draft && !savedVisit) {
      setScreen('draft')
      return
    }
    startNewPatient()
  }

  function openWhatsApp() {
    if (!draft) return
    const phone = draft.patient.phone.replace(/\D/g, '')
    if (phone.length < 10) {
      notify('Add a complete patient phone number before opening WhatsApp.')
      return
    }
    const countryPhone = phone.length === 10 ? `91${phone}` : phone
    window.open(`https://wa.me/${countryPhone}?text=${encodeURIComponent(getPatientMessage(draft))}`, '_blank', 'noopener,noreferrer')
  }

  function playPatientMessage() {
    if (!draft) return
    try { speak(getPatientMessage(draft), draft.patient.language) } catch (error) {
      console.error('Patient message could not be read aloud.', error)
      notify(error instanceof Error ? error.message : 'Text-to-speech is not available.')
    }
  }

  function handleSearchVoice() {
    if (!createSpeechRecognition()) {
      notify('Voice search is not available here. Type the patient name instead.')
      return
    }
    beginVoice('search')
  }

  function acceptVoiceCheckin() {
    setVoiceConfirmation(false)
    notify('Patient details confirmed. Please review before continuing.')
  }

  function setPreferredLanguage(language: Language) {
    setPatient((current) => ({ ...current, language }))
    setDraft((current) => current ? { ...current, patient: { ...current.patient, language } } : current)
  }

  function editWithVoice() {
    if (!draft) return
    if (!createSpeechRecognition()) {
      notify('Voice editing is not available. Tap a field to edit it.')
      return
    }
    beginVoice('edit')
  }

  const languageControl = (
    <div className="language-buttons" role="group" aria-label="Patient message language">
      {languageOptions.map((option) => (
        <button
          className={`language-button${patient.language === option ? ' active' : ''}`}
          key={option}
          type="button"
          onClick={() => setPreferredLanguage(option)}
          aria-pressed={patient.language === option}
        >
          {option}
        </button>
      ))}
    </div>
  )

  if (screen === 'home') {
    return (
      <div className="app-shell">
        <LandingPage onGetStarted={startFromLanding} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setScreen('home') }}>
          <span className="brand-mark"><Stethoscope size={19} strokeWidth={2.2} /></span>
          <span><span className="brand-name">Vaidya Scribe</span><span className="brand-caption">Voice-first prescription assistant</span></span>
        </a>
        <div className="topbar-right">
          <span className="topbar-clinic">Joshi Family Clinic · Nashik</span>
          <span className="status-pill"><span className="status-dot" />{online ? 'Local & ready' : 'Offline · saved on device'}</span>
          <span className="doctor-avatar" title="Dr. Meera Joshi">MJ</span>
        </div>
      </header>

      <main className="workspace">
        <div className="page-heading">
          <div>
            <div className="eyebrow">{screen === 'history' ? 'Patient records' : screen === 'output' ? 'Visit confirmed' : 'Today at the clinic'}</div>
            <h1>{screen === 'history' ? 'Visit history' : screen === 'draft' ? 'Review the draft' : screen === 'output' ? 'Prescription ready' : 'From conversation to clear prescription.'}</h1>
            <p>{screen === 'history' ? 'Search locally saved visits by patient name.' : screen === 'draft' ? 'Check every detail. Nothing is sent until you confirm.' : screen === 'output' ? 'Print a copy or prepare a patient message.' : 'Speak naturally. Review every detail before anything is shared.'}</p>
          </div>
          <div className="date-label">{new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</div>
        </div>

        {screen === 'history' ? (
          <section className="card main-card">
            <div className="section-title">
              <span className="step-icon"><History size={19} /></span>
              <div><h2>Search visits</h2><p>Voice search or type a patient name.</p></div>
            </div>
            <div className="history-search">
              <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or phone" aria-label="Search patients" />
              <button className="icon-button" type="button" onClick={handleSearchVoice} aria-label="Search by voice"><Mic size={19} /></button>
            </div>
            <div className="demo-label"><Sparkles size={13} /> {visits.length} visits saved on this device</div>
            <div className="small-divider" />
            <div className="history-list">
              {filteredVisits.map((visit) => (
                <article className="history-visit" key={visit.id}>
                  <div className="history-visit-head">
                    <div><strong>{visit.patient.name}</strong><span>{friendlyDate(visit.createdAt)} · {visit.patient.age ? `${visit.patient.age} years` : 'Age not recorded'}</span></div>
                    <span className="status-pill"><CheckCircle2 size={12} /> Confirmed</span>
                  </div>
                  <p>{visit.diagnosis || visit.complaints.join(', ') || 'No diagnosis recorded'}{visit.medicines.length ? ` · ${visit.medicines.map((medicine) => medicine.drug).join(', ')}` : ''}</p>
                  <button className="button button-secondary compact-button" type="button" onClick={() => {
                    setDraft(visit)
                    setSavedVisit(visit)
                    setScreen('output')
                  }}>Open visit <ArrowRight size={14} /></button>
                </article>
              ))}
              {filteredVisits.length === 0 && <p className="empty-value">No visits match that search.</p>}
            </div>
          </section>
        ) : screen === 'visit' ? (
          <div className="content-grid">
            <section className="card main-card">
              <div className="section-title">
                <span className="step-icon"><UserRound size={19} /></span>
                <div><h2>Patient check-in</h2><p>Who are you seeing today?</p></div>
                <span className="section-number">01 / 03</span>
              </div>

              <div className="voice-checkin">
                <span className="step-icon"><AudioLines size={17} /></span>
                <div className="voice-checkin-copy"><strong>Say the patient’s details</strong><span>“Naya patient, Ramesh Patil, 54 saal, phone…”</span></div>
                <button className="icon-button" type="button" onClick={() => beginVoice('checkin')} aria-label="Enter patient details by voice"><Mic size={18} /></button>
              </div>

              {voiceConfirmation && (
                <div className="inline-alert amber" role="status">
                  <AlertTriangle size={16} />
                  <div style={{ flex: 1 }}><strong>{speakCheckin(patient)} Sahi hai?</strong><div className="output-actions" style={{ margin: '9px 0 0' }}>
                    <button className="button button-primary compact-button" type="button" onClick={acceptVoiceCheckin}><Check size={14} /> Confirm</button>
                    <button className="button button-secondary compact-button" type="button" onClick={() => setVoiceConfirmation(false)}>Edit details</button>
                    <button className="button button-secondary compact-button" type="button" onClick={() => beginVoice('checkin-confirm')}><Mic size={14} /> Say “haan”</button>
                  </div></div>
                </div>
              )}

              <div className="field-grid" style={{ marginTop: voiceConfirmation ? 17 : 0 }}>
                <div className="field"><label className="label" htmlFor="patient-name">Patient name</label><input id="patient-name" className="input" value={patient.name} onChange={(event) => setPatient({ ...patient, name: event.target.value })} placeholder="e.g. Ramesh Patil" autoComplete="name" /></div>
                <div className="field"><label className="label" htmlFor="patient-age">Age</label><input id="patient-age" className="input" inputMode="numeric" value={patient.age} onChange={(event) => setPatient({ ...patient, age: event.target.value })} placeholder="54" /></div>
                <div className="field"><label className="label" htmlFor="patient-phone">Phone number</label><input id="patient-phone" className="input" inputMode="tel" value={patient.phone} onChange={(event) => setPatient({ ...patient, phone: event.target.value })} placeholder="10-digit number" autoComplete="tel" /></div>
              </div>

              <div className="language-row"><div><span className="label">Patient message language</span><span className="empty-value">Choose what feels right for them</span></div>{languageControl}</div>
              <label className="consent-row"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>Patient has consented to transcription. This app does not save audio; Chrome may process speech through its recognition service. <a href="#privacy" onClick={(event) => event.preventDefault()}>Privacy note</a></span></label>

              <button className="button button-primary button-block button-large" type="button" disabled={!storageReady || !patient.name.trim()} onClick={startConsultation}>
                <Mic size={18} /><span className="button-label">Start consultation<span className="button-subtitle">सलाह शुरू करें · Start recording</span></span><ArrowRight size={18} style={{ marginLeft: 'auto' }} />
              </button>
              {recording && (
                <div className="voice-panel" aria-live="polite">
                  <div className="voice-panel-head"><strong>Consultation in progress</strong><span className="record-state live"><span className="record-dot" /> Recording</span></div>
                  <div className="record-main">
                    <button className="mic-button recording" type="button" onClick={stopConsultation} aria-label="Stop consultation"><MicOff size={25} /></button>
                    <p className="record-hint">Speak naturally. You can switch between Hindi and English.</p>
                  </div>
                  <div className="record-controls"><span className="timer"><Clock3 size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</span><span>Noise <span className="noise-meter" aria-label={`Noise level ${noiseLevel} percent`}>{[0, 1, 2, 3, 4].map((item) => <span className={noiseLevel > item * 19 ? 'active' : ''} key={item} />)}</span></span></div>
                  {noiseWarning && <div className="noise-warning"><AlertTriangle size={15} /><span>Kamra shor hai. Phone ko mooh ke paas rakhein.</span>{!pushToTalkMode && <button className="button button-secondary compact-button" type="button" onClick={switchToPushToTalk}>Use push-to-talk</button>}</div>}
                  {pushToTalkMode && <div className="record-main"><button className="button button-primary button-large" type="button" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); startPushToTalkCapture() }} onPointerUp={stopPushToTalkCapture} onPointerCancel={stopPushToTalkCapture} onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') startPushToTalkCapture() }} onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') stopPushToTalkCapture() }}><Mic size={18} /> Press & hold to talk</button></div>}
                  <div className="transcript-label"><span>Live transcript</span><small>{patient.language} · {speechLanguage(patient.language)}</small></div>
                  <textarea className="textarea" value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="Listening… partial text stays here" />
                  <button className="button button-danger button-block" type="button" style={{ marginTop: 10 }} onClick={stopConsultation}><MicOff size={16} /> Stop & review</button>
                </div>
              )}
              {!storageReady && <p className="permission-note">Opening private, on-device visit storage…</p>}
              <p className="permission-note">Mic access is used only while recording. If voice recognition is unavailable, paste or type the transcript below.</p>

              <div className="small-divider" />
              <div className="demo-label"><Sparkles size={13} /> DEMO MODE · Try without a microphone</div>
              <div className="demo-note">Local parser · {COMMON_DRUG_COUNT} bundled drug names · No model endpoint configured by default.</div>
              <div className="demo-samples">
                {SAMPLE_TRANSCRIPTS.map((sample, index) => (
                  <button className="sample-chip" key={sample.label} type="button" onClick={() => {
                    setTranscript(sample.text)
                    if (index === 1) setPatient((current) => ({ ...current, language: 'Marathi' }))
                    else setPatient((current) => ({ ...current, language: 'Hindi' }))
                  }}>{sample.label}</button>
                ))}
              </div>
              <label className="label" htmlFor="transcript" style={{ marginTop: 16 }}>Consultation transcript</label>
              <textarea id="transcript" className="textarea" value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="Type or paste what the doctor said…" />
              <button className="button button-secondary button-block" type="button" style={{ marginTop: 10 }} disabled={!transcript.trim()} onClick={() => void createDraft(transcript)}>
                <FileText size={16} /> Structure transcript <ArrowRight size={15} />
              </button>

            </section>

            <aside className="card side-card">
              <div className="side-heading"><h3>Today’s queue</h3><span className="demo-label">{visits.length} saved</span></div>
              <div className="queue-list">
                {visits.slice(0, 3).map((visit, index) => (
                  <div className="queue-person" key={visit.id}>
                    <span className={`person-initial ${index === 1 ? 'alt' : index === 2 ? 'pink' : ''}`}>{visit.patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                    <span className="person-detail"><strong>{visit.patient.name}</strong><span>{friendlyDate(visit.createdAt)}</span></span>
                    <span className="queue-time">{index === 0 ? 'Saved' : 'History'}</span>
                  </div>
                ))}
              </div>
              <div className="small-divider" />
              <button className="button button-secondary button-block" type="button" onClick={() => setScreen('history')}><History size={15} /> Search patient history</button>
              <div className="small-divider" />
              <div className="privacy-card" id="privacy"><ShieldCheck size={17} /><div><strong>Stored on this device</strong><p>Visit data stays in this browser. No account or cloud sync. Chrome may process speech through its recognition service.</p></div></div>
              <p className="footer-note">Vaidya Scribe documents what the doctor says. It does not diagnose or suggest treatment. Always review the prescription before sharing.</p>
            </aside>
          </div>
        ) : screen === 'draft' && draft ? (
          <section className="card main-card">
            <div className="draft-topline">
              <div className="patient-summary"><span className="person-initial">{draft.patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('') || 'PT'}</span><div><strong>{draft.patient.name || 'Unnamed patient'}</strong><span>{draft.patient.age ? `${draft.patient.age} years` : 'Age not recorded'} · {draft.patient.phone || 'No phone number'}</span></div></div>
              <button className="button button-quiet compact-button" type="button" onClick={() => setScreen('visit')}><ArrowLeft size={14} /> Back</button>
            </div>
            <div className="confidence-card"><Sparkles size={17} /><div><strong>{draft.medicines.length} medicine{draft.medicines.length === 1 ? '' : 's'} noted. {blockingIssues.length ? `${blockingIssues.length} thing${blockingIssues.length === 1 ? '' : 's'} to check.` : 'Ready for your review.'}</strong><span>Draft is based only on the transcript. No diagnosis is inferred.</span></div></div>
            {!online && <div className="inline-alert amber" style={{ marginBottom: 14 }}><WifiOff size={15} /> Offline: transcript and draft are saved on this device. Nothing has been sent.</div>}
            <div className="draft-section">
              <div className="draft-section-head"><h3><Activity size={15} /> Complaints & findings</h3><span className="demo-label">Editable</span></div>
              <label className="screen-reader" htmlFor="complaints">Complaints</label><textarea id="complaints" className="textarea" value={draft.complaints.join('\n')} onChange={(event) => updateDraftList('complaints', event.target.value)} placeholder="Complaints, one per line" />
            </div>
            <div className="draft-section">
              <div className="draft-section-head"><h3><ClipboardList size={15} /> Vitals</h3></div>
              <input className="input" aria-label="Vitals" value={draft.vitals.join(', ')} onChange={(event) => updateDraftList('vitals', event.target.value)} placeholder="Only values spoken, e.g. BP 140/90" />
            </div>
            <div className="draft-section">
              <div className="draft-section-head"><h3><Stethoscope size={15} /> Diagnosis</h3><span className="empty-value">Left blank if not spoken</span></div>
              <input className="input" value={draft.diagnosis} onChange={(event) => updateDraftField('diagnosis', event.target.value)} placeholder="No diagnosis stated" aria-label="Diagnosis" />
            </div>
            <div className="draft-section">
              <div className="draft-section-head"><h3><Pill size={15} /> Medicines</h3><span className="demo-label">{draft.medicines.length} items</span></div>
              {draft.medicines.length === 0 ? <p className="empty-value">No medicine was clearly detected. Add only what was spoken.</p> : null}
              <div className="medicine-table-wrap">
                <table className="medicine-table">
                  <thead><tr><th>Drug</th><th>Strength</th><th>Dose</th><th>Frequency</th><th>Timing</th><th>Duration</th></tr></thead>
                  <tbody>
                    {draft.medicines.map((medicine, index) => {
                      const doseNumber = getDoseInMilligrams(medicine.dose)
                      const drugName = medicine.drug.toLocaleLowerCase()
                      const maxDose = drugName.includes('paracetamol') || drugName === 'acetaminophen' || ['dolo', 'dolo 650', 'crocin', 'calpol'].includes(drugName) ? 1000 : null
                      const highDose = maxDose !== null && doseNumber !== null && doseNumber > maxDose
                      return (
                        <tr key={medicine.id}>
                          {(['drug', 'strength', 'dose', 'frequency', 'timing', 'duration'] as const).map((field) => {
                            const value = medicine[field]
                            const required = field !== 'timing'
                            const uncertain = (required || value.trim().length > 0) && (medicine.fieldConfidence[field] !== 'high' || (field === 'drug' && medicine.drugCandidates.length > 0))
                            const danger = field === 'dose' && highDose && !medicine.doseAcknowledged
                            const labels: Record<typeof field, string> = { drug: 'Drug', strength: 'Strength', dose: 'Dose', frequency: 'Frequency', timing: 'Timing', duration: 'Duration' }
                            return (
                              <td className={field === 'drug' ? 'medicine-name-cell' : ''} key={field}>
                                <input
                                  className={`input${uncertain ? ' field-uncertain' : ''}${danger ? ' field-danger' : ''}`}
                                  value={value}
                                  onChange={(event) => updateMedicine(index, field, event.target.value)}
                                  aria-label={`${labels[field]} for medicine ${index + 1}`}
                                  placeholder={field === 'timing' ? 'Optional' : `Enter ${field}`}
                                />
                                {uncertain && <span className="field-status"><AlertTriangle size={11} />Check this field</span>}
                                {uncertain && value.trim() && <button className="review-field-button" type="button" onClick={() => updateMedicine(index, field, value)}>Mark reviewed</button>}
                                {field === 'drug' && medicine.drugCandidates.length > 0 && <div className="medicine-candidates">{medicine.drugCandidates.map((candidate) => <button className="candidate-chip" type="button" key={candidate} onClick={() => selectCandidate(index, candidate)}>{candidate}</button>)}</div>}
                                {danger && <span className="field-status red"><AlertTriangle size={11} />Dose check karein</span>}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {draft.medicines.map((medicine, index) => {
                const doseNumber = getDoseInMilligrams(medicine.dose)
                const drugName = medicine.drug.toLocaleLowerCase()
                const maxDose = drugName.includes('paracetamol') || drugName === 'acetaminophen' || ['dolo', 'dolo 650', 'crocin', 'calpol'].includes(drugName) ? 1000 : null
                const highDose = maxDose !== null && doseNumber !== null && doseNumber > maxDose
                return highDose ? <label className="consent-row" key={`ack-${medicine.id}`}><input type="checkbox" checked={medicine.doseAcknowledged} onChange={(event) => acknowledgeDose(index, event.target.checked)} /><span>I independently checked and acknowledge this dose before confirming.</span></label> : null
              })}
              <div className="medicine-foot"><button className="button button-secondary compact-button" type="button" onClick={() => setDraft((current) => current ? { ...current, medicines: [...current.medicines, makeEmptyMedicine()] } : current)}><Pill size={13} /> Add medicine</button></div>
            </div>
            <div className="draft-section">
              <div className="draft-section-head"><h3><FileText size={15} /> Advice</h3></div>
              <textarea className="textarea" value={draft.advice.join('\n')} onChange={(event) => updateDraftList('advice', event.target.value)} placeholder="Advice from the doctor, one per line" aria-label="Advice" />
            </div>
            <div className="draft-section">
              <div className="draft-section-head"><h3><Clock3 size={15} /> Follow-up</h3></div>
              <input className="input" value={draft.followUp} onChange={(event) => updateDraftField('followUp', event.target.value)} placeholder="Only if mentioned" aria-label="Follow-up" />
            </div>
            <div className="draft-section">
              <div className="draft-section-head"><h3><Languages size={15} /> Patient message preview</h3>{languageControl}</div>
              <p className="message-preview">{getPatientMessage(draft)}</p>
              <button className="button button-secondary compact-button" type="button" style={{ marginTop: 9 }} onClick={playPatientMessage}><Volume2 size={14} /> Play message</button>
            </div>
            {blockingIssues.length > 0 && <div className="inline-alert amber" role="alert"><AlertTriangle size={16} /><div><strong>Resolve these before confirming</strong><ul style={{ margin: '5px 0 0', paddingLeft: 17 }}>{blockingIssues.slice(0, 5).map((issue) => <li key={issue}>{issue}</li>)}</ul></div></div>}
            <div className="draft-footer">
              <button className="button button-danger compact-button" type="button" onClick={() => void removeVisit()}><Trash2 size={14} /> Delete this visit</button>
              <span className="footer-small">Reviewed by Dr. Meera Joshi<br />Your confirmation is required before sharing.</span>
              <button className="button button-secondary compact-button" type="button" onClick={editWithVoice}><Mic size={14} /> Edit by voice</button>
              <button className="button button-primary button-large" type="button" disabled={blockingIssues.length > 0} onClick={() => void confirmDraft()}><CheckCircle2 size={17} /> Confirm & send</button>
            </div>
          </section>
        ) : screen === 'output' && draft ? (
          <section className="card main-card">
            <div className="inline-alert amber no-print"><CheckCircle2 size={16} /> Confirmed by Dr. Meera Joshi. The patient has not been messaged yet.</div>
            <div className="output-actions">
              <button className="button button-primary" type="button" onClick={openWhatsApp}><Send size={15} /> Send on WhatsApp</button>
              <button className="button button-secondary" type="button" onClick={playPatientMessage}><Volume2 size={15} /> Play message</button>
              <button className="button button-secondary" type="button" onClick={() => window.print()}><Printer size={15} /> Print prescription</button>
              <button className="button button-secondary" type="button" onClick={() => { setScreen('draft') }}><FileText size={15} /> Edit draft</button>
            </div>
            <div className="section-title no-print"><span className="step-icon"><MessageCircleIcon /></span><div><h2>Patient message</h2><p>In {draft.patient.language}; confirm before sharing in WhatsApp.</p></div></div>
            <div className="message-preview no-print">{getPatientMessage(draft)}</div>
            <article className="prescription-paper">
              <div className="prescription-header">
                <div><h2>Joshi Family Clinic</h2><p>Dr. Meera Joshi · General Physician<br />Nashik, Maharashtra · +91 253 000 0000</p></div>
                <span className="rx-mark">Rx</span>
              </div>
              <div className="rx-meta">
                <div><span>Patient: </span><strong>{draft.patient.name || '—'}</strong></div>
                <div><span>Date: </span><strong>{friendlyDate(savedVisit?.createdAt ?? new Date().toISOString())}</strong></div>
                <div><span>Age: </span><strong>{draft.patient.age || '—'}</strong></div>
                <div><span>Phone: </span><strong>{draft.patient.phone || '—'}</strong></div>
              </div>
              {draft.diagnosis && <p className="rx-diagnosis"><strong>Diagnosis:</strong> {draft.diagnosis}</p>}
              {draft.complaints.length > 0 && <p className="rx-diagnosis"><strong>Complaints:</strong> {draft.complaints.join(', ')}</p>}
              {draft.vitals.length > 0 && <p className="rx-diagnosis"><strong>Vitals:</strong> {draft.vitals.join(', ')}</p>}
              {draft.medicines.length > 0 && <table className="rx-table"><thead><tr><th>#</th><th>Medicine</th><th>Dose</th><th>Frequency / timing</th><th>Duration</th></tr></thead><tbody>{draft.medicines.map((medicine, index) => <tr key={medicine.id}><td>{index + 1}</td><td><strong>{medicine.drug}</strong>{medicine.strength ? ` · ${medicine.strength}` : ''}</td><td>{medicine.dose}</td><td>{[medicine.frequency, medicine.timing].filter(Boolean).join(' · ')}</td><td>{medicine.duration}</td></tr>)}</tbody></table>}
              {draft.advice.length > 0 && <p className="rx-advice"><strong>Advice:</strong> {draft.advice.join('; ')}</p>}
              {draft.followUp && <p className="rx-advice"><strong>Follow-up:</strong> {draft.followUp}</p>}
              <div className="rx-signature"><div className="signature-line">Dr. Meera Joshi · Signature</div></div>
              <p className="reviewed-line">Reviewed by Dr. Meera Joshi · This document records the clinician-reviewed consultation.</p>
            </article>
            <div className="output-actions no-print"><button className="button button-secondary" type="button" onClick={startNewPatient}><UserRound size={15} /> Start next patient</button><button className="button button-quiet" type="button" onClick={() => setScreen('history')}><History size={15} /> View history</button><button className="button button-danger" type="button" onClick={() => void removeVisit()}><Trash2 size={15} /> Delete this visit</button></div>
          </section>
        ) : null}
      </main>

      <nav className="mobile-nav" aria-label="Main navigation">
        <button className={screen !== 'history' ? 'active' : ''} type="button" onClick={() => screen === 'draft' || screen === 'output' ? setScreen('visit') : startNewPatient()}><Mic size={17} /><span>Consult</span></button>
        <button className={screen === 'history' ? 'active' : ''} type="button" onClick={() => setScreen('history')}><History size={17} /><span>History</span></button>
      </nav>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function MessageCircleIcon() {
  return <Send size={17} />
}

export default App
