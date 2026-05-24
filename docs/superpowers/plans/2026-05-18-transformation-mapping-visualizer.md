# Transformation & Mapping Visualizer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the UI as a step-focused Before/Step/After layout with a persistent sidebar, Build/Verify mode toggle, golden document verification, and a Markdown/YAML rule import system.

**Architecture:** The existing transformation engine, document parser, and rule-builder modal are kept unchanged. The UI shell (App.tsx, all panel components, Header) is replaced with a sidebar-driven layout. Two new utilities are added: `mappingParser.ts` (Markdown + YAML → internal types) and golden-doc check generation inside the Zustand store.

**Tech Stack:** Electron 31 · React 18 · Zustand 4 · Tailwind 3 · TypeScript · electron-vite · Vitest · yaml (npm)

---

## File map

### New files
| Path | Responsibility |
|---|---|
| `vitest.config.ts` | Vitest config with jsdom environment |
| `src/renderer/utils/mappingParser.ts` | Parse `.mapping.md` / `.mapping.yaml` → `ParsedMapping` |
| `src/renderer/utils/__tests__/mappingParser.test.ts` | Unit tests for the parser |
| `src/renderer/components/sidebar/PipelineSidebar.tsx` | Sidebar: step list, lookup tables, prev/next |
| `src/renderer/components/panels/BeforePanel.tsx` | Document state before current step |
| `src/renderer/components/panels/StepPanel.tsx` | Step detail (Build = blue/editable, Verify = purple/read-only) |
| `src/renderer/components/panels/AfterPanel.tsx` | After state (Build = faded, Verify = Actual\|Golden split) |
| `src/renderer/components/panels/SourcePasteView.tsx` | Full-width source document paste area |
| `src/renderer/components/panels/FinalStepView.tsx` | "◼ Final" selected: summary (Build) / full check view (Verify) |
| `src/renderer/components/overlays/ImportSpecOverlay.tsx` | Slide-down: paste / upload mapping spec |
| `src/renderer/components/overlays/GoldenDocOverlay.tsx` | Slide-down: paste / upload golden document |
| `src/renderer/components/modals/AddCheckModal.tsx` | Modal: add a manual quality check |
| `src/renderer/components/modals/LookupTableModal.tsx` | Modal: create/edit a lookup table |

### Modified files
| Path | Change |
|---|---|
| `package.json` | Add vitest, yaml, @testing-library/react, jsdom; add test scripts |
| `src/renderer/types/index.ts` | Add `goldenText` to `ProjectData`; add `source` to `QualityCheck`; add `ParsedMapping` |
| `src/renderer/store/appStore.ts` | Add `goldenText`, `currentMode`, `setGoldenText`, `setMode` |
| `src/renderer/components/Header.tsx` | Rewrite: mode toggle, import spec, golden doc, overlays |
| `src/renderer/App.tsx` | Rewrite: sidebar + 3-panel layout, routing to Source/step/Final views |
| `src/main/index.ts` | Add `import-spec` IPC handler (file dialog for .md/.yaml/.json) |
| `src/preload/index.ts` | Expose `importSpec` method |

### Deleted after Task 13
`SourceDocument.tsx` · `TransformationPipeline.tsx` · `OutputDocument.tsx` · `QualityChecks.tsx` · `LookupStore.tsx`

---

## Task 1: Testing infrastructure + yaml dependency

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json`

- [ ] **Step 1: Install dependencies**

```bash
cd /Volumes/RWext/rwlabs/transformationandmappingvisualizer
npm install --save-dev vitest @vitest/ui jsdom @testing-library/react @testing-library/user-event @types/jsdom
npm install yaml
```

- [ ] **Step 2: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
    include: ['src/**/__tests__/**/*.test.ts', 'src/**/__tests__/**/*.test.tsx']
  }
})
```

- [ ] **Step 3: Add test scripts to package.json**

Add to the `"scripts"` block:
```json
"test": "vitest run",
"test:watch": "vitest",
"test:ui": "vitest --ui"
```

- [ ] **Step 4: Verify vitest resolves**

```bash
npx vitest --version
```
Expected: prints a version number (2.x).

- [ ] **Step 5: Commit**

```bash
git add vitest.config.ts package.json package-lock.json
git commit -m "chore: add vitest testing infrastructure and yaml dependency"
```

---

## Task 2: Extend types and Zustand store

**Files:**
- Modify: `src/renderer/types/index.ts`
- Modify: `src/renderer/store/appStore.ts`

- [ ] **Step 1: Extend `types/index.ts`**

Add `source` to `QualityCheck`, `goldenText` to `ProjectData`, and the new `ParsedMapping` type. Replace the existing `QualityCheck` and `ProjectData` interfaces and add `ParsedMapping` after them:

```typescript
export interface QualityCheck {
  id: string
  name: string
  field: string
  operator: CheckOperator
  expectedValue: string
  source: 'golden' | 'spec' | 'manual'
}

export interface ProjectData {
  version: '1.0'
  projectName: string
  sourceText: string
  goldenText: string
  pipeline: TransformationStep[]
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]
}

export interface ParsedMapping {
  name: string
  pipeline: TransformationStep[]
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]
}
```

Also update the `Window` type augmentation to include `importSpec`:

```typescript
declare global {
  interface Window {
    electronAPI?: {
      saveProject: (data: string) => Promise<{ success: boolean; filePath?: string }>
      loadProject: () => Promise<{ success: boolean; data?: string }>
      importSpec: () => Promise<{ success: boolean; data?: string; ext?: string }>
    }
  }
}
```

- [ ] **Step 2: Extend `appStore.ts`**

Add `goldenText`, `currentMode`, `setGoldenText`, and `setMode` to the store. The `setGoldenText` action parses the golden text as a flat document and regenerates `'golden'`-tagged checks:

```typescript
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
        ...mapping.qualityChecks
      ],
      currentViewIndex: 0
    })),

  loadProject: (data) =>
    set({
      projectName: data.projectName,
      sourceText: data.sourceText,
      sourceDocument: parseDocument(data.sourceText),
      pipeline: data.pipeline,
      lookupTables: data.lookupTables,
      qualityChecks: (data.qualityChecks ?? []).map((c) => ({
        ...c,
        source: c.source ?? 'manual'
      })),
      goldenText: data.goldenText ?? '',
      currentViewIndex: 0
    }),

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
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/types/index.ts src/renderer/store/appStore.ts
git commit -m "feat: extend types and store for golden doc, mode toggle, parsed mapping"
```

---

## Task 3: Mapping parser utility (TDD)

**Files:**
- Create: `src/renderer/utils/__tests__/mappingParser.test.ts`
- Create: `src/renderer/utils/mappingParser.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// src/renderer/utils/__tests__/mappingParser.test.ts
import { describe, it, expect } from 'vitest'
import { parseMappingDocument } from '../mappingParser'

const mdHeader = '# Mapping: Test\n\n## Steps\n\n| # | Output Field | Operation | Details |\n|---|---|---|---|\n'

describe('parseMappingDocument — Markdown', () => {
  it('extracts the mapping name', () => {
    const md = '# Mapping: My Integration\n\n## Steps\n\n| # | Output Field | Operation | Details |\n|---|---|---|---|\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.name).toBe('My Integration')
  })

  it('parses a copy step', () => {
    const md = mdHeader + '| 1 | customerId | copy | source=id |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline).toHaveLength(1)
    expect(result.pipeline[0].outputField).toBe('customerId')
    expect(result.pipeline[0].operation).toEqual({ type: 'copy', sourceField: 'id' })
    expect(result.pipeline[0].enabled).toBe(true)
  })

  it('parses a concat step with space separator', () => {
    const md = mdHeader + '| 1 | fullName | concat | fields=firstName lastName, separator=" " |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline[0].operation).toEqual({
      type: 'concat', fields: ['firstName', 'lastName'], separator: ' '
    })
  })

  it('parses a concat step with no separator (defaults to space)', () => {
    const md = mdHeader + '| 1 | fullName | concat | fields=firstName lastName |\n'
    const result = parseMappingDocument(md, 'md')
    const op = result.pipeline[0].operation
    if (op.type === 'concat') expect(op.separator).toBe(' ')
  })

  it('resolves lookup table references by name to generated UUIDs', () => {
    const md = [
      '# Mapping: Test', '', '## Steps', '',
      '| # | Output Field | Operation | Details |',
      '|---|---|---|---|',
      '| 1 | statusCode | lookup | source=status, table=StatusMap, default=UNKNOWN |',
      '', '## Lookup Tables', '', '### StatusMap',
      '| Key | Value |', '|-----|-------|', '| active | ACTIVE |', '| inactive | INACTIVE |'
    ].join('\n')
    const result = parseMappingDocument(md, 'md')
    expect(result.lookupTables).toHaveLength(1)
    expect(result.lookupTables[0].name).toBe('StatusMap')
    expect(result.lookupTables[0].entries).toEqual([
      { key: 'active', value: 'ACTIVE' },
      { key: 'inactive', value: 'INACTIVE' }
    ])
    const op = result.pipeline[0].operation
    if (op.type === 'lookup') {
      expect(op.tableId).toBe(result.lookupTables[0].id)
      expect(op.defaultValue).toBe('UNKNOWN')
    }
  })

  it('parses a math step with literal operand', () => {
    const md = mdHeader + '| 1 | total | math | field1=amount, operator=*, operand=1.2 |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline[0].operation).toEqual({
      type: 'math', field1: 'amount', mathOperator: '*',
      operand2Type: 'literal', field2: '', literal2: 1.2
    })
  })

  it('parses a math step with field operand', () => {
    const md = mdHeader + '| 1 | total | math | field1=amount, operator=+, operandField=tax |\n'
    const result = parseMappingDocument(md, 'md')
    const op = result.pipeline[0].operation
    if (op.type === 'math') {
      expect(op.operand2Type).toBe('field')
      expect(op.field2).toBe('tax')
    }
  })

  it('parses a conditional step with quoted then/else values', () => {
    const md = mdHeader + '| 1 | label | conditional | source=status, if=equals active, then="Premium Customer", else=Standard |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline[0].operation).toEqual({
      type: 'conditional', sourceField: 'status', operator: 'equals',
      compareValue: 'active', thenValue: 'Premium Customer', elseValue: 'Standard'
    })
  })

  it('parses a string_transform step', () => {
    const md = mdHeader + '| 1 | nameUp | string_transform | source=fullName, transform=upper |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline[0].operation).toEqual({
      type: 'string_transform', sourceField: 'fullName', transform: 'upper'
    })
  })

  it('parses a split step', () => {
    const md = mdHeader + '| 1 | domain | split | source=email, delimiter=@, index=1 |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline[0].operation).toEqual({
      type: 'split', sourceField: 'email', delimiter: '@', index: 1
    })
  })

  it('parses an expression step', () => {
    const md = mdHeader + '| 1 | code | expression | `fields["a"] + fields["b"]` |\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.pipeline[0].operation).toEqual({
      type: 'expression', code: 'fields["a"] + fields["b"]'
    })
  })

  it('parses quality checks', () => {
    const md = '# Mapping: Test\n\n## Quality Checks\n- `fullName` is not empty\n- `statusCode` equals "ACTIVE"\n- `amount` greater than 0\n'
    const result = parseMappingDocument(md, 'md')
    expect(result.qualityChecks).toHaveLength(3)
    expect(result.qualityChecks[0]).toMatchObject({ field: 'fullName', operator: 'is_not_empty' })
    expect(result.qualityChecks[1]).toMatchObject({ field: 'statusCode', operator: 'equals', expectedValue: 'ACTIVE' })
    expect(result.qualityChecks[2]).toMatchObject({ field: 'amount', operator: 'greater_than', expectedValue: '0' })
    result.qualityChecks.forEach(c => expect(c.source).toBe('spec'))
  })

  it('returns empty arrays for missing sections', () => {
    const result = parseMappingDocument('# Mapping: Empty\n', 'md')
    expect(result.pipeline).toEqual([])
    expect(result.lookupTables).toEqual([])
    expect(result.qualityChecks).toEqual([])
  })
})

describe('parseMappingDocument — YAML', () => {
  it('parses a minimal YAML mapping', () => {
    const yaml = [
      'name: "My Mapping"',
      'steps:',
      '  - name: "Full Name"',
      '    output: fullName',
      '    op: concat',
      '    fields: [firstName, lastName]',
      '    separator: " "'
    ].join('\n')
    const result = parseMappingDocument(yaml, 'yaml')
    expect(result.name).toBe('My Mapping')
    expect(result.pipeline[0].operation).toEqual({
      type: 'concat', fields: ['firstName', 'lastName'], separator: ' '
    })
  })

  it('resolves YAML lookup table references', () => {
    const yaml = [
      'steps:',
      '  - output: statusCode',
      '    op: lookup',
      '    source: status',
      '    table: StatusMap',
      '    default: UNKNOWN',
      'lookup_tables:',
      '  StatusMap:',
      '    active: ACTIVE',
      '    inactive: INACTIVE'
    ].join('\n')
    const result = parseMappingDocument(yaml, 'yaml')
    expect(result.lookupTables[0].name).toBe('StatusMap')
    const op = result.pipeline[0].operation
    if (op.type === 'lookup') expect(op.tableId).toBe(result.lookupTables[0].id)
  })

  it('parses YAML quality checks', () => {
    const yaml = [
      'checks:',
      '  - field: fullName',
      '    op: is_not_empty',
      '  - field: statusCode',
      '    op: equals',
      '    expected: "ACTIVE"'
    ].join('\n')
    const result = parseMappingDocument(yaml, 'yaml')
    expect(result.qualityChecks).toHaveLength(2)
    expect(result.qualityChecks[0]).toMatchObject({ field: 'fullName', operator: 'is_not_empty', source: 'spec' })
  })
})
```

- [ ] **Step 2: Run tests — verify they fail**

```bash
npm test
```
Expected: all tests FAIL with "Cannot find module '../mappingParser'".

- [ ] **Step 3: Implement `mappingParser.ts`**

```typescript
// src/renderer/utils/mappingParser.ts
import { parse as parseYaml } from 'yaml'
import type {
  TransformationStep, LookupTable, QualityCheck,
  Operation, ParsedMapping, CheckOperator
} from '../types'

// ─── Detail cell parser ────────────────────────────────────────────────────────

function parseDetails(cell: string): Record<string, string> & { _expression?: string } {
  const result: Record<string, string> = {}
  const backtick = cell.match(/`([^`]+)`/)
  if (backtick) { result['_expression'] = backtick[1]; return result }

  const parts: string[] = []
  let cur = '', inQ = false, qc = ''
  for (let i = 0; i < cell.length; i++) {
    const c = cell[i]
    if (!inQ && (c === '"' || c === "'")) { inQ = true; qc = c; cur += c }
    else if (inQ && c === qc) { inQ = false; cur += c }
    else if (!inQ && c === ',' && cell[i + 1] === ' ') { parts.push(cur.trim()); cur = ''; i++ }
    else { cur += c }
  }
  if (cur.trim()) parts.push(cur.trim())

  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    const k = part.slice(0, eq).trim()
    let v = part.slice(eq + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
      v = v.slice(1, -1)
    result[k] = v
  }
  return result
}

// ─── Step builder ──────────────────────────────────────────────────────────────

function buildOperation(
  opType: string,
  d: Record<string, string>,
  tableNameToId: Map<string, string>
): Operation {
  switch (opType.toLowerCase()) {
    case 'copy':
      return { type: 'copy', sourceField: d['source'] ?? '' }

    case 'concat':
      return {
        type: 'concat',
        fields: (d['fields'] ?? '').split(' ').filter(Boolean),
        separator: d['separator'] ?? ' '
      }

    case 'lookup':
      return {
        type: 'lookup',
        sourceField: d['source'] ?? '',
        tableId: tableNameToId.get(d['table'] ?? '') ?? '',
        defaultValue: d['default'] ?? ''
      }

    case 'conditional': {
      const ifParts = (d['if'] ?? '').split(' ')
      const operator = ifParts[0] as Operation extends { operator: infer O } ? O : string
      const compareValue = ifParts.slice(1).join(' ').replace(/^"|"$/g, '')
      return {
        type: 'conditional',
        sourceField: d['source'] ?? '',
        operator: operator as 'equals' | 'not_equals' | 'contains' | 'starts_with' | 'ends_with' | 'greater_than' | 'less_than' | 'is_empty' | 'is_not_empty',
        compareValue,
        thenValue: d['then'] ?? '',
        elseValue: d['else'] ?? ''
      }
    }

    case 'math': {
      const hasField = 'operandField' in d
      return {
        type: 'math',
        field1: d['field1'] ?? '',
        mathOperator: (d['operator'] ?? '+') as '+' | '-' | '*' | '/',
        operand2Type: hasField ? 'field' : 'literal',
        field2: hasField ? (d['operandField'] ?? '') : '',
        literal2: hasField ? 0 : Number(d['operand'] ?? 0)
      }
    }

    case 'string_transform':
      return {
        type: 'string_transform',
        sourceField: d['source'] ?? '',
        transform: (d['transform'] ?? 'upper') as 'upper' | 'lower' | 'trim' | 'reverse' | 'length'
      }

    case 'split':
      return {
        type: 'split',
        sourceField: d['source'] ?? '',
        delimiter: d['delimiter'] ?? ',',
        index: Number(d['index'] ?? 0)
      }

    case 'expression':
      return { type: 'expression', code: d['_expression'] ?? '' }

    default:
      return { type: 'copy', sourceField: '' }
  }
}

// ─── Markdown parser ───────────────────────────────────────────────────────────

function parseMd(text: string): ParsedMapping {
  const lines = text.split('\n')

  // Name from H1
  const h1 = lines.find((l) => l.startsWith('# Mapping:'))
  const name = h1 ? h1.replace('# Mapping:', '').trim() : 'Untitled'

  // Lookup tables — parse first to build name→id map
  const lookupTables: LookupTable[] = []
  const tableNameToId = new Map<string, string>()
  let i = 0
  while (i < lines.length) {
    if (lines[i].startsWith('### ')) {
      const tableName = lines[i].slice(4).trim()
      const id = crypto.randomUUID()
      tableNameToId.set(tableName, id)
      const entries: { key: string; value: string }[] = []
      i += 2 // skip separator row
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i].split('|').map((c) => c.trim()).filter(Boolean)
        if (cells.length >= 2 && cells[0] !== 'Key') {
          entries.push({ key: cells[0], value: cells[1] })
        }
        i++
      }
      lookupTables.push({ id, name: tableName, entries })
      continue
    }
    i++
  }

  // Steps table
  const pipeline: TransformationStep[] = []
  let inSteps = false
  let stepIdx = 0
  for (const line of lines) {
    if (line.startsWith('## Steps')) { inSteps = true; continue }
    if (line.startsWith('## ') && !line.startsWith('## Steps')) { inSteps = false }
    if (!inSteps || !line.startsWith('|')) continue
    const cells = line.split('|').map((c) => c.trim()).filter(Boolean)
    if (cells.length < 4) continue
    if (cells[0] === '#' || /^[-:]+$/.test(cells[0])) continue // header / separator
    const [, outputField, opType, details] = cells
    const d = parseDetails(details ?? '')
    const operation = buildOperation(opType, d, tableNameToId)
    pipeline.push({
      id: crypto.randomUUID(),
      name: `${outputField}`,
      outputField,
      operation,
      enabled: true
    })
    stepIdx++
  }

  // Quality checks
  const qualityChecks: QualityCheck[] = []
  let inChecks = false
  for (const line of lines) {
    if (line.startsWith('## Quality Checks')) { inChecks = true; continue }
    if (line.startsWith('## ') && !line.startsWith('## Quality Checks')) { inChecks = false }
    if (!inChecks || !line.trim().startsWith('-')) continue
    const clean = line.replace(/^[\s*-]+/, '').trim()
    const fieldMatch = clean.match(/^`?([^`\s]+)`?\s+(.+)$/)
    if (!fieldMatch) continue
    const field = fieldMatch[1]
    const rest = fieldMatch[2].trim()

    let operator: CheckOperator = 'equals'
    let expectedValue = ''

    if (rest.startsWith('is not empty')) { operator = 'is_not_empty' }
    else if (rest.startsWith('is empty')) { operator = 'is_empty' }
    else if (rest.startsWith('not equals')) { operator = 'not_equals'; expectedValue = rest.replace('not equals', '').trim().replace(/^"|"$/g, '') }
    else if (rest.startsWith('equals')) { operator = 'equals'; expectedValue = rest.replace('equals', '').trim().replace(/^"|"$/g, '') }
    else if (rest.startsWith('contains')) { operator = 'contains'; expectedValue = rest.replace('contains', '').trim().replace(/^"|"$/g, '') }
    else if (rest.startsWith('starts with')) { operator = 'starts_with'; expectedValue = rest.replace('starts with', '').trim().replace(/^"|"$/g, '') }
    else if (rest.startsWith('ends with')) { operator = 'ends_with'; expectedValue = rest.replace('ends with', '').trim().replace(/^"|"$/g, '') }
    else if (rest.startsWith('greater than')) { operator = 'greater_than'; expectedValue = rest.replace('greater than', '').trim() }
    else if (rest.startsWith('less than')) { operator = 'less_than'; expectedValue = rest.replace('less than', '').trim() }

    qualityChecks.push({
      id: crypto.randomUUID(),
      name: `${field} ${operator.replace(/_/g, ' ')}${expectedValue ? ` ${expectedValue}` : ''}`,
      field,
      operator,
      expectedValue,
      source: 'spec'
    })
  }

  return { name, pipeline, lookupTables, qualityChecks }
}

// ─── YAML parser ───────────────────────────────────────────────────────────────

function parseYamlMapping(text: string): ParsedMapping {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = parseYaml(text) as any ?? {}

  const name: string = doc.name ?? 'Untitled'

  // Lookup tables
  const lookupTables: LookupTable[] = []
  const tableNameToId = new Map<string, string>()
  if (doc.lookup_tables && typeof doc.lookup_tables === 'object') {
    for (const [tableName, entries] of Object.entries(doc.lookup_tables)) {
      const id = crypto.randomUUID()
      tableNameToId.set(tableName, id)
      lookupTables.push({
        id,
        name: tableName,
        entries: Object.entries(entries as Record<string, string>).map(([key, value]) => ({
          key,
          value: String(value)
        }))
      })
    }
  }

  // Steps
  const pipeline: TransformationStep[] = []
  for (const s of doc.steps ?? []) {
    const opType: string = s.op ?? ''
    const d: Record<string, string> = {
      source: s.source ?? '',
      fields: Array.isArray(s.fields) ? s.fields.join(' ') : (s.fields ?? ''),
      separator: s.separator ?? ' ',
      table: s.table ?? '',
      default: s.default ?? '',
      if: s.if_operator ? `${s.if_operator} ${s.if_value ?? ''}`.trim() : '',
      then: s.then ?? '',
      else: s.else ?? '',
      field1: s.field1 ?? '',
      operator: s.operator ?? '+',
      ...(s.operand !== undefined ? { operand: String(s.operand) } : {}),
      ...(s.operandField !== undefined ? { operandField: s.operandField } : {}),
      transform: s.transform ?? 'upper',
      delimiter: s.delimiter ?? ',',
      index: s.index !== undefined ? String(s.index) : '0',
      _expression: s.code ?? ''
    }
    const operation = buildOperation(opType, d, tableNameToId)
    pipeline.push({
      id: crypto.randomUUID(),
      name: s.name ?? s.output ?? '',
      outputField: s.output ?? '',
      operation,
      enabled: true
    })
  }

  // Checks
  const qualityChecks: QualityCheck[] = (doc.checks ?? []).map((c: {
    field: string; op: string; expected?: string | number
  }) => ({
    id: crypto.randomUUID(),
    name: `${c.field} ${c.op.replace(/_/g, ' ')}`,
    field: c.field,
    operator: c.op as CheckOperator,
    expectedValue: c.expected !== undefined ? String(c.expected) : '',
    source: 'spec' as const
  }))

  return { name, pipeline, lookupTables, qualityChecks }
}

// ─── Public API ────────────────────────────────────────────────────────────────

export function parseMappingDocument(text: string, format: 'md' | 'yaml'): ParsedMapping {
  return format === 'yaml' ? parseYamlMapping(text) : parseMd(text)
}

export function detectFormat(filename: string): 'md' | 'yaml' {
  return filename.endsWith('.yaml') || filename.endsWith('.yml') ? 'yaml' : 'md'
}
```

- [ ] **Step 4: Run tests — verify they pass**

```bash
npm test
```
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/utils/mappingParser.ts src/renderer/utils/__tests__/mappingParser.test.ts
git commit -m "feat: add mapping parser for Markdown and YAML rule documents"
```

---

## Task 4: Main process IPC + preload for spec import

**Files:**
- Modify: `src/main/index.ts`
- Modify: `src/preload/index.ts`

- [ ] **Step 1: Add `import-spec` IPC handler to `src/main/index.ts`**

Add this block inside the `app.whenReady().then(...)` callback, after the existing `ipcMain.handle('load-project', ...)` block:

```typescript
ipcMain.handle('import-spec', async () => {
  const { filePaths, canceled } = await dialog.showOpenDialog({
    title: 'Import Mapping Spec',
    filters: [
      { name: 'Mapping files', extensions: ['md', 'yaml', 'yml', 'json'] },
      { name: 'All Files', extensions: ['*'] }
    ],
    properties: ['openFile']
  })
  if (canceled || filePaths.length === 0) return { success: false }
  const data = readFileSync(filePaths[0], 'utf-8')
  const ext = filePaths[0].endsWith('.yaml') || filePaths[0].endsWith('.yml') ? 'yaml' : 'md'
  return { success: true, data, ext }
})
```

- [ ] **Step 2: Update `src/preload/index.ts`**

```typescript
import { contextBridge, ipcRenderer } from 'electron'

export interface ElectronAPI {
  saveProject: (data: string) => Promise<{ success: boolean; filePath?: string }>
  loadProject: () => Promise<{ success: boolean; data?: string }>
  importSpec: () => Promise<{ success: boolean; data?: string; ext?: string }>
}

contextBridge.exposeInMainWorld('electronAPI', {
  saveProject: (data: string) => ipcRenderer.invoke('save-project', data),
  loadProject: () => ipcRenderer.invoke('load-project'),
  importSpec: () => ipcRenderer.invoke('import-spec')
} satisfies ElectronAPI)
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/main/index.ts src/preload/index.ts
git commit -m "feat: add import-spec IPC handler for mapping file dialogs"
```

---

## Task 5: LookupTableModal

**Files:**
- Create: `src/renderer/components/modals/LookupTableModal.tsx`

This replaces the inline table editor from the old `LookupStore.tsx`. It is triggered from the sidebar.

- [ ] **Step 1: Create the modal**

```tsx
// src/renderer/components/modals/LookupTableModal.tsx
import React, { useState } from 'react'
import type { LookupTable, LookupEntry } from '../../types'

interface Props {
  table?: LookupTable
  onSave: (table: LookupTable) => void
  onClose: () => void
}

export default function LookupTableModal({ table, onSave, onClose }: Props): React.ReactElement {
  const [name, setName] = useState(table?.name ?? '')
  const [entries, setEntries] = useState<LookupEntry[]>(
    table?.entries.length ? table.entries : [{ key: '', value: '' }]
  )
  const [bulkText, setBulkText] = useState('')
  const [mode, setMode] = useState<'rows' | 'bulk'>('rows')

  const updateEntry = (i: number, field: 'key' | 'value', val: string): void => {
    const next = [...entries]; next[i] = { ...next[i], [field]: val }; setEntries(next)
  }

  const parseBulk = (): void => {
    const parsed: LookupEntry[] = []
    for (const line of bulkText.split('\n')) {
      const t = line.trim(); if (!t) continue
      const sep = t.indexOf('\t') !== -1 ? t.indexOf('\t') : t.indexOf(',')
      if (sep === -1) continue
      parsed.push({ key: t.slice(0, sep).trim(), value: t.slice(sep + 1).trim() })
    }
    if (parsed.length) { setEntries(parsed); setMode('rows') }
  }

  const handleSave = (): void => {
    if (!name.trim()) { alert('Table name is required'); return }
    onSave({ id: table?.id ?? crypto.randomUUID(), name: name.trim(), entries: entries.filter(e => e.key.trim()) })
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl w-[480px] max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 shrink-0">
          <h2 className="font-semibold text-slate-800 text-sm">{table ? 'Edit Lookup Table' : 'Add Lookup Table'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-3">
            <label className="text-xs text-slate-500 font-medium block mb-1">Table name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. StatusMap"
              className="w-full border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400" />
          </div>

          <div className="flex border border-slate-300 rounded overflow-hidden text-xs mb-3 w-fit">
            <button onClick={() => setMode('rows')} className={`px-3 py-1 ${mode === 'rows' ? 'bg-slate-700 text-white' : 'hover:bg-slate-50'}`}>Rows</button>
            <button onClick={() => setMode('bulk')} className={`px-3 py-1 ${mode === 'bulk' ? 'bg-slate-700 text-white' : 'hover:bg-slate-50'}`}>Bulk paste</button>
          </div>

          {mode === 'bulk' ? (
            <div>
              <p className="text-xs text-slate-400 mb-1">CSV or tab-separated (key, value per line)</p>
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={6}
                className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-blue-400 resize-none"
                placeholder={'active,ACTIVE\ninactive,INACTIVE'} />
              <button onClick={parseBulk} className="mt-2 text-xs px-3 py-1 rounded bg-slate-700 text-white hover:bg-slate-600">Parse &amp; switch to rows</button>
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-2 gap-x-2 mb-1 text-xs text-slate-500 font-medium"><span>Key</span><span>Value</span></div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {entries.map((e, i) => (
                  <div key={i} className="grid grid-cols-2 gap-x-2 items-center">
                    <input value={e.key} onChange={ev => updateEntry(i, 'key', ev.target.value)} placeholder="key"
                      className="border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400" />
                    <div className="flex gap-1 items-center">
                      <input value={e.value} onChange={ev => updateEntry(i, 'value', ev.target.value)} placeholder="value"
                        className="border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400 flex-1" />
                      <button onClick={() => setEntries(prev => prev.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-400 text-sm">×</button>
                    </div>
                  </div>
                ))}
              </div>
              <button onClick={() => setEntries(prev => [...prev, { key: '', value: '' }])} className="mt-2 text-xs text-blue-600 hover:text-blue-800">+ Add row</button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 shrink-0">
          <button onClick={onClose} className="text-sm px-4 py-1.5 rounded border border-slate-300 hover:bg-slate-50">Cancel</button>
          <button onClick={handleSave} className="text-sm px-4 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700">{table ? 'Update' : 'Add Table'}</button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/components/modals/LookupTableModal.tsx
git commit -m "feat: add LookupTableModal component"
```

---

## Task 6: AddCheckModal

**Files:**
- Create: `src/renderer/components/modals/AddCheckModal.tsx`

- [ ] **Step 1: Create the modal**

```tsx
// src/renderer/components/modals/AddCheckModal.tsx
import React, { useState } from 'react'
import type { QualityCheck, CheckOperator } from '../../types'

const OPERATORS: { value: CheckOperator; label: string; hasValue: boolean }[] = [
  { value: 'equals', label: 'equals', hasValue: true },
  { value: 'not_equals', label: 'not equals', hasValue: true },
  { value: 'contains', label: 'contains', hasValue: true },
  { value: 'starts_with', label: 'starts with', hasValue: true },
  { value: 'ends_with', label: 'ends with', hasValue: true },
  { value: 'greater_than', label: 'greater than', hasValue: true },
  { value: 'less_than', label: 'less than', hasValue: true },
  { value: 'is_empty', label: 'is empty', hasValue: false },
  { value: 'is_not_empty', label: 'is not empty', hasValue: false }
]

interface Props {
  availableFields: string[]
  onSave: (check: QualityCheck) => void
  onClose: () => void
}

export default function AddCheckModal({ availableFields, onSave, onClose }: Props): React.ReactElement {
  const [field, setField] = useState(availableFields[0] ?? '')
  const [operator, setOperator] = useState<CheckOperator>('equals')
  const [expected, setExpected] = useState('')
  const opDef = OPERATORS.find(o => o.value === operator)

  const handleSave = (): void => {
    if (!field) { alert('Select a field'); return }
    onSave({
      id: crypto.randomUUID(),
      name: `${field} ${operator.replace(/_/g, ' ')}${opDef?.hasValue ? ` ${expected}` : ''}`,
      field, operator, expectedValue: expected, source: 'manual'
    })
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl w-[440px] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <h2 className="font-semibold text-slate-800 text-sm">Add Quality Check</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">&times;</button>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3">
          <div>
            <label className="text-xs text-slate-500 font-medium block mb-1">Field</label>
            {availableFields.length > 0
              ? <select value={field} onChange={e => setField(e.target.value)} className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white w-full">
                  {availableFields.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              : <input value={field} onChange={e => setField(e.target.value)} placeholder="fieldName"
                  className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 w-full" />
            }
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium block mb-1">Condition</label>
            <select value={operator} onChange={e => setOperator(e.target.value as CheckOperator)}
              className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white w-full">
              {OPERATORS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {opDef?.hasValue && (
            <div>
              <label className="text-xs text-slate-500 font-medium block mb-1">Expected value</label>
              <input value={expected} onChange={e => setExpected(e.target.value)} placeholder="expected"
                className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 w-full" />
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200">
          <button onClick={onClose} className="text-sm px-4 py-1.5 rounded border border-slate-300 hover:bg-slate-50">Cancel</button>
          <button onClick={handleSave} className="text-sm px-4 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700">Add Check</button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/components/modals/AddCheckModal.tsx
git commit -m "feat: add AddCheckModal component"
```

---

## Task 7: PipelineSidebar

**Files:**
- Create: `src/renderer/components/sidebar/PipelineSidebar.tsx`

- [ ] **Step 1: Create the sidebar**

```tsx
// src/renderer/components/sidebar/PipelineSidebar.tsx
import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../../utils/transformationEngine'
import LookupTableModal from '../modals/LookupTableModal'
import type { LookupTable } from '../../types'

interface Props {
  onAddStep: () => void
}

export default function PipelineSidebar({ onAddStep }: Props): React.ReactElement {
  const {
    pipeline, currentViewIndex, sourceDocument, lookupTables, qualityChecks,
    currentMode, setCurrentViewIndex,
    addLookupTable, updateLookupTable, removeLookupTable
  } = useAppStore()

  const [tableModal, setTableModal] = useState<{ table?: LookupTable } | null>(null)

  const finalDoc = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables).at(-1) ?? sourceDocument,
    [pipeline, sourceDocument, lookupTables]
  )
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )

  // Per-step pass/fail: does the check for this step's output field pass?
  const stepStatus = React.useMemo((): ('pass' | 'fail' | 'none')[] => {
    return pipeline.map(step => {
      const checksForField = qualityChecks.filter(c => c.field === step.outputField)
      if (checksForField.length === 0) return 'none'
      const allPass = checksForField.every(c => checkResults.get(c.id)?.status === 'pass')
      return allPass ? 'pass' : 'fail'
    })
  }, [pipeline, qualityChecks, checkResults])

  const total = pipeline.length // Source=0, steps=1..N, Final=N+1

  const itemClass = (idx: number, status?: 'pass' | 'fail' | 'none'): string => {
    const isActive = currentViewIndex === idx
    if (currentMode === 'verify' && status === 'fail') {
      return isActive
        ? 'bg-red-100 border border-red-400 text-red-800 font-semibold'
        : 'bg-red-50 border border-red-200 text-red-700 hover:bg-red-100'
    }
    if (currentMode === 'verify' && status === 'pass') {
      return isActive
        ? 'bg-green-100 border border-green-400 text-green-800 font-semibold'
        : 'bg-green-50 border border-green-200 text-green-700 hover:bg-green-100'
    }
    if (isActive) {
      return currentMode === 'verify'
        ? 'bg-violet-100 border border-violet-400 text-violet-800 font-semibold'
        : 'bg-blue-100 border border-blue-400 text-blue-800 font-semibold'
    }
    return 'text-slate-600 border border-transparent hover:bg-slate-100'
  }

  return (
    <>
      <div className="w-[140px] flex flex-col bg-white border-r border-slate-200 shrink-0 h-full">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pipeline</span>
          <button onClick={onAddStep} className="text-blue-600 hover:text-blue-800 text-base leading-none font-bold" title="Add step">+</button>
        </div>

        {/* Step list */}
        <div className="flex-1 overflow-y-auto py-1 px-2 space-y-0.5">
          {/* Source */}
          <button
            onClick={() => setCurrentViewIndex(0)}
            className={`w-full text-left px-2 py-1.5 rounded text-xs truncate ${itemClass(0)}`}
          >
            ⬚ Source
          </button>

          {/* Steps */}
          {pipeline.map((step, i) => {
            const status = currentMode === 'verify' ? stepStatus[i] : 'none'
            const icon = currentMode === 'verify'
              ? (status === 'pass' ? '✓ ' : status === 'fail' ? '✗ ' : '○ ')
              : '○ '
            return (
              <button
                key={step.id}
                onClick={() => setCurrentViewIndex(i + 1)}
                className={`w-full text-left px-2 py-1.5 rounded text-xs truncate ${itemClass(i + 1, status)}`}
                title={step.name}
              >
                {icon}{i + 1}·{step.name}
              </button>
            )
          })}

          {/* Final */}
          {pipeline.length > 0 && (
            <button
              onClick={() => setCurrentViewIndex(total)}
              className={`w-full text-left px-2 py-1.5 rounded text-xs truncate ${itemClass(total)}`}
            >
              ◼ Final
            </button>
          )}
        </div>

        {/* Lookup tables */}
        <div className="border-t border-slate-200 px-3 py-2 shrink-0">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Lookup Tables</div>
          <div className="space-y-0.5">
            {lookupTables.map(t => (
              <button
                key={t.id}
                onClick={() => setTableModal({ table: t })}
                className="w-full text-left text-xs text-slate-600 hover:text-blue-600 truncate px-1 py-0.5"
                title={t.name}
              >
                ⊞ {t.name}
              </button>
            ))}
          </div>
          <button onClick={() => setTableModal({})} className="text-xs text-blue-600 hover:text-blue-800 mt-1 block">+ Add table</button>
        </div>

        {/* Prev / Next */}
        <div className="border-t border-slate-200 flex items-center justify-between px-2 py-2 bg-slate-50 shrink-0">
          <button
            onClick={() => setCurrentViewIndex(Math.max(0, currentViewIndex - 1))}
            disabled={currentViewIndex === 0}
            className="text-xs px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-30"
          >◀</button>
          <span className="text-xs text-slate-500">{currentViewIndex}/{total}</span>
          <button
            onClick={() => setCurrentViewIndex(Math.min(total, currentViewIndex + 1))}
            disabled={currentViewIndex === total}
            className="text-xs px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-30"
          >▶</button>
        </div>
      </div>

      {tableModal !== null && (
        <LookupTableModal
          table={tableModal.table}
          onSave={t => {
            tableModal.table ? updateLookupTable(tableModal.table.id, t) : addLookupTable(t)
            setTableModal(null)
          }}
          onClose={() => setTableModal(null)}
        />
      )}
    </>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/components/sidebar/PipelineSidebar.tsx
git commit -m "feat: add PipelineSidebar with verify-mode step tinting and lookup table integration"
```

---

## Task 8: Before, After, and Source panels

**Files:**
- Create: `src/renderer/components/panels/BeforePanel.tsx`
- Create: `src/renderer/components/panels/AfterPanel.tsx`
- Create: `src/renderer/components/panels/SourcePasteView.tsx`

- [ ] **Step 1: Create `BeforePanel.tsx`**

```tsx
// src/renderer/components/panels/BeforePanel.tsx
import React from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, getOperationInputFields } from '../../utils/transformationEngine'
import { formatFieldValue } from '../../utils/documentParser'

export default function BeforePanel(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, currentViewIndex } = useAppStore()

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const beforeDoc = snapshots[Math.max(0, currentViewIndex - 1)] ?? sourceDocument
  const currentStep = currentViewIndex > 0 ? pipeline[currentViewIndex - 1] : undefined
  const inputFields = currentStep ? new Set(getOperationInputFields(currentStep.operation)) : new Set<string>()
  const allKeys = Object.keys(beforeDoc)

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Before</span>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {allKeys.length === 0
          ? <div className="text-xs text-slate-400 text-center mt-6">No source document</div>
          : <div className="space-y-0.5">
              {allKeys.map(key => {
                const isInput = inputFields.has(key)
                return (
                  <div key={key} className={`flex items-start gap-1.5 px-2 py-1 rounded text-xs ${
                    isInput ? 'bg-yellow-50 border border-yellow-200' : ''
                  }`}>
                    <span className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${isInput ? 'bg-yellow-400' : 'bg-slate-200'}`} />
                    <div className="min-w-0 flex-1">
                      <span className={`font-medium ${isInput ? 'text-yellow-800' : 'text-slate-300'}`}>{key}</span>
                      <span className="text-slate-200 mx-1">:</span>
                      <span className={`font-mono ${isInput ? 'text-yellow-700' : 'text-slate-300'}`}>
                        {formatFieldValue(beforeDoc[key])}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
        }
      </div>
      <div className="px-3 py-1.5 border-t border-slate-100 text-xs text-slate-400 shrink-0">
        {allKeys.length} fields · {inputFields.size} used by step
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create `AfterPanel.tsx`**

```tsx
// src/renderer/components/panels/AfterPanel.tsx
import React from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../../utils/transformationEngine'
import { parseDocument, formatFieldValue } from '../../utils/documentParser'

export default function AfterPanel(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, currentViewIndex, currentMode, goldenText, qualityChecks } = useAppStore()

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const afterDoc = snapshots[currentViewIndex] ?? sourceDocument
  const currentStepField = currentViewIndex > 0 ? pipeline[currentViewIndex - 1]?.outputField : null

  const goldenDoc = React.useMemo(() => parseDocument(goldenText), [goldenText])
  const finalDoc = snapshots.at(-1) ?? sourceDocument
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )

  const goldenFields = Object.keys(goldenDoc)

  if (currentMode === 'verify') {
    // Actual | Golden split view — show all fields from final doc
    const finalKeys = Object.keys(finalDoc)
    return (
      <div className="flex flex-col h-full bg-white">
        <div className="flex border-b border-slate-200 shrink-0">
          <div className="flex-1 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 text-center uppercase tracking-wide">Actual</div>
          <div className="w-px bg-slate-200" />
          <div className="flex-1 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 text-center uppercase tracking-wide">Golden</div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {finalKeys.length === 0
            ? <div className="text-xs text-slate-400 text-center mt-6">No output fields yet</div>
            : finalKeys.map(key => {
                const actualValue = afterDoc[key]
                const goldenValue = goldenDoc[key]
                const hasGolden = key in goldenDoc
                const notYetProduced = !(key in afterDoc)
                const check = qualityChecks.find(c => c.field === key)
                const result = check ? checkResults.get(check.id) : undefined
                const status = !hasGolden ? 'none' : notYetProduced ? 'pending' : result?.status ?? 'none'

                return (
                  <div key={key} className={`flex items-center gap-1 px-1 py-0.5 rounded mb-0.5 text-xs ${
                    status === 'fail' ? 'bg-red-50' : ''
                  }`}>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs text-slate-400 block truncate">{key}</span>
                      <span className={`font-mono text-xs ${
                        notYetProduced ? 'text-slate-300 italic' :
                        status === 'fail' ? 'text-red-600 font-semibold' : 'text-green-700 font-semibold'
                      }`}>
                        {notYetProduced ? `(step ${pipeline.findIndex(s => s.outputField === key) + 1})` : formatFieldValue(actualValue)}
                      </span>
                    </div>
                    <span className={`text-sm font-bold shrink-0 w-4 text-center ${
                      !hasGolden ? 'text-slate-200' :
                      notYetProduced ? 'text-slate-300' :
                      status === 'pass' ? 'text-green-600' :
                      status === 'fail' ? 'text-red-600' : 'text-slate-300'
                    }`}>
                      {!hasGolden ? '–' : notYetProduced ? '–' : status === 'pass' ? '✓' : status === 'fail' ? '✗' : '–'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs text-slate-300 block truncate">{key}</span>
                      <span className={`font-mono text-xs ${hasGolden ? 'text-violet-600' : 'text-slate-300'}`}>
                        {hasGolden ? formatFieldValue(goldenValue) : '–'}
                      </span>
                    </div>
                  </div>
                )
              })
          }
        </div>
        <div className="px-3 py-1.5 border-t border-slate-100 text-xs text-slate-400 shrink-0 flex gap-3">
          <span className="text-green-600">{finalKeys.filter(k => { const c = qualityChecks.find(q => q.field === k); return c && checkResults.get(c.id)?.status === 'pass' }).length} ✓</span>
          <span className="text-red-600">{finalKeys.filter(k => { const c = qualityChecks.find(q => q.field === k); return c && checkResults.get(c.id)?.status === 'fail' }).length} ✗</span>
        </div>
      </div>
    )
  }

  // Build mode
  const allKeys = Object.keys(afterDoc)
  return (
    <div className="flex flex-col h-full bg-white">
      <div className="px-3 py-2 bg-green-50 border-b border-green-100 shrink-0">
        <span className="text-xs font-semibold text-green-700 uppercase tracking-wide">After</span>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {allKeys.length === 0
          ? <div className="text-xs text-slate-400 text-center mt-6">No output yet</div>
          : <div className="space-y-0.5">
              {allKeys.map(key => {
                const isNew = key === currentStepField
                return (
                  <div key={key} className={`flex items-start gap-1.5 px-2 py-1 rounded text-xs ${
                    isNew ? 'bg-green-50 border border-green-300' : ''
                  }`}>
                    <span className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${isNew ? 'bg-green-500' : 'bg-slate-200'}`} />
                    <div className="min-w-0 flex-1">
                      <span className={`font-medium ${isNew ? 'text-green-800 font-bold' : 'text-slate-300'}`}>{key}</span>
                      <span className="text-slate-200 mx-1">:</span>
                      <span className={`font-mono ${isNew ? 'text-green-700' : 'text-slate-300'}`}>
                        {formatFieldValue(afterDoc[key])}
                      </span>
                    </div>
                    {isNew && <span className="text-green-500 text-xs shrink-0">✦</span>}
                  </div>
                )
              })}
            </div>
        }
      </div>
      <div className="px-3 py-1.5 border-t border-slate-100 text-xs text-slate-400 shrink-0">
        {allKeys.length} fields · {currentStepField ? '1 new/changed' : 'no change'}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Create `SourcePasteView.tsx`**

```tsx
// src/renderer/components/panels/SourcePasteView.tsx
import React, { useState, useEffect } from 'react'
import { useAppStore } from '../../store/appStore'

interface Props {
  onDone: () => void
}

export default function SourcePasteView({ onDone }: Props): React.ReactElement {
  const { sourceText, setSourceText } = useAppStore()
  const [text, setText] = useState(sourceText)
  const [error, setError] = useState('')

  const handle = (): void => {
    if (!text.trim()) { setError('Paste a document first'); return }
    setSourceText(text)
    setError('')
    onDone()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="flex-1 flex flex-col bg-white items-center justify-center p-8">
      <div className="w-full max-w-2xl">
        <div className="text-sm font-semibold text-slate-700 mb-1">Paste source document</div>
        <div className="text-xs text-slate-400 mb-3">Supports JSON, <code>key=value</code>, or <code>key: value</code> per line. Nested JSON is dot-flattened.</div>
        <textarea
          autoFocus
          value={text}
          onChange={e => { setText(e.target.value); setError('') }}
          rows={12}
          className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-mono focus:outline-none focus:border-blue-400 resize-none"
          placeholder={'JSON:\n{"firstName": "Alice", "lastName": "Smith"}\n\nFlat:\nfirstName=Alice\nlastName=Smith'}
        />
        {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
        <div className="flex gap-3 mt-3 items-center">
          <button onClick={handle} className="px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700">
            Parse &amp; load
          </button>
          {sourceText && (
            <button onClick={onDone} className="px-4 py-1.5 text-sm rounded border border-slate-300 hover:bg-slate-50">
              Cancel
            </button>
          )}
          <span className="text-xs text-slate-400">or Ctrl+Enter</span>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/components/panels/BeforePanel.tsx src/renderer/components/panels/AfterPanel.tsx src/renderer/components/panels/SourcePasteView.tsx
git commit -m "feat: add BeforePanel, AfterPanel (build+verify), and SourcePasteView"
```

---

## Task 9: StepPanel and FinalStepView

**Files:**
- Create: `src/renderer/components/panels/StepPanel.tsx`
- Create: `src/renderer/components/panels/FinalStepView.tsx`

- [ ] **Step 1: Create `StepPanel.tsx`**

```tsx
// src/renderer/components/panels/StepPanel.tsx
import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { evaluateOperation } from '../../utils/transformationEngine'
import { parseDocument, formatFieldValue } from '../../utils/documentParser'
import RuleBuilderModal from '../RuleBuilderModal'
import type { TransformationStep } from '../../types'

const OP_ICONS: Record<string, string> = {
  copy: '→', concat: '⊕', lookup: '⌕', conditional: '?',
  math: '±', string_transform: 'Aa', split: '÷', expression: '{}'
}
const OP_COLORS: Record<string, string> = {
  copy: 'bg-slate-100 text-slate-600', concat: 'bg-purple-100 text-purple-700',
  lookup: 'bg-blue-100 text-blue-700', conditional: 'bg-amber-100 text-amber-700',
  math: 'bg-green-100 text-green-700', string_transform: 'bg-pink-100 text-pink-700',
  split: 'bg-orange-100 text-orange-700', expression: 'bg-indigo-100 text-indigo-700'
}

function opSummary(step: TransformationStep): string {
  const op = step.operation
  switch (op.type) {
    case 'copy': return `copy from ${op.sourceField}`
    case 'concat': return `join [${op.fields.join(', ')}] sep="${op.separator}"`
    case 'lookup': return `lookup ${op.sourceField} in table`
    case 'conditional': return `if ${op.sourceField} ${op.operator.replace(/_/g, ' ')} …`
    case 'math': return `${op.field1} ${op.mathOperator} ${op.operand2Type === 'field' ? op.field2 : op.literal2}`
    case 'string_transform': return `${op.transform}(${op.sourceField})`
    case 'split': return `split ${op.sourceField} by "${op.delimiter}"[${op.index}]`
    case 'expression': return op.code.length > 40 ? op.code.slice(0, 40) + '…' : op.code
  }
}

export default function StepPanel(): React.ReactElement {
  const {
    pipeline, currentViewIndex, sourceDocument, lookupTables, currentMode,
    updateStep, removeStep, toggleStepEnabled
  } = useAppStore()

  const [editOpen, setEditOpen] = useState(false)

  const step = currentViewIndex > 0 && currentViewIndex <= pipeline.length
    ? pipeline[currentViewIndex - 1]
    : null

  const snapshots = React.useMemo(() => {
    const { executeAllSteps } = require('../../utils/transformationEngine')
    return executeAllSteps(pipeline, sourceDocument, lookupTables)
  }, [pipeline, sourceDocument, lookupTables])

  const docBeforeStep = snapshots[Math.max(0, currentViewIndex - 1)] ?? sourceDocument
  const availableFields = Object.keys(docBeforeStep)

  const preview = React.useMemo(() => {
    if (!step) return null
    try {
      const val = evaluateOperation(step.operation, docBeforeStep, lookupTables)
      return { ok: true, value: formatFieldValue(val) }
    } catch (e) {
      return { ok: false, value: (e as Error).message }
    }
  }, [step, docBeforeStep, lookupTables])

  if (!step) {
    return (
      <div className="flex flex-col h-full bg-white items-center justify-center text-center px-6">
        <div className="text-4xl text-slate-200 mb-3">⇄</div>
        <p className="text-sm text-slate-400">No step selected</p>
        <p className="text-xs text-slate-300 mt-1">Click a step in the sidebar</p>
      </div>
    )
  }

  const isVerify = currentMode === 'verify'
  const borderColor = isVerify ? 'border-violet-300 bg-violet-50' : 'border-blue-300 bg-blue-50'
  const headerColor = isVerify ? 'bg-violet-100 border-violet-200 text-violet-800' : 'bg-blue-100 border-blue-200 text-blue-800'
  const stepNum = currentViewIndex

  return (
    <>
      <div className={`flex flex-col h-full border-x ${borderColor}`}>
        {/* Header */}
        <div className={`px-3 py-2 border-b ${headerColor} shrink-0 flex items-center gap-2`}>
          <span className={`text-xs font-bold w-5 h-5 rounded flex items-center justify-center ${isVerify ? 'bg-violet-600 text-white' : 'bg-blue-600 text-white'}`}>{stepNum}</span>
          <span className={`text-xs px-1.5 py-0.5 rounded font-mono ${OP_COLORS[step.operation.type] ?? 'bg-slate-100 text-slate-600'}`}>
            {OP_ICONS[step.operation.type]} {step.operation.type}
          </span>
          <span className="text-sm font-semibold flex-1 truncate">{step.name}</span>
          {isVerify && <span className="text-xs bg-violet-200 text-violet-700 rounded px-1.5 py-0.5 border border-violet-300">read-only</span>}
          {!step.enabled && <span className="text-xs text-slate-400 italic">disabled</span>}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          <div className="text-xs text-slate-500 font-mono mb-3">
            <span className="text-slate-400 mr-1">→</span>
            <span className="font-semibold text-slate-700">{step.outputField}</span>
            <span className="text-slate-400 mx-1">=</span>
            <span>{opSummary(step)}</span>
          </div>

          {preview && (
            <div className={`rounded-lg p-3 border text-xs font-mono mb-3 ${preview.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
              <span className="font-sans font-semibold text-slate-500 block mb-1 text-xs">Preview</span>
              {step.outputField} = {preview.value}
            </div>
          )}
        </div>

        {/* Actions (Build only) */}
        {!isVerify && (
          <div className="border-t border-blue-200 px-3 py-2 flex gap-1.5 shrink-0 bg-blue-50/50">
            <button onClick={() => setEditOpen(true)} className="text-xs px-2.5 py-1 rounded border border-blue-300 hover:bg-blue-100 text-blue-700">Edit</button>
            <button onClick={() => toggleStepEnabled(step.id)} className="text-xs px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600">
              {step.enabled ? 'Disable' : 'Enable'}
            </button>
            <button
              onClick={() => { if (confirm(`Delete step "${step.name}"?`)) removeStep(step.id) }}
              className="text-xs px-2.5 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50 ml-auto"
            >Delete</button>
          </div>
        )}
      </div>

      {editOpen && (
        <RuleBuilderModal
          step={step}
          availableFields={availableFields}
          lookupTables={lookupTables}
          currentDoc={docBeforeStep}
          onSave={(updated) => { updateStep(step.id, updated); setEditOpen(false) }}
          onClose={() => setEditOpen(false)}
        />
      )}
    </>
  )
}
```

- [ ] **Step 2: Create `FinalStepView.tsx`**

```tsx
// src/renderer/components/panels/FinalStepView.tsx
import React from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../../utils/transformationEngine'
import { parseDocument, formatFieldValue } from '../../utils/documentParser'

export default function FinalStepView(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, qualityChecks, goldenText, currentMode } = useAppStore()

  const finalDoc = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables).at(-1) ?? sourceDocument,
    [pipeline, sourceDocument, lookupTables]
  )
  const goldenDoc = React.useMemo(() => parseDocument(goldenText), [goldenText])
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )
  const allKeys = Object.keys(finalDoc)
  const passCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'pass').length
  const failCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'fail').length

  if (currentMode === 'build') {
    return (
      <div className="flex flex-col h-full">
        {/* Before: all fields in final state (no fading) */}
        <div className="w-full flex flex-col h-full bg-white">
          <div className="px-3 py-2 bg-slate-800 shrink-0">
            <span className="text-xs font-semibold text-white uppercase tracking-wide">Final Output</span>
            <div className="text-xs text-slate-400 mt-0.5">{pipeline.length} steps applied · {allKeys.length} fields</div>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2">
            {allKeys.length === 0
              ? <div className="text-xs text-slate-400 text-center mt-6">No output yet</div>
              : <div className="space-y-0.5">
                  {allKeys.map(key => (
                    <div key={key} className="flex items-start gap-1.5 px-2 py-1 text-xs">
                      <span className="mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 bg-slate-400" />
                      <span className="font-medium text-slate-700">{key}</span>
                      <span className="text-slate-300 mx-1">:</span>
                      <span className="font-mono text-slate-600">{formatFieldValue(finalDoc[key])}</span>
                    </div>
                  ))}
                </div>
            }
          </div>
        </div>
      </div>
    )
  }

  // Verify mode: full Actual|Golden comparison across all fields
  return (
    <div className="flex flex-col h-full bg-white">
      <div className="px-3 py-2 bg-violet-800 shrink-0 flex items-center gap-3">
        <span className="text-xs font-semibold text-white uppercase tracking-wide">Final Verification</span>
        <span className="text-xs text-green-300 font-bold">{passCount} ✓</span>
        <span className="text-xs text-red-300 font-bold">{failCount} ✗</span>
      </div>
      <div className="flex border-b border-slate-200 shrink-0">
        <div className="flex-1 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 text-center">Actual</div>
        <div className="w-px bg-slate-200" />
        <div className="flex-1 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 text-center">Golden</div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {allKeys.map(key => {
          const actual = finalDoc[key]
          const golden = goldenDoc[key]
          const hasGolden = key in goldenDoc
          const check = qualityChecks.find(c => c.field === key)
          const result = check ? checkResults.get(check.id) : undefined
          const status = hasGolden ? (result?.status ?? 'none') : 'none'
          return (
            <div key={key} className={`flex items-center gap-1 px-1 py-0.5 rounded mb-0.5 text-xs ${status === 'fail' ? 'bg-red-50' : ''}`}>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-slate-400 block truncate">{key}</span>
                <span className={`font-mono text-xs ${status === 'fail' ? 'text-red-600 font-bold' : 'text-slate-700'}`}>{formatFieldValue(actual)}</span>
              </div>
              <span className={`text-sm font-bold w-4 text-center shrink-0 ${
                !hasGolden ? 'text-slate-200' : status === 'pass' ? 'text-green-600' : status === 'fail' ? 'text-red-600' : 'text-slate-300'
              }`}>{!hasGolden ? '–' : status === 'pass' ? '✓' : status === 'fail' ? '✗' : '–'}</span>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-slate-300 block truncate">{key}</span>
                <span className={`font-mono text-xs ${hasGolden ? 'text-violet-600' : 'text-slate-300'}`}>{hasGolden ? formatFieldValue(golden) : '–'}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Fix the dynamic require in StepPanel.tsx**

Replace the `require(...)` in `StepPanel.tsx` with a proper import. At the top of the file, add:

```typescript
import { executeAllSteps } from '../../utils/transformationEngine'
```

And replace the `useMemo` block that uses `require`:

```typescript
const snapshots = React.useMemo(
  () => executeAllSteps(pipeline, sourceDocument, lookupTables),
  [pipeline, sourceDocument, lookupTables]
)
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/components/panels/StepPanel.tsx src/renderer/components/panels/FinalStepView.tsx
git commit -m "feat: add StepPanel and FinalStepView components"
```

---

## Task 10: Overlays (ImportSpec + GoldenDoc) and Summary strip

**Files:**
- Create: `src/renderer/components/overlays/ImportSpecOverlay.tsx`
- Create: `src/renderer/components/overlays/GoldenDocOverlay.tsx`

- [ ] **Step 1: Create `ImportSpecOverlay.tsx`**

```tsx
// src/renderer/components/overlays/ImportSpecOverlay.tsx
import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { parseMappingDocument, detectFormat } from '../../utils/mappingParser'

interface Props { onClose: () => void }

export default function ImportSpecOverlay({ onClose }: Props): React.ReactElement {
  const { applyParsedMapping } = useAppStore()
  const [text, setText] = useState('')
  const [replaceAll, setReplaceAll] = useState(false)
  const [error, setError] = useState('')

  const handleParse = (): void => {
    if (!text.trim()) { setError('Paste a mapping document first'); return }
    try {
      const format = text.trimStart().startsWith('name:') || text.trimStart().startsWith('steps:') ? 'yaml' : 'md'
      const mapping = parseMappingDocument(text, format)
      applyParsedMapping(mapping)
      onClose()
    } catch (e) {
      setError(`Parse error: ${(e as Error).message}`)
    }
  }

  const handleUpload = async (): Promise<void> => {
    if (window.electronAPI) {
      const result = await window.electronAPI.importSpec()
      if (!result.success || !result.data) return
      try {
        const mapping = parseMappingDocument(result.data, (result.ext as 'md' | 'yaml') ?? 'md')
        applyParsedMapping(mapping)
        onClose()
      } catch (e) {
        setError(`Parse error: ${(e as Error).message}`)
      }
    } else {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.md,.yaml,.yml,.json'
      input.onchange = async () => {
        const file = input.files?.[0]; if (!file) return
        const data = await file.text()
        const ext = detectFormat(file.name)
        try {
          const mapping = parseMappingDocument(data, ext)
          applyParsedMapping(mapping)
          onClose()
        } catch (e) {
          setError(`Parse error: ${(e as Error).message}`)
        }
      }
      input.click()
    }
  }

  return (
    <div className="border-b-2 border-emerald-500 bg-emerald-50 px-4 py-3">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <div className="text-xs font-semibold text-emerald-800 mb-1">Import mapping spec</div>
          <div className="text-xs text-emerald-600 mb-2">Paste a <code>.mapping.md</code> or <code>.mapping.yaml</code> rule document — or upload a file.</div>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setError('') }}
            rows={5}
            className="w-full border border-emerald-300 rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-emerald-500 resize-none bg-white"
            placeholder={'# Mapping: My Integration\n\n## Steps\n\n| # | Output Field | Operation | Details |\n|---|---|---|---|\n| 1 | fullName | concat | fields=firstName lastName, separator=" " |'}
          />
          {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
          <label className="flex items-center gap-1.5 mt-1.5 text-xs text-emerald-700 cursor-pointer">
            <input type="checkbox" checked={replaceAll} onChange={e => setReplaceAll(e.target.checked)} />
            Replace entire project (including source &amp; golden documents)
          </label>
        </div>
        <div className="flex flex-col gap-2 shrink-0 pt-5">
          <button onClick={handleParse} className="text-xs bg-emerald-600 text-white px-3 py-1.5 rounded hover:bg-emerald-700 whitespace-nowrap">Parse &amp; import</button>
          <button onClick={handleUpload} className="text-xs bg-slate-700 text-white px-3 py-1.5 rounded hover:bg-slate-600 whitespace-nowrap">Upload file</button>
          <button onClick={onClose} className="text-xs text-slate-500 hover:text-slate-700 text-center">Cancel</button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create `GoldenDocOverlay.tsx`**

```tsx
// src/renderer/components/overlays/GoldenDocOverlay.tsx
import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'

interface Props { onClose: () => void }

export default function GoldenDocOverlay({ onClose }: Props): React.ReactElement {
  const { setGoldenText } = useAppStore()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const handleLoad = (): void => {
    if (!text.trim()) { setError('Paste a document first'); return }
    setGoldenText(text)
    onClose()
  }

  const handleUpload = (): void => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,.txt'
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) return
      const data = await file.text()
      setGoldenText(data)
      onClose()
    }
    input.click()
  }

  return (
    <div className="border-b-2 border-violet-500 bg-violet-950 px-4 py-3">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <div className="text-xs font-semibold text-violet-200 mb-1">Paste expected output document</div>
          <div className="text-xs text-violet-400 mb-2">Each field becomes an "equals" check against the final output. Existing golden checks are replaced.</div>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setError('') }}
            rows={4}
            className="w-full border border-violet-700 rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-violet-400 resize-none bg-violet-900 text-violet-100 placeholder-violet-600"
            placeholder={'{"fullName": "Alice Smith", "statusCode": "ACTIVE"}'}
          />
          {error && <div className="text-xs text-red-400 mt-1">{error}</div>}
        </div>
        <div className="flex flex-col gap-2 shrink-0 pt-4">
          <button onClick={handleLoad} className="text-xs bg-violet-600 text-white px-3 py-1.5 rounded hover:bg-violet-500 whitespace-nowrap">Load &amp; generate checks</button>
          <button onClick={handleUpload} className="text-xs bg-violet-800 text-white px-3 py-1.5 rounded hover:bg-violet-700 whitespace-nowrap">Upload file</button>
          <button onClick={onClose} className="text-xs text-violet-500 hover:text-violet-300 text-center">Cancel</button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/overlays/ImportSpecOverlay.tsx src/renderer/components/overlays/GoldenDocOverlay.tsx
git commit -m "feat: add ImportSpecOverlay and GoldenDocOverlay components"
```

---

## Task 11: New Header component

**Files:**
- Modify: `src/renderer/components/Header.tsx`

- [ ] **Step 1: Rewrite `Header.tsx`**

```tsx
// src/renderer/components/Header.tsx
import React, { useState } from 'react'
import { useAppStore } from '../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../utils/transformationEngine'
import { parseDocument } from '../utils/documentParser'
import ImportSpecOverlay from './overlays/ImportSpecOverlay'
import GoldenDocOverlay from './overlays/GoldenDocOverlay'
import AddCheckModal from './modals/AddCheckModal'

export default function Header(): React.ReactElement {
  const {
    projectName, setProjectName, exportProject, loadProject, resetProject,
    currentMode, setMode, goldenText, pipeline, sourceDocument, lookupTables, qualityChecks, addQualityCheck
  } = useAppStore()

  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState(projectName)
  const [showImport, setShowImport] = useState(false)
  const [showGolden, setShowGolden] = useState(false)
  const [showAddCheck, setShowAddCheck] = useState(false)

  const goldenLoaded = goldenText.trim().length > 0
  const goldenCheckCount = qualityChecks.filter(c => c.source === 'golden').length

  const finalDoc = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables).at(-1) ?? sourceDocument,
    [pipeline, sourceDocument, lookupTables]
  )
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )
  const passCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'pass').length
  const failCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'fail').length
  const firstFail = qualityChecks.find(c => checkResults.get(c.id)?.status === 'fail')
  const firstFailResult = firstFail ? checkResults.get(firstFail.id) : undefined

  const handleSave = async (): Promise<void> => {
    const data = JSON.stringify(exportProject(), null, 2)
    if (window.electronAPI) {
      await window.electronAPI.saveProject(data)
    } else {
      const blob = new Blob([data], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `${projectName}.json`; a.click()
      URL.revokeObjectURL(url)
    }
  }

  const handleLoad = async (): Promise<void> => {
    if (window.electronAPI) {
      const result = await window.electronAPI.loadProject()
      if (result.success && result.data) {
        try { loadProject(JSON.parse(result.data)) } catch { alert('Invalid project file') }
      }
    }
  }

  const commitName = (): void => { setProjectName(nameInput || 'Untitled Project'); setEditingName(false) }

  return (
    <div className="flex flex-col shrink-0">
      {/* Main header bar */}
      <header className="flex items-center justify-between px-4 h-12 bg-slate-800 text-white shrink-0 select-none gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-6 h-6 bg-blue-500 rounded flex items-center justify-center text-xs font-bold shrink-0">T</div>
          {editingName
            ? <input autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)}
                onBlur={commitName} onKeyDown={e => e.key === 'Enter' && commitName()}
                className="bg-slate-700 text-white px-2 py-0.5 rounded text-sm border border-blue-400 outline-none w-48" />
            : <span className="text-sm font-semibold cursor-pointer hover:text-blue-300 truncate"
                onClick={() => { setNameInput(projectName); setEditingName(true) }}>{projectName}</span>
          }
        </div>

        <div className="flex items-center gap-2">
          {/* Mode toggle */}
          <div className="flex bg-slate-900 rounded p-0.5 gap-0.5">
            <button onClick={() => setMode('build')}
              className={`px-3 py-1 text-xs rounded transition-colors ${currentMode === 'build' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}>
              Build{currentMode === 'build' ? ' ●' : ''}
            </button>
            <button onClick={() => setMode('verify')}
              className={`px-3 py-1 text-xs rounded transition-colors ${currentMode === 'verify' ? 'bg-violet-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}>
              Verify{currentMode === 'verify' ? ' ●' : ''}
            </button>
          </div>

          {/* Golden doc status (Verify mode) */}
          {currentMode === 'verify' && goldenLoaded && (
            <div className="flex items-center gap-1.5 bg-slate-900 rounded px-2 py-1 border border-violet-700">
              <span className="text-xs text-violet-300">Golden:</span>
              <span className="text-xs text-emerald-400 font-semibold">{goldenCheckCount} checks ✓</span>
              <button onClick={() => setShowGolden(true)} className="text-xs text-violet-400 hover:text-violet-200 ml-1">replace</button>
            </div>
          )}

          {/* Import spec */}
          <button onClick={() => setShowImport(!showImport)}
            className={`px-3 py-1 text-xs rounded transition-colors ${showImport ? 'bg-emerald-700 text-white' : 'bg-emerald-600 text-white hover:bg-emerald-500'}`}>
            Import spec
          </button>

          {/* Paste golden (Verify mode) */}
          {currentMode === 'verify' && !goldenLoaded && (
            <button onClick={() => setShowGolden(!showGolden)}
              className={`px-3 py-1 text-xs rounded transition-colors ${showGolden ? 'bg-violet-700 text-white' : 'bg-violet-600 text-white hover:bg-violet-500'}`}>
              Paste golden doc ↓
            </button>
          )}

          <button onClick={handleLoad} className="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-slate-600">Load</button>
          <button onClick={handleSave} className="px-3 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500">Save</button>
          <button onClick={() => { if (confirm('Reset project? All data will be lost.')) resetProject() }}
            className="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-red-700">Reset</button>
        </div>
      </header>

      {/* Import spec overlay */}
      {showImport && <ImportSpecOverlay onClose={() => setShowImport(false)} />}

      {/* Golden doc overlay */}
      {showGolden && <GoldenDocOverlay onClose={() => setShowGolden(false)} />}

      {/* Verify mode summary strip */}
      {currentMode === 'verify' && qualityChecks.length > 0 && (
        <div className="flex items-center gap-3 px-4 py-2 bg-white border-b border-slate-200 text-xs shrink-0">
          <span className="font-semibold text-slate-600">Final result:</span>
          {passCount > 0 && <span className="text-green-600 font-semibold bg-green-50 border border-green-200 rounded px-1.5">{passCount} ✓ pass</span>}
          {failCount > 0 && <span className="text-red-600 font-semibold bg-red-50 border border-red-200 rounded px-1.5">{failCount} ✗ fail</span>}
          {firstFail && firstFailResult && (
            <span className="text-slate-500 truncate">
              {firstFail.field}: got <span className="font-mono text-red-600">{String(firstFailResult.actual ?? 'null')}</span>
              {' '}expected <span className="font-mono text-green-700">"{firstFail.expectedValue}"</span>
            </span>
          )}
          <button onClick={() => setShowAddCheck(true)} className="ml-auto text-blue-600 hover:text-blue-800 shrink-0">+ Add check</button>
        </div>
      )}
      {currentMode === 'verify' && qualityChecks.length === 0 && !goldenLoaded && (
        <div className="flex items-center gap-3 px-4 py-2 bg-violet-50 border-b border-violet-200 text-xs shrink-0">
          <span className="text-violet-600">No checks defined.</span>
          <button onClick={() => setShowGolden(true)} className="text-violet-700 font-semibold hover:underline">Paste a golden document</button>
          <span className="text-violet-400">or</span>
          <button onClick={() => setShowAddCheck(true)} className="text-violet-700 font-semibold hover:underline">add a check manually</button>
        </div>
      )}

      {showAddCheck && (
        <AddCheckModal
          availableFields={Object.keys(finalDoc)}
          onSave={check => { addQualityCheck(check); setShowAddCheck(false) }}
          onClose={() => setShowAddCheck(false)}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/components/Header.tsx
git commit -m "feat: rewrite Header with mode toggle, import spec, golden doc, summary strip"
```

---

## Task 12: New App.tsx layout — switch to new shell

**Files:**
- Modify: `src/renderer/App.tsx`

This is the cutover. The old components are no longer imported; all new components are wired together.

- [ ] **Step 1: Rewrite `App.tsx`**

```tsx
// src/renderer/App.tsx
import React, { useState } from 'react'
import { useAppStore } from './store/appStore'
import Header from './components/Header'
import PipelineSidebar from './components/sidebar/PipelineSidebar'
import BeforePanel from './components/panels/BeforePanel'
import StepPanel from './components/panels/StepPanel'
import AfterPanel from './components/panels/AfterPanel'
import SourcePasteView from './components/panels/SourcePasteView'
import FinalStepView from './components/panels/FinalStepView'
import RuleBuilderModal from './components/RuleBuilderModal'
import { executeAllSteps } from './utils/transformationEngine'

export default function App(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, currentViewIndex, setCurrentViewIndex } = useAppStore()
  const [showAddStep, setShowAddStep] = useState(false)
  const [showSource, setShowSource] = useState(false)

  // Show source paste view when Source is selected or document is empty
  const sourceIsEmpty = Object.keys(sourceDocument).length === 0
  const isSourceSelected = currentViewIndex === 0
  const isFinalSelected = currentViewIndex === pipeline.length && pipeline.length > 0

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const handleAddStep = (): void => {
    setShowAddStep(true)
  }

  // Main content area decides which view to render
  const renderMain = (): React.ReactElement => {
    if (showSource || (isSourceSelected && sourceIsEmpty)) {
      return <SourcePasteView onDone={() => setShowSource(false)} />
    }
    if (isFinalSelected) {
      return (
        <div className="flex flex-1 overflow-hidden min-h-0">
          <div className="flex-1 flex overflow-hidden">
            <FinalStepView />
          </div>
        </div>
      )
    }
    if (isSourceSelected) {
      // Viewing source: show source paste area in Before position, empty step + after
      return (
        <div className="flex flex-1 overflow-hidden min-h-0">
          <div className="flex-1 overflow-hidden">
            <SourcePasteView onDone={() => { /* viewing, not editing */ }} />
          </div>
        </div>
      )
    }
    // Normal step view
    return (
      <div className="flex flex-1 overflow-hidden min-h-0">
        <div className="flex-1 overflow-hidden flex flex-col">
          <BeforePanel />
        </div>
        <div className="w-[38%] overflow-hidden flex flex-col">
          <StepPanel />
        </div>
        <div className="flex-1 overflow-hidden flex flex-col border-l border-slate-200">
          <AfterPanel />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-slate-100 overflow-hidden">
      <Header />
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Sidebar */}
        <PipelineSidebar
          onAddStep={handleAddStep}
        />
        {/* Main panels */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {renderMain()}
        </div>
      </div>

      {/* Add Step modal */}
      {showAddStep && (
        <RuleBuilderModal
          step={undefined}
          availableFields={Object.keys(snapshots[pipeline.length] ?? sourceDocument)}
          lookupTables={lookupTables}
          currentDoc={snapshots[pipeline.length] ?? sourceDocument}
          onSave={step => {
            useAppStore.getState().addStep(step)
            setShowAddStep(false)
          }}
          onClose={() => setShowAddStep(false)}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 2: Run the dev server**

```bash
npm run dev
```
Expected: Electron window opens with the new sidebar layout. Paste a source document, add steps, switch modes.

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/App.tsx
git commit -m "feat: switch to new sidebar + Before/Step/After layout with Build/Verify mode"
```

---

## Task 13: Delete old components

**Files:**
- Delete: `src/renderer/components/SourceDocument.tsx`
- Delete: `src/renderer/components/TransformationPipeline.tsx`
- Delete: `src/renderer/components/OutputDocument.tsx`
- Delete: `src/renderer/components/QualityChecks.tsx`
- Delete: `src/renderer/components/LookupStore.tsx`

- [ ] **Step 1: Delete the old files**

```bash
rm src/renderer/components/SourceDocument.tsx
rm src/renderer/components/TransformationPipeline.tsx
rm src/renderer/components/OutputDocument.tsx
rm src/renderer/components/QualityChecks.tsx
rm src/renderer/components/LookupStore.tsx
```

- [ ] **Step 2: Verify TypeScript still compiles**

```bash
npx tsc --noEmit
```
Expected: no errors (nothing should import the deleted files).

- [ ] **Step 3: Run tests**

```bash
npm test
```
Expected: all tests PASS.

- [ ] **Step 4: Final smoke test**

```bash
npm run dev
```
Expected:
- App opens with new layout
- Can paste a source document (click "⬚ Source" in sidebar)
- Can add steps (click "+" in sidebar header)
- Can switch to Verify mode, paste a golden document, see ✓/✗ per field
- Can import a `.mapping.md` spec file via "Import spec"
- Save/Load project round-trips correctly

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: remove old component files replaced by new layout"
```

---

## Self-review

**Spec coverage check:**

| Spec section | Covered by task |
|---|---|
| §2 Layout | Task 12 (App.tsx) |
| §3 Sidebar (step list, verify tinting, lookup tables, prev/next) | Task 7 |
| §4 Build mode (Before amber, Step blue, After green) | Task 8, 9 |
| §5 Verify mode (summary strip, purple step, Actual\|Golden) | Task 8, 9, 11 |
| §5b Final step view | Task 9 |
| §6 Source document paste | Task 8 |
| §7 Rule import (header button, overlay, additive, replace checkbox) | Task 10, 11 |
| §8 All 8 operation types | Existing engine (unchanged) |
| §9 Persistence (goldenText in ProjectData) | Task 2 |
| §10.2 Markdown grammar | Task 3 |
| §10.3 YAML schema | Task 3 |
| §10.4 AI generation guide | Spec doc only (no code) |
| §11 Data model (goldenText, source tag, setGoldenText, setMode) | Task 2 |
| §12 Delete old components | Task 13 |

**Type consistency check:**
- `ParsedMapping` defined in Task 2 (types), used in Task 3 (parser) and Task 7 (store `applyParsedMapping`) ✓
- `QualityCheck.source` defined in Task 2, generated correctly in Task 2 (golden), Task 3 (spec), Task 6 (manual) ✓
- `goldenText` added to `ProjectData` in Task 2, used in Task 2 (store), persisted in `exportProject` ✓
- `detectFormat` exported from `mappingParser.ts` in Task 3, used in Task 10 (overlay) ✓
- `evaluateAllChecks` imported from `transformationEngine` in Tasks 7, 9, 11 — function already exists ✓
