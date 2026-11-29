import type { Confidence, Medicine, MedicineField, Patient, VisitDraft } from './types'
import { exactDrugName, matchDrugCandidates } from './drugCatalog'

export const STRUCTURING_SYSTEM_PROMPT =
  'Extract only what was said. Never add diagnoses, drugs or doses that were not spoken. Mark uncertain fields low confidence.'

export const STRUCTURING_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['patient', 'complaints', 'vitals', 'diagnosis', 'medicines', 'advice', 'followUp'],
  properties: {
    patient: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'age', 'phone', 'language'],
      properties: {
        name: { type: 'string' },
        age: { type: 'string' },
        phone: { type: 'string' },
        language: { type: 'string', enum: ['Hindi', 'Marathi', 'English'] },
      },
    },
    complaints: { type: 'array', items: { type: 'string' } },
    vitals: { type: 'array', items: { type: 'string' } },
    diagnosis: { type: 'string' },
    medicines: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'drug', 'strength', 'dose', 'frequency', 'timing', 'duration', 'confidence', 'fieldConfidence', 'drugCandidates', 'doseAcknowledged'],
        properties: {
          id: { type: 'string' },
          drug: { type: 'string' },
          strength: { type: 'string' },
          dose: { type: 'string' },
          frequency: { type: 'string' },
          timing: { type: 'string' },
          duration: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          fieldConfidence: {
            type: 'object',
            additionalProperties: false,
            required: ['drug', 'strength', 'dose', 'frequency', 'timing', 'duration'],
            properties: {
              drug: { type: 'string', enum: ['high', 'medium', 'low'] },
              strength: { type: 'string', enum: ['high', 'medium', 'low'] },
              dose: { type: 'string', enum: ['high', 'medium', 'low'] },
              frequency: { type: 'string', enum: ['high', 'medium', 'low'] },
              timing: { type: 'string', enum: ['high', 'medium', 'low'] },
              duration: { type: 'string', enum: ['high', 'medium', 'low'] },
            },
          },
          drugCandidates: { type: 'array', items: { type: 'string' } },
          doseAcknowledged: { type: 'boolean' },
        },
      },
    },
    advice: { type: 'array', items: { type: 'string' } },
    followUp: { type: 'string' },
  },
} as const

export const SAMPLE_TRANSCRIPTS = [
  {
    label: 'Hindi-English fever',
    text: 'Bukhar teen din se hai, gale mein dard. BP 140/90. Paracetamol 500, din mein teen baar, khaane ke baad, 3 din. Azithromycin 500, ek baar subah, 3 din. Paani zyada pina. 3 din baad aana.',
  },
  {
    label: 'Marathi-English',
    text: 'Tin divas tap aahe, Dolo 650, jevanaanantar, tin vela, tin divas. Paani jaast pya.',
  },
  {
    label: 'Noisy / uncertain',
    text: 'Ajithromaisin do sau pachaas... BD... paanch din',
  },
]

const confidence = (value: Confidence = 'high'): Record<MedicineField, Confidence> => ({
  drug: value,
  strength: value,
  dose: value,
  frequency: value,
  timing: value,
  duration: value,
})

const createMedicine = (
  drug: string,
  strength: string,
  dose: string,
  frequency: string,
  timing: string,
  duration: string,
  overrides: Partial<Record<MedicineField, Confidence>> = {},
  candidates: string[] = [],
): Medicine => {
  const fieldConfidence = { ...confidence(), ...overrides }
  const values = Object.values(fieldConfidence)
  return {
    id: crypto.randomUUID(),
    drug,
    strength,
    dose,
    frequency,
    timing,
    duration,
    confidence: values.includes('low') ? 'low' : values.includes('medium') ? 'medium' : 'high',
    fieldConfidence,
    drugCandidates: candidates,
    doseAcknowledged: false,
  }
}

const has = (text: string, ...words: string[]) => words.some((word) => {
  if (['bd', 'tds', 'od', 'ac', 'pc'].includes(word)) return new RegExp(`\\b${word}\\b`, 'i').test(text)
  return text.includes(word)
})

function medicineContext(text: string, medicineName: string, otherNames: string[]): string {
  const start = text.indexOf(medicineName)
  if (start < 0) return ''
  const contentStart = start + medicineName.length
  const nextMedicine = otherNames
    .map((name) => text.indexOf(name, contentStart))
    .filter((index) => index >= 0)
    .sort((left, right) => left - right)[0]
  return text.slice(contentStart, nextMedicine ?? text.length)
}

function getFrequency(text: string): string {
  if (has(text, 'teen baar', 'tin vela', 'teen vela', 'three times', '3 times', 'tds')) return '3 times daily'
  if (has(text, 'bd', 'twice', 'do baar', 'din mein do baar')) return 'Twice daily'
  if (has(text, 'ek baar', 'once', 'od', 'din mein ek baar')) return 'Once daily'
  return ''
}

function getTiming(text: string): string {
  if (has(text, 'khaane ke baad', 'khane ke baad', 'after food', 'jevanaanantar', 'pc')) return 'After food'
  if (has(text, 'khaane se pehle', 'khane se pehle', 'before food', 'ac')) return 'Before food'
  if (has(text, 'subah', 'morning')) return 'Morning'
  return ''
}

function getDuration(text: string): string {
  const numeric = text.match(/\b(\d+)\s*(?:din|days?)\b/i)
  if (numeric) return `${numeric[1]} days`
  if (has(text, 'teen din', 'tin divas', 'three days')) return '3 days'
  if (has(text, 'paanch din', 'five days')) return '5 days'
  return ''
}

export function validateDraft(value: unknown): VisitDraft {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Draft is not an object.')
  const draft = value as Partial<VisitDraft>
  const patient = draft.patient
  const isStringArray = (items: unknown): items is string[] => Array.isArray(items) && items.every((item) => typeof item === 'string')
  if (!patient || typeof patient.name !== 'string' || typeof patient.age !== 'string'
    || typeof patient.phone !== 'string' || !['Hindi', 'Marathi', 'English'].includes(patient.language)
    || !isStringArray(draft.complaints) || !isStringArray(draft.vitals)
    || !Array.isArray(draft.medicines) || !isStringArray(draft.advice)
    || typeof draft.diagnosis !== 'string' || typeof draft.followUp !== 'string') {
    throw new Error('Draft did not match the expected prescription structure.')
  }
  for (const medicine of draft.medicines) {
    if (!medicine || typeof medicine.id !== 'string' || typeof medicine.drug !== 'string'
      || typeof medicine.strength !== 'string' || typeof medicine.dose !== 'string'
      || typeof medicine.frequency !== 'string' || typeof medicine.timing !== 'string'
      || typeof medicine.duration !== 'string' || !['high', 'medium', 'low'].includes(medicine.confidence)
      || typeof medicine.doseAcknowledged !== 'boolean' || !isStringArray(medicine.drugCandidates)
      || !medicine.fieldConfidence
      || !['drug', 'strength', 'dose', 'frequency', 'timing', 'duration'].every((field) =>
        ['high', 'medium', 'low'].includes(medicine.fieldConfidence[field as MedicineField]))) {
      throw new Error('A medicine entry is missing required structured fields.')
    }
  }
  return {
    ...draft,
    medicines: draft.medicines.map((medicine) => ({ ...medicine, doseAcknowledged: false })),
  } as VisitDraft
}

export function structureTranscript(transcript: string, patient: Patient): VisitDraft {
  const text = transcript.toLocaleLowerCase()
  const medicines: Medicine[] = []

  if (has(text, 'ajithromaisin', 'azithromaisin', 'do sau pachaas', 'two hundred fifty')) {
    const context = medicineContext(text, 'ajithromaisin', [])
    medicines.push(createMedicine(
      'Ajithromaisin',
      '250 mg',
      '250 mg',
      getFrequency(context),
      '',
      getDuration(context),
      { drug: 'low', strength: 'low', dose: 'low', frequency: getFrequency(context) ? 'high' : 'low', duration: getDuration(context) ? 'high' : 'low' },
      ['Azithromycin', 'Erythromycin', 'Azilsartan'],
    ))
  } else {
    if (has(text, 'paracetamol', 'acetaminophen')) {
      const medicineName = text.includes('paracetamol') ? 'paracetamol' : 'acetaminophen'
      const context = medicineContext(text, medicineName, ['azithromycin', 'dolo'])
      const dose = transcript.match(/\b(?:paracetamol|acetaminophen)\s*(\d{2,4})\b/i)?.[1]
      const frequency = getFrequency(context)
      const timing = getTiming(context)
      const duration = getDuration(context)
      medicines.push(createMedicine(
        'Paracetamol', dose ? `${dose} mg` : '', dose ? `${dose} mg` : '',
        frequency, timing, duration,
        {
          strength: dose ? 'high' : 'low',
          dose: dose ? 'high' : 'low',
          frequency: frequency ? 'high' : 'low',
          timing: timing ? 'high' : 'low',
          duration: duration ? 'high' : 'low',
        },
      ))
    }
    if (has(text, 'azithromycin', 'azithromaisin', 'azitrom')) {
      const medicineName = text.includes('azithromycin') ? 'azithromycin' : text.includes('azithromaisin') ? 'azithromaisin' : 'azitrom'
      const context = medicineContext(text, medicineName, ['paracetamol', 'dolo'])
      const dose = transcript.match(/\b(?:azithromycin|azithromaisin|azitrom)\s*(\d{2,4})\b/i)?.[1]
      const frequency = getFrequency(context)
      const timing = getTiming(context)
      const duration = getDuration(context)
      medicines.push(createMedicine(
        'Azithromycin', dose ? `${dose} mg` : '', dose ? `${dose} mg` : '',
        frequency, timing, duration,
        {
          strength: dose ? 'high' : 'low',
          dose: dose ? 'high' : 'low',
          frequency: frequency ? 'high' : 'low',
          timing: timing ? 'high' : 'low',
          duration: duration ? 'high' : 'low',
        },
      ))
    }
    if (has(text, 'dolo')) {
      const context = medicineContext(text, 'dolo', ['paracetamol', 'azithromycin'])
      const dose = transcript.match(/\bdolo\s*(\d{2,4})\b/i)?.[1]
      const formattedDose = dose ? `${dose} mg` : ''
      const frequency = getFrequency(context)
      const timing = getTiming(context)
      const duration = getDuration(context)
      medicines.push(createMedicine(
        'Dolo', formattedDose, formattedDose,
        frequency, timing, duration,
        {
          strength: dose ? 'high' : 'low',
          dose: dose ? 'high' : 'low',
          frequency: frequency ? 'high' : 'low',
          timing: timing ? 'high' : 'low',
          duration: duration ? 'high' : 'low',
        },
      ))
    }
  }

  const mentionedMedicines = Array.from(transcript.matchAll(/\b([a-z][a-z-]{3,})\s+(\d{2,4})\b/gi))
  for (const match of mentionedMedicines) {
    const spokenDrug = match[1]
    const exactName = exactDrugName(spokenDrug)
    const candidates = exactName ? [] : matchDrugCandidates(spokenDrug)
    if (!exactName && candidates.length === 0) continue
    if (medicines.some((medicine) => medicine.drug.toLocaleLowerCase() === exactName?.toLocaleLowerCase())) continue
    const amount = `${match[2]} mg`
    const frequency = has(text, 'teen baar', 'tin vela', 'teen vela', 'three times', '3 times', 'tds') ? '3 times daily'
      : has(text, 'bd', 'twice', 'do baar') ? 'Twice daily'
        : has(text, 'ek baar', 'once', 'od') ? 'Once daily' : ''
    const duration = has(text, '3 din', 'teen din', 'tin divas', 'three days') ? '3 days'
      : has(text, '5 din', 'paanch din', 'five days') ? '5 days' : ''
    const timing = has(text, 'khaane ke baad', 'khane ke baad', 'after food', 'jevanaanantar', 'pc') ? 'After food'
      : has(text, 'khaane se pehle', 'khane se pehle', 'before food', 'ac') ? 'Before food'
      : has(text, 'subah', 'morning') ? 'Morning' : ''
    medicines.push(createMedicine(
      exactName ?? spokenDrug,
      amount,
      amount,
      frequency,
      timing,
      duration,
      exactName
        ? {
            frequency: frequency ? 'high' : 'low',
            timing: timing ? 'high' : 'low',
            duration: duration ? 'high' : 'low',
          }
        : { drug: 'low', strength: 'low', dose: 'low', frequency: 'low', timing: 'low', duration: 'low' },
      candidates,
    ))
  }

  const complaints: string[] = []
  if (has(text, 'bukhar', 'tap', 'fever')) complaints.push('Fever')
  if (has(text, 'gale mein dard', 'throat pain', 'sore throat')) complaints.push('Sore throat')
  if (has(text, 'khansi', 'cough')) complaints.push('Cough')

  const vitals: string[] = []
  const bp = transcript.match(/\b(?:bp\s*)?(\d{2,3}\s*\/\s*\d{2,3})\b/i)
  if (bp && has(text, 'bp')) vitals.push(`BP ${bp[1].replace(/\s/g, '')}`)

  const advice: string[] = []
  if (has(text, 'paani', 'pani', 'water')) advice.push('Drink plenty of water')

  const draft: VisitDraft = {
    patient: { ...patient },
    complaints,
    vitals,
    diagnosis: '',
    medicines,
    advice,
    followUp: has(text, '3 din baad', 'teen din baad', '3 days later') ? '3 days' : '',
  }
  return validateDraft(draft)
}

export async function structureConsultation(transcript: string, patient: Patient): Promise<VisitDraft> {
  const configuredEndpoint = import.meta.env.VITE_STRUCTURING_ENDPOINT?.trim()
  if (!configuredEndpoint || !navigator.onLine) return structureTranscript(transcript, patient)

  const endpoint = new URL(configuredEndpoint, window.location.origin)
  if (endpoint.origin !== window.location.origin) {
    throw new Error('The structuring endpoint must be same-origin to protect patient information.')
  }
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemPrompt: STRUCTURING_SYSTEM_PROMPT,
      schema: STRUCTURING_JSON_SCHEMA,
      transcript,
      patient,
    }),
  })
  if (!response.ok) throw new Error(`The structuring service returned ${response.status}. No prescription was created.`)
  const draft = validateDraft(await response.json())
  return { ...draft, patient: { ...patient } }
}

export function updateMedicineField<T extends MedicineField>(
  medicine: Medicine,
  field: T,
  value: string,
): Medicine {
  const fieldConfidence = { ...medicine.fieldConfidence, [field]: 'high' as const }
  const values = Object.values(fieldConfidence)
  return {
    ...medicine,
    [field]: value,
    fieldConfidence,
    confidence: values.includes('low') ? 'low' : values.includes('medium') ? 'medium' : 'high',
    ...(field === 'drug' ? { drugCandidates: [] } : {}),
    ...(field === 'dose' ? { doseAcknowledged: false } : {}),
  }
}

export function getBlockingIssues(medicines: Medicine[]): string[] {
  const issues: string[] = []
  const maxDoseByDrug: Record<string, number> = {
    paracetamol: 1000,
    acetaminophen: 1000,
    dolo: 1000,
    'dolo 650': 1000,
    crocin: 1000,
    calpol: 1000,
  }
  for (const medicine of medicines) {
    const label = medicine.drug || 'Unresolved medicine'
    if (!medicine.drug.trim() || medicine.fieldConfidence.drug !== 'high' || medicine.drugCandidates.length) {
      issues.push(`${label}: confirm the medicine name`)
    }
    for (const field of ['strength', 'dose', 'frequency', 'duration'] as const) {
      if (!medicine[field].trim() || medicine.fieldConfidence[field] !== 'high') {
        issues.push(`${label}: confirm ${field}`)
      }
    }
    if (medicine.timing.trim() && medicine.fieldConfidence.timing !== 'high') {
      issues.push(`${label}: confirm timing`)
    }
    const numericDose = getDoseInMilligrams(medicine.dose)
    const maxDose = maxDoseByDrug[medicine.drug.trim().toLocaleLowerCase()]
    if (maxDose && numericDose !== null && numericDose > maxDose && !medicine.doseAcknowledged) {
      issues.push(`${label}: dose exceeds the demo safety threshold`)
    }
  }
  return issues
}

export function getDoseInMilligrams(value: string): number | null {
  const match = value.match(/(\d+(?:\.\d+)?)\s*(mg|g)?/i)
  if (!match) return null
  const amount = Number.parseFloat(match[1])
  if (!Number.isFinite(amount)) return null
  return match[2]?.toLocaleLowerCase() === 'g' ? amount * 1000 : amount
}

export function emptyPatient(language: Patient['language'] = 'Hindi'): Patient {
  return { name: '', age: '', phone: '', language }
}

