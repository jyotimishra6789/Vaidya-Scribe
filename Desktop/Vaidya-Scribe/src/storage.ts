import type { SavedVisit, VisitDraft } from './types'

const DATABASE_NAME = 'vaidya-scribe-local'
const STORE_NAME = 'visits'
const DRAFT_STORE = 'drafts'
const PATIENT_STORE = 'patients'
const VERSION = 3

export interface DraftSnapshot {
  id: string
  updatedAt: string
  transcript: string
  draft: VisitDraft
}

const seededVisits: SavedVisit[] = [
  {
    id: 'demo-ramesh-1',
    patient: { name: 'Ramesh Patil', age: '54', phone: '9876500010', language: 'Hindi' },
    complaints: ['Fever'],
    vitals: [],
    diagnosis: '',
    medicines: [{
      id: 'demo-ramesh-med-1', drug: 'Paracetamol', strength: '500 mg', dose: '500 mg',
      frequency: '3 times daily', timing: 'After food', duration: '3 days',
      confidence: 'high', fieldConfidence: { drug: 'high', strength: 'high', dose: 'high', frequency: 'high', timing: 'high', duration: 'high' },
      drugCandidates: [], doseAcknowledged: false,
    }],
    advice: ['Drink plenty of water'],
    followUp: '3 days',
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    confirmed: true,
  },
  {
    id: 'demo-ramesh-2',
    patient: { name: 'Ramesh Patil', age: '54', phone: '9876500010', language: 'Hindi' },
    complaints: ['Throat discomfort'],
    vitals: [],
    diagnosis: '',
    medicines: [{
      id: 'demo-ramesh-med-2', drug: 'Paracetamol', strength: '500 mg', dose: '500 mg',
      frequency: 'As discussed', timing: 'After food', duration: '2 days',
      confidence: 'high', fieldConfidence: { drug: 'high', strength: 'high', dose: 'high', frequency: 'high', timing: 'high', duration: 'high' },
      drugCandidates: [], doseAcknowledged: false,
    }],
    advice: ['Return if symptoms continue'],
    followUp: '1 week',
    createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    confirmed: true,
  },
  {
    id: 'demo-sunita-1',
    patient: { name: 'Sunita Deshmukh', age: '42', phone: '9876500020', language: 'Marathi' },
    complaints: ['Headache'],
    vitals: [],
    diagnosis: '',
    medicines: [],
    advice: ['Rest'],
    followUp: '',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    confirmed: true,
  },
  {
    id: 'demo-arjun-1',
    patient: { name: 'Arjun Shah', age: '9', phone: '9876500030', language: 'Hindi' },
    complaints: ['Fever'],
    vitals: [],
    diagnosis: '',
    medicines: [],
    advice: ['Review if symptoms continue'],
    followUp: '2 days',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    confirmed: true,
  },
]

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('This browser does not support local IndexedDB storage.'))
      return
    }
    const request = indexedDB.open(DATABASE_NAME, VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('phone', 'patient.phone', { unique: false })
        store.createIndex('createdAt', 'createdAt', { unique: false })
      }
      if (!database.objectStoreNames.contains(DRAFT_STORE)) {
        database.createObjectStore(DRAFT_STORE, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(PATIENT_STORE)) {
        database.createObjectStore(PATIENT_STORE, { keyPath: 'phone' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Unable to open local visit storage.'))
  })
}

function runTransaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDatabase().then((database) => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode)
    const request = action(transaction.objectStore(STORE_NAME))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Local visit storage failed.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => reject(transaction.error ?? new Error('Local visit storage transaction failed.'))
  }))
}

export async function initializeVisits(): Promise<SavedVisit[]> {
  const existing = await runTransaction('readonly', (store) => store.getAll())
  if (existing.length === 0) {
    for (const visit of seededVisits) await saveVisit(visit)
    return [...seededVisits]
  }
  for (const visit of existing) {
    if (visit.patient.phone.trim()) {
      await runPatientTransaction(visit.patient)
    }
  }
  return existing.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function saveVisit(visit: SavedVisit): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, PATIENT_STORE], 'readwrite')
    transaction.objectStore(STORE_NAME).put(visit)
    if (visit.patient.phone.trim()) transaction.objectStore(PATIENT_STORE).put(visit.patient)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to save the visit.'))
    }
  })
}

export async function deleteVisit(id: string): Promise<void> {
  await runTransaction('readwrite', (store) => store.delete(id))
}

export async function saveDraftSnapshot(snapshot: {
  id: string
  updatedAt: string
  transcript: string
  draft: VisitDraft
}): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, 'readwrite')
    transaction.objectStore(DRAFT_STORE).put(snapshot)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to save the local draft.'))
    }
  })
}

export async function loadLatestDraftSnapshot(): Promise<DraftSnapshot | null> {
  const database = await openDatabase()
  return new Promise<DraftSnapshot | null>((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, 'readonly')
    const request = transaction.objectStore(DRAFT_STORE).getAll() as IDBRequest<DraftSnapshot[]>
    request.onsuccess = () => {
      const snapshots = request.result.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      resolve(snapshots[0] ?? null)
    }
    request.onerror = () => reject(request.error ?? new Error('Unable to load the offline draft.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to read the offline draft.'))
  })
}

export async function deleteDraftSnapshot(id: string): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, 'readwrite')
    transaction.objectStore(DRAFT_STORE).delete(id)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to delete the local draft.'))
    }
  })
}

function runPatientTransaction(patient: SavedVisit['patient']): Promise<void> {
  return openDatabase().then((database) => new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PATIENT_STORE, 'readwrite')
    transaction.objectStore(PATIENT_STORE).put(patient)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Unable to update the local patient record.'))
    }
  }))
}
