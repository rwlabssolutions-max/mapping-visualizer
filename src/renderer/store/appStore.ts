import { create } from 'zustand'
import { parseDocument } from '../utils/documentParser'
import type {
  FlatDocument,
  TransformationStep,
  LookupTable,
  QualityCheck,
  ProjectData
} from '../types'

interface AppState {
  projectName: string
  sourceText: string
  sourceDocument: FlatDocument
  pipeline: TransformationStep[]
  currentViewIndex: number  // 0 = source, k = after step k
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]

  // Actions
  setProjectName: (name: string) => void
  setSourceText: (text: string) => void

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

  loadProject: (data: ProjectData) => void
  resetProject: () => void
  exportProject: () => ProjectData
}

const DEFAULT_STATE = {
  projectName: 'Untitled Project',
  sourceText: '',
  sourceDocument: {} as FlatDocument,
  pipeline: [] as TransformationStep[],
  currentViewIndex: 0,
  lookupTables: [] as LookupTable[],
  qualityChecks: [] as QualityCheck[]
}

export const useAppStore = create<AppState>()((set, get) => ({
  ...DEFAULT_STATE,

  setProjectName: (name) => set({ projectName: name }),

  setSourceText: (text) =>
    set({ sourceText: text, sourceDocument: parseDocument(text), currentViewIndex: 0 }),

  addStep: (step) =>
    set((s) => ({
      pipeline: [...s.pipeline, step],
      currentViewIndex: s.pipeline.length + 1
    })),

  updateStep: (id, step) =>
    set((s) => ({ pipeline: s.pipeline.map((p) => (p.id === id ? step : p)) })),

  removeStep: (id) =>
    set((s) => {
      const idx = s.pipeline.findIndex((p) => p.id === id)
      const next = s.pipeline.filter((p) => p.id !== id)
      const newView = Math.min(s.currentViewIndex, next.length)
      return { pipeline: next, currentViewIndex: idx < s.currentViewIndex ? newView : newView }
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

  loadProject: (data) =>
    set({
      projectName: data.projectName,
      sourceText: data.sourceText,
      sourceDocument: parseDocument(data.sourceText),
      pipeline: data.pipeline,
      lookupTables: data.lookupTables,
      qualityChecks: data.qualityChecks,
      currentViewIndex: 0
    }),

  resetProject: () => set({ ...DEFAULT_STATE, sourceDocument: {} }),

  exportProject: () => {
    const s = get()
    return {
      version: '1.0' as const,
      projectName: s.projectName,
      sourceText: s.sourceText,
      pipeline: s.pipeline,
      lookupTables: s.lookupTables,
      qualityChecks: s.qualityChecks
    }
  }
}))
