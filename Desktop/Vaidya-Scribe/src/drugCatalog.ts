const COMMON_DRUGS = [
  'Acetaminophen', 'Acyclovir', 'Albendazole', 'Alprazolam', 'Amlodipine',
  'Amoxicillin', 'Amoxicillin-clavulanate', 'Atenolol', 'Atorvastatin', 'Azithromycin',
  'Baclofen', 'Betahistine', 'Bisoprolol', 'Cefixime', 'Cefpodoxime',
  'Ceftriaxone', 'Cetirizine', 'Chlorpheniramine', 'Cilnidipine', 'Ciprofloxacin',
  'Clarithromycin', 'Clopidogrel', 'Clotrimazole', 'Dexamethasone', 'Diclofenac',
  'Dicyclomine', 'Domperidone', 'Doxycycline', 'Drotaverine', 'Enalapril',
  'Esomeprazole', 'Etizolam', 'Famotidine', 'Fluconazole', 'Folic acid',
  'Furosemide', 'Gabapentin', 'Glimepiride', 'Glipizide', 'Hydrochlorothiazide',
  'Ibuprofen', 'Insulin', 'Iron', 'Itraconazole', 'Ivermectin',
  'Ketoconazole', 'Lansoprazole', 'Levocetirizine', 'Levofloxacin', 'Levothyroxine',
  'Linezolid', 'Loperamide', 'Losartan', 'Metformin', 'Methylprednisolone',
  'Metoclopramide', 'Metoprolol', 'Metronidazole', 'Montelukast', 'Mupirocin',
  'Naproxen', 'Nifedipine', 'Nitrofurantoin', 'Norfloxacin', 'Omeprazole',
  'Ondansetron', 'Pantoprazole', 'Paracetamol', 'Phenylephrine', 'Prednisolone',
  'Propranolol', 'Rabeprazole', 'Ranitidine', 'Rosuvastatin', 'Salbutamol',
  'Sertraline', 'Sildenafil', 'Spironolactone', 'Telmisartan', 'Theophylline',
  'Tramadol', 'Tranexamic acid', 'Vitamin B complex', 'Vitamin C', 'Vitamin D3',
  'Warfarin', 'Dolo', 'Crocin', 'Calpol', 'Combiflam',
  'Augmentin', 'Azithral', 'Zithromax', 'Allegra', 'Alerid',
  'Amoxil', 'Azee', 'Cetzine', 'Cifran', 'Ciplox',
  'Dolo 650', 'Ecosprin', 'Glycomet', 'Pan-D', 'Pan 40',
  'Shelcal', 'Thyronorm', 'Telma', 'Zerodol', 'Omez',
] as const

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '')
}

function editDistance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = row[0]
    row[0] = leftIndex
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const previous = row[rightIndex]
      row[rightIndex] = Math.min(
        row[rightIndex] + 1,
        row[rightIndex - 1] + 1,
        diagonal + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      )
      diagonal = previous
    }
  }
  return row[right.length]
}

export function exactDrugName(spoken: string): string | null {
  const token = normalize(spoken)
  return COMMON_DRUGS.find((drug) => normalize(drug) === token) ?? null
}

export function matchDrugCandidates(spoken: string): string[] {
  const token = normalize(spoken)
  if (!token) return []
  const matches = COMMON_DRUGS
    .map((drug, index) => ({ drug, index, distance: editDistance(token, normalize(drug)) }))
    .filter((match) => match.distance <= Math.max(2, Math.floor(token.length * 0.32)))
    .sort((left, right) => left.distance - right.distance || left.index - right.index)
  return matches.slice(0, 3).map((match) => match.drug)
}

export const COMMON_DRUG_COUNT = COMMON_DRUGS.length
