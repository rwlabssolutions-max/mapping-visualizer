import type {
  FlatDocument,
  FieldValue,
  Operation,
  TransformationStep,
  LookupTable,
  QualityCheck,
  CheckResult
} from '../types'

// ─── Helpers ───────────────────────────────────────────────────────────────────

function testCondition(
  actual: FieldValue | undefined,
  operator: string,
  compareValue: string
): boolean {
  const str = actual === null || actual === undefined ? '' : String(actual)
  switch (operator) {
    case 'equals': return str === compareValue
    case 'not_equals': return str !== compareValue
    case 'contains': return str.includes(compareValue)
    case 'starts_with': return str.startsWith(compareValue)
    case 'ends_with': return str.endsWith(compareValue)
    case 'greater_than': return Number(actual) > Number(compareValue)
    case 'less_than': return Number(actual) < Number(compareValue)
    case 'is_empty': return actual === null || actual === undefined || actual === ''
    case 'is_not_empty': return actual !== null && actual !== undefined && actual !== ''
    default: return false
  }
}

function buildTablesMap(tables: LookupTable[]): Record<string, Record<string, string>> {
  const map: Record<string, Record<string, string>> = {}
  for (const t of tables) {
    map[t.name] = {}
    for (const e of t.entries) {
      map[t.name][e.key] = e.value
    }
  }
  return map
}

// ─── Core evaluation ───────────────────────────────────────────────────────────

export function evaluateOperation(
  op: Operation,
  doc: FlatDocument,
  tables: LookupTable[]
): FieldValue {
  try {
    switch (op.type) {
      case 'copy':
        return doc[op.sourceField] ?? null

      case 'concat':
        return op.fields.map(f => (doc[f] === null || doc[f] === undefined ? '' : String(doc[f]))).join(op.separator)

      case 'lookup': {
        const table = tables.find(t => t.id === op.tableId)
        if (!table) return op.defaultValue ?? null
        const key = doc[op.sourceField] === null || doc[op.sourceField] === undefined ? '' : String(doc[op.sourceField])
        const entry = table.entries.find(e => e.key === key)
        return entry !== undefined ? entry.value : (op.defaultValue ?? null)
      }

      case 'conditional': {
        const val = doc[op.sourceField]
        const matches = testCondition(val, op.operator, op.compareValue)
        const resolve = (v: string): FieldValue =>
          v.startsWith('@') ? (doc[v.slice(1)] ?? null) : v
        return matches ? resolve(op.thenValue) : resolve(op.elseValue)
      }

      case 'math': {
        const v1 = Number(doc[op.field1] ?? 0)
        const v2 = op.operand2Type === 'field' ? Number(doc[op.field2] ?? 0) : op.literal2
        switch (op.mathOperator) {
          case '+': return v1 + v2
          case '-': return v1 - v2
          case '*': return v1 * v2
          case '/': return v2 !== 0 ? v1 / v2 : null
        }
        break
      }

      case 'string_transform': {
        const val = doc[op.sourceField] === null || doc[op.sourceField] === undefined ? '' : String(doc[op.sourceField])
        switch (op.transform) {
          case 'upper': return val.toUpperCase()
          case 'lower': return val.toLowerCase()
          case 'trim': return val.trim()
          case 'reverse': return val.split('').reverse().join('')
          case 'length': return val.length
        }
        break
      }

      case 'split': {
        const val = doc[op.sourceField] === null || doc[op.sourceField] === undefined ? '' : String(doc[op.sourceField])
        const parts = val.split(op.delimiter)
        return parts[op.index] ?? null
      }

      case 'expression': {
        // eslint-disable-next-line no-new-func
        const fn = new Function('fields', 'tables', `"use strict"; return (${op.code})`)
        return fn(doc, buildTablesMap(tables)) as FieldValue
      }
    }
  } catch (err) {
    return `[Error: ${(err as Error).message}]`
  }
  return null
}

export function executeStep(
  step: TransformationStep,
  doc: FlatDocument,
  tables: LookupTable[]
): FlatDocument {
  if (!step.enabled) return doc
  const value = evaluateOperation(step.operation, doc, tables)
  return { ...doc, [step.outputField]: value }
}

/**
 * Returns an array of N+1 document snapshots:
 * index 0 = source, index k = document after step k-1.
 */
export function executeAllSteps(
  steps: TransformationStep[],
  source: FlatDocument,
  tables: LookupTable[]
): FlatDocument[] {
  const snapshots: FlatDocument[] = [source]
  let current = source
  for (const step of steps) {
    current = executeStep(step, current, tables)
    snapshots.push(current)
  }
  return snapshots
}

// ─── Input field analysis ──────────────────────────────────────────────────────

export function getOperationInputFields(op: Operation): string[] {
  switch (op.type) {
    case 'copy': return [op.sourceField]
    case 'concat': return op.fields
    case 'lookup': return [op.sourceField]
    case 'conditional': return [op.sourceField]
    case 'math':
      return op.operand2Type === 'field'
        ? [op.field1, op.field2]
        : [op.field1]
    case 'string_transform': return [op.sourceField]
    case 'split': return [op.sourceField]
    case 'expression': return []
  }
}

export function getAllInputFields(steps: TransformationStep[]): Set<string> {
  const set = new Set<string>()
  for (const step of steps) {
    if (step.enabled) {
      for (const f of getOperationInputFields(step.operation)) {
        set.add(f)
      }
    }
  }
  return set
}

// ─── Quality check evaluation ──────────────────────────────────────────────────

export function evaluateCheck(check: QualityCheck, doc: FlatDocument): CheckResult {
  try {
    const actual = doc[check.field]
    const noValue = check.operator === 'is_empty' || check.operator === 'is_not_empty'
    if (!noValue && !(check.field in doc)) {
      return { status: 'error', actual: undefined, message: 'Field not found in document' }
    }
    const pass = testCondition(actual, check.operator, check.expectedValue)
    return { status: pass ? 'pass' : 'fail', actual }
  } catch (err) {
    return { status: 'error', actual: undefined, message: (err as Error).message }
  }
}

export function evaluateAllChecks(
  checks: QualityCheck[],
  doc: FlatDocument
): Map<string, CheckResult> {
  const map = new Map<string, CheckResult>()
  for (const check of checks) {
    map.set(check.id, evaluateCheck(check, doc))
  }
  return map
}
