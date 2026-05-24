export type FieldValue = string | number | boolean | null

export type FlatDocument = Record<string, FieldValue>

// ─── Operations ────────────────────────────────────────────────────────────────

export interface CopyOperation {
  type: 'copy'
  sourceField: string
}

export interface ConcatOperation {
  type: 'concat'
  fields: string[]
  separator: string
}

export interface LookupOperation {
  type: 'lookup'
  sourceField: string
  tableId: string
  defaultValue: string
}

export interface ConditionalOperation {
  type: 'conditional'
  sourceField: string
  operator: 'equals' | 'not_equals' | 'contains' | 'starts_with' | 'ends_with' | 'greater_than' | 'less_than' | 'is_empty' | 'is_not_empty'
  compareValue: string
  thenValue: string
  elseValue: string
}

export interface MathOperation {
  type: 'math'
  field1: string
  mathOperator: '+' | '-' | '*' | '/'
  operand2Type: 'field' | 'literal'
  field2: string
  literal2: number
}

export interface StringTransformOperation {
  type: 'string_transform'
  sourceField: string
  transform: 'upper' | 'lower' | 'trim' | 'reverse' | 'length'
}

export interface SplitOperation {
  type: 'split'
  sourceField: string
  delimiter: string
  index: number
}

export interface ExpressionOperation {
  type: 'expression'
  code: string
}

export type Operation =
  | CopyOperation
  | ConcatOperation
  | LookupOperation
  | ConditionalOperation
  | MathOperation
  | StringTransformOperation
  | SplitOperation
  | ExpressionOperation

export type OperationType = Operation['type']

// ─── Pipeline step ─────────────────────────────────────────────────────────────

export interface TransformationStep {
  id: string
  name: string
  outputField: string
  operation: Operation
  enabled: boolean
}

// ─── Quality checks ────────────────────────────────────────────────────────────

export type CheckOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'starts_with'
  | 'ends_with'
  | 'greater_than'
  | 'less_than'
  | 'is_empty'
  | 'is_not_empty'

export interface QualityCheck {
  id: string
  name: string
  field: string
  operator: CheckOperator
  expectedValue: string
  source: 'golden' | 'spec' | 'manual'
}

export interface CheckResult {
  status: 'pass' | 'fail' | 'error'
  actual: FieldValue | undefined
  message?: string
}

// ─── Lookup store ──────────────────────────────────────────────────────────────

export interface LookupEntry {
  key: string
  value: string
}

export interface LookupTable {
  id: string
  name: string
  entries: LookupEntry[]
}

// ─── Project persistence ───────────────────────────────────────────────────────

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
  name?: string
  pipeline: TransformationStep[]
  lookupTables: LookupTable[]
  qualityChecks: QualityCheck[]
}

// ─── Window type augmentation ──────────────────────────────────────────────────

declare global {
  interface Window {
    electronAPI?: {
      saveProject: (data: string) => Promise<{ success: boolean; filePath?: string }>
      loadProject: () => Promise<{ success: boolean; data?: string }>
      importSpec: () => Promise<{ success: boolean; data?: string; ext?: string }>
    }
  }
}
