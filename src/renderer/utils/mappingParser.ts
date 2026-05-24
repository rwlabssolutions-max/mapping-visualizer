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
      const operator = ifParts[0]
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
      i++ // move past the ### header line
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i].split('|').map((c) => c.trim()).filter(Boolean)
        // skip header row and separator rows (cells like "Key", "Value" or "---")
        if (cells.length >= 2 && cells[0] !== 'Key' && !/^[-:]+$/.test(cells[0])) {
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
