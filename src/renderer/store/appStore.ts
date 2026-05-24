import { create } from 'zustand'
import { parseDocument } from '../utils/documentParser'
import type {
  FlatDocument,
  TransformationStep,
  LookupTable,
  QualityCheck,
  ProjectData,
  ParsedMapping
} from '../types'

interface AppState {
  projectName: string
  sourceText: string
  sourceDocument: FlatDocument
  pipeline: TransformationStep[]
  currentViewIndex: number
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]
  goldenText: string
  currentMode: 'build' | 'verify'

  setProjectName: (name: string) => void
  setSourceText: (text: string) => void
  setGoldenText: (text: string) => void
  setMode: (mode: 'build' | 'verify') => void

  addStep: (step: TransformationStep) => void
  updateStep: (id: string, step: TransformationStep) => void
  removeStep: (id: string) => void
  moveStep: (id: string, direction: 'up' | 'down') => void
  toggleStepEnabled: (id: string) => void
  setCurrentViewIndex: (index: number) => void

  addLookupTable: (table: LookupTable) => void
  updateLookupTable: (id: string, table: LookupTable) => void
  removeLookupTable: (id: string) => void

  addQualityCheck: (check: QualityCheck) => void
  updateQualityCheck: (id: string, check: QualityCheck) => void
  removeQualityCheck: (id: string) => void

  applyParsedMapping: (mapping: ParsedMapping) => void
  loadProject: (data: ProjectData) => void
  resetProject: () => void
  exportProject: () => ProjectData
}

function goldenChecksFromDoc(doc: FlatDocument): QualityCheck[] {
  return Object.entries(doc).map(([field, value]) => ({
    id: crypto.randomUUID(),
    name: `${field} equals golden`,
    field,
    operator: 'equals' as const,
    expectedValue: value === null || value === undefined ? '' : String(value),
    source: 'golden' as const
  }))
}

const DEFAULT_STATE = {
  projectName: 'Untitled Project',
  sourceText: '',
  sourceDocument: {} as FlatDocument,
  pipeline: [] as TransformationStep[],
  currentViewIndex: 0,
  lookupTables: [] as LookupTable[],
  qualityChecks: [] as QualityCheck[],
  goldenText: '',
  currentMode: 'build' as const
}

export const useAppStore = create<AppState>()((set, get) => ({
  ...DEFAULT_STATE,

  setProjectName: (name) => set({ projectName: name }),

  setSourceText: (text) =>
    set({ sourceText: text, sourceDocument: parseDocument(text), currentViewIndex: 0 }),

  setGoldenText: (text) => {
    const goldenDoc = parseDocument(text)
    const goldenChecks = goldenChecksFromDoc(goldenDoc)
    set((s) => ({
      goldenText: text,
      qualityChecks: [
        ...s.qualityChecks.filter((c) => c.source !== 'golden'),
        ...goldenChecks
      ]
    }))
  },

  setMode: (mode) => set({ currentMode: mode }),

  addStep: (step) =>
    set((s) => ({ pipeline: [...s.pipeline, step], currentViewIndex: s.pipeline.length + 1 })),

  updateStep: (id, step) =>
    set((s) => ({ pipeline: s.pipeline.map((p) => (p.id === id ? step : p)) })),

  removeStep: (id) =>
    set((s) => {
      const next = s.pipeline.filter((p) => p.id !== id)
      return { pipeline: next, currentViewIndex: Math.min(s.currentViewIndex, next.length) }
    }),

  moveStep: (id, direction) =>
    set((s) => {
      const idx = s.pipeline.findIndex((p) => p.id === id)
      if (idx === -1) return s
      if (direction === 'up' && idx === 0) return s
      if (direction === 'down' && idx === s.pipeline.length - 1) return s
      const next = [...s.pipeline]
      const swap = direction === 'up' ? idx - 1 : idx + 1
      ;[next[idx], next[swap]] = [next[swap], next[idx]]
      return { pipeline: next }
    }),

  toggleStepEnabled: (id) =>
    set((s) => ({
      pipeline: s.pipeline.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    })),

  setCurrentViewIndex: (index) => set({ currentViewIndex: index }),

  addLookupTable: (table) => set((s) => ({ lookupTables: [...s.lookupTables, table] })),

  updateLookupTable: (id, table) =>
    set((s) => ({ lookupTables: s.lookupTables.map((t) => (t.id === id ? table : t)) })),

  removeLookupTable: (id) =>
    set((s) => ({ lookupTables: s.lookupTables.filter((t) => t.id !== id) })),

  addQualityCheck: (check) => set((s) => ({ qualityChecks: [...s.qualityChecks, check] })),

  updateQualityCheck: (id, check) =>
    set((s) => ({ qualityChecks: s.qualityChecks.map((c) => (c.id === id ? check : c)) })),

  removeQualityCheck: (id) =>
    set((s) => ({ qualityChecks: s.qualityChecks.filter((c) => c.id !== id) })),

  applyParsedMapping: (mapping) =>
    set((s) => ({
      projectName: mapping.name || s.projectName,
      pipeline: mapping.pipeline,
      lookupTables: mapping.lookupTables,
      qualityChecks: [
        ...s.qualityChecks.filter((c) => c.source === 'golden'),
        ...mapping.qualityChecks.map((c) => ({ ...c, source: (c.source ?? 'spec') as const }))
      ],
      currentViewIndex: 0
    })),

  loadProject: (data) => {
    const goldenText = data.goldenText ?? ''
    const goldenDoc = parseDocument(goldenText)
    const goldenChecks = goldenChecksFromDoc(goldenDoc)
    const nonGoldenChecks = (data.qualityChecks ?? [])
      .filter((c) => c.source !== 'golden')
      .map((c) => ({ ...c, source: (c.source ?? 'manual') as const }))
    set({
      projectName: data.projectName,
      sourceText: data.sourceText,
      sourceDocument: parseDocument(data.sourceText),
      pipeline: data.pipeline,
      lookupTables: data.lookupTables,
      qualityChecks: goldenText ? [...nonGoldenChecks, ...goldenChecks] : nonGoldenChecks,
      goldenText,
      currentViewIndex: 0
    })
  },

  resetProject: () => set({ ...DEFAULT_STATE, sourceDocument: {} }),

  exportProject: () => {
    const s = get()
    return {
      version: '1.0' as const,
      projectName: s.projectName,
      sourceText: s.sourceText,
      goldenText: s.goldenText,
      pipeline: s.pipeline,
      lookupTables: s.lookupTables,
      qualityChecks: s.qualityChecks
    }
  }
}))
