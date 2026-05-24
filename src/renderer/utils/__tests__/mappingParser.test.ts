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
