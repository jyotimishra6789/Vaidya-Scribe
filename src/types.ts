export type Language = 'Hindi' | 'Marathi' | 'English'
export type Confidence = 'high' | 'medium' | 'low'
export type MedicineField = 'drug' | 'strength' | 'dose' | 'frequency' | 'timing' | 'duration'

export interface Patient {
  name: string
  age: string
  phone: string
  language: Language
}

export interface Medicine {
  id: string
  drug: string
  strength: string
  dose: string
  frequency: string
  timing: string
  duration: string
  confidence: Confidence
  fieldConfidence: Record<MedicineField, Confidence>
  drugCandidates: string[]
  doseAcknowledged: boolean
}

export interface VisitDraft {
  patient: Patient
  complaints: string[]
  vitals: string[]
  diagnosis: string
  medicines: Medicine[]
  advice: string[]
  followUp: string
}

export interface SavedVisit extends VisitDraft {
  id: string
  createdAt: string
  confirmed: boolean
}
