import React, { useState, useEffect, useMemo } from 'react'
import type {
  TransformationStep,
  Operation,
  OperationType,
  LookupTable,
  FlatDocument
} from '../types'
import { evaluateOperation } from '../utils/transformationEngine'
import { formatFieldValue } from '../utils/documentParser'

interface Props {
  step?: TransformationStep
  availableFields: string[]
  lookupTables: LookupTable[]
  currentDoc: FlatDocument
  onSave: (step: TransformationStep) => void
  onClose: () => void
}

const OP_LABELS: Record<OperationType, string> = {
  copy: 'Copy / Rename field',
  concat: 'Concatenate fields',
  lookup: 'Lookup from table',
  conditional: 'Conditional (if/else)',
  math: 'Math operation',
  string_transform: 'String transform',
  split: 'Split string',
  expression: 'Custom expression (advanced)'
}

const COND_OPS = [
  { value: 'equals', label: 'equals' },
  { value: 'not_equals', label: 'not equals' },
  { value: 'contains', label: 'contains' },
  { value: 'starts_with', label: 'starts with' },
  { value: 'ends_with', label: 'ends with' },
  { value: 'greater_than', label: 'is greater than' },
  { value: 'less_than', label: 'is less than' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' }
]

const STRING_TRANSFORMS = [
  { value: 'upper', label: 'UPPERCASE' },
  { value: 'lower', label: 'lowercase' },
  { value: 'trim', label: 'Trim whitespace' },
  { value: 'reverse', label: 'Reverse' },
  { value: 'length', label: 'Length (count chars)' }
]

function defaultOperation(type: OperationType, firstField: string): Operation {
  switch (type) {
    case 'copy': return { type: 'copy', sourceField: firstField }
    case 'concat': return { type: 'concat', fields: [firstField], separator: ' ' }
    case 'lookup': return { type: 'lookup', sourceField: firstField, tableId: '', defaultValue: '' }
    case 'conditional': return { type: 'conditional', sourceField: firstField, operator: 'equals', compareValue: '', thenValue: '', elseValue: '' }
    case 'math': return { type: 'math', field1: firstField, mathOperator: '+', operand2Type: 'literal', field2: '', literal2: 0 }
    case 'string_transform': return { type: 'string_transform', sourceField: firstField, transform: 'upper' }
    case 'split': return { type: 'split', sourceField: firstField, delimiter: ',', index: 0 }
    case 'expression': return { type: 'expression', code: `fields["${firstField}"]` }
  }
}

function FieldSelect({ value, fields, onChange }: { value: string; fields: string[]; onChange: (v: string) => void }): React.ReactElement {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
    >
      {fields.length === 0 && <option value="">-- no fields available --</option>}
      {fields.map(f => <option key={f} value={f}>{f}</option>)}
    </select>
  )
}

function TextInput({ value, onChange, placeholder = '' }: { value: string; onChange: (v: string) => void; placeholder?: string }): React.ReactElement {
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 w-full"
    />
  )
}

function Label({ children }: { children: React.ReactNode }): React.ReactElement {
  return <label className="text-xs text-slate-500 font-medium mb-1 block">{children}</label>
}

function Field({ children }: { children: React.ReactNode }): React.ReactElement {
  return <div className="mb-3">{children}</div>
}

export default function RuleBuilderModal({ step, availableFields, lookupTables, currentDoc, onSave, onClose }: Props): React.ReactElement {
  const first = availableFields[0] ?? ''

  const [name, setName] = useState(step?.name ?? '')
  const [outputField, setOutputField] = useState(step?.outputField ?? '')
  const [opType, setOpType] = useState<OperationType>(step?.operation.type ?? 'copy')
  const [op, setOp] = useState<Operation>(step?.operation ?? defaultOperation('copy', first))

  const updateOp = (partial: Partial<Operation>): void => {
    setOp(prev => ({ ...prev, ...partial } as Operation))
  }

  // Reset operation when type changes
  useEffect(() => {
    if (op.type !== opType) {
      setOp(defaultOperation(opType, first))
    }
  }, [opType])

  const preview = useMemo(() => {
    if (!outputField.trim()) return null
    try {
      const result = evaluateOperation(op, currentDoc, lookupTables)
      return { ok: true, value: formatFieldValue(result) }
    } catch (e) {
      return { ok: false, value: (e as Error).message }
    }
  }, [op, currentDoc, lookupTables, outputField])

  const handleSave = (): void => {
    if (!outputField.trim()) { alert('Output field name is required'); return }
    const s: TransformationStep = {
      id: step?.id ?? crypto.randomUUID(),
      name: name || `Set ${outputField}`,
      outputField: outputField.trim(),
      operation: op,
      enabled: step?.enabled ?? true
    }
    onSave(s)
  }

  const renderOpFields = (): React.ReactElement => {
    switch (op.type) {
      case 'copy':
        return (
          <Field>
            <Label>Source field</Label>
            <FieldSelect value={op.sourceField} fields={availableFields} onChange={v => updateOp({ sourceField: v })} />
          </Field>
        )

      case 'concat':
        return (
          <>
            <Field>
              <Label>Fields to join</Label>
              <div className="space-y-1">
                {op.fields.map((f, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <FieldSelect
                      value={f}
                      fields={availableFields}
                      onChange={v => {
                        const next = [...op.fields]
                        next[i] = v
                        updateOp({ fields: next })
                      }}
                    />
                    {op.fields.length > 1 && (
                      <button
                        onClick={() => updateOp({ fields: op.fields.filter((_, j) => j !== i) })}
                        className="text-red-400 hover:text-red-600 text-sm"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                onClick={() => updateOp({ fields: [...op.fields, first] })}
                className="mt-1 text-xs text-blue-600 hover:text-blue-800"
              >
                + Add field
              </button>
            </Field>
            <Field>
              <Label>Separator (between fields)</Label>
              <TextInput value={op.separator} onChange={v => updateOp({ separator: v })} placeholder=" " />
            </Field>
          </>
        )

      case 'lookup':
        return (
          <>
            <Field>
              <Label>Source field (lookup key)</Label>
              <FieldSelect value={op.sourceField} fields={availableFields} onChange={v => updateOp({ sourceField: v })} />
            </Field>
            <Field>
              <Label>Lookup table</Label>
              <select
                value={op.tableId}
                onChange={e => updateOp({ tableId: e.target.value })}
                className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white w-full"
              >
                <option value="">-- select table --</option>
                {lookupTables.map(t => <option key={t.id} value={t.id}>{t.name} ({t.entries.length} entries)</option>)}
              </select>
              {lookupTables.length === 0 && (
                <p className="text-xs text-amber-600 mt-1">No lookup tables defined yet. Add one in the Lookup Store tab.</p>
              )}
            </Field>
            <Field>
              <Label>Default value (if key not found)</Label>
              <TextInput value={op.defaultValue} onChange={v => updateOp({ defaultValue: v })} placeholder="(empty)" />
            </Field>
          </>
        )

      case 'conditional':
        return (
          <>
            <Field>
              <Label>If field</Label>
              <FieldSelect value={op.sourceField} fields={availableFields} onChange={v => updateOp({ sourceField: v })} />
            </Field>
            <Field>
              <Label>Condition</Label>
              <select
                value={op.operator}
                onChange={e => updateOp({ operator: e.target.value as typeof op.operator })}
                className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
              >
                {COND_OPS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            {op.operator !== 'is_empty' && op.operator !== 'is_not_empty' && (
              <Field>
                <Label>Compare value</Label>
                <TextInput value={op.compareValue} onChange={v => updateOp({ compareValue: v })} placeholder="value to compare against" />
              </Field>
            )}
            <Field>
              <Label>Then output (prefix with @ to reference a field, e.g. @firstName)</Label>
              <TextInput value={op.thenValue} onChange={v => updateOp({ thenValue: v })} placeholder="value or @fieldName" />
            </Field>
            <Field>
              <Label>Else output</Label>
              <TextInput value={op.elseValue} onChange={v => updateOp({ elseValue: v })} placeholder="value or @fieldName" />
            </Field>
          </>
        )

      case 'math':
        return (
          <>
            <Field>
              <Label>Field 1</Label>
              <FieldSelect value={op.field1} fields={availableFields} onChange={v => updateOp({ field1: v })} />
            </Field>
            <Field>
              <Label>Operator</Label>
              <select
                value={op.mathOperator}
                onChange={e => updateOp({ mathOperator: e.target.value as typeof op.mathOperator })}
                className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
              >
                {['+', '-', '*', '/'].map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field>
              <Label>Operand 2</Label>
              <div className="flex gap-2 items-center">
                <select
                  value={op.operand2Type}
                  onChange={e => updateOp({ operand2Type: e.target.value as 'field' | 'literal' })}
                  className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
                >
                  <option value="literal">Literal number</option>
                  <option value="field">Another field</option>
                </select>
                {op.operand2Type === 'field'
                  ? <FieldSelect value={op.field2} fields={availableFields} onChange={v => updateOp({ field2: v })} />
                  : <input
                      type="number"
                      value={op.literal2}
                      onChange={e => updateOp({ literal2: Number(e.target.value) })}
                      className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 w-24"
                    />
                }
              </div>
            </Field>
          </>
        )

      case 'string_transform':
        return (
          <>
            <Field>
              <Label>Source field</Label>
              <FieldSelect value={op.sourceField} fields={availableFields} onChange={v => updateOp({ sourceField: v })} />
            </Field>
            <Field>
              <Label>Transform</Label>
              <select
                value={op.transform}
                onChange={e => updateOp({ transform: e.target.value as typeof op.transform })}
                className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
              >
                {STRING_TRANSFORMS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </Field>
          </>
        )

      case 'split':
        return (
          <>
            <Field>
              <Label>Source field</Label>
              <FieldSelect value={op.sourceField} fields={availableFields} onChange={v => updateOp({ sourceField: v })} />
            </Field>
            <Field>
              <Label>Delimiter</Label>
              <TextInput value={op.delimiter} onChange={v => updateOp({ delimiter: v })} placeholder="," />
            </Field>
            <Field>
              <Label>Extract part (0 = first)</Label>
              <input
                type="number"
                min={0}
                value={op.index}
                onChange={e => updateOp({ index: Number(e.target.value) })}
                className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 w-20"
              />
            </Field>
          </>
        )

      case 'expression':
        return (
          <Field>
            <Label>JavaScript expression</Label>
            <textarea
              value={op.code}
              onChange={e => updateOp({ code: e.target.value })}
              rows={4}
              className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-blue-400 resize-none"
              placeholder={`fields["myField"] + " " + fields["otherField"]`}
            />
            <p className="text-xs text-slate-400 mt-1">
              Available: <code className="bg-slate-100 px-1 rounded">fields</code> (current document),{' '}
              <code className="bg-slate-100 px-1 rounded">tables</code> (lookup tables as objects)
            </p>
          </Field>
        )
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl w-[560px] max-h-[90vh] flex flex-col">
        {/* Modal header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <h2 className="font-semibold text-slate-800">
            {step ? 'Edit Transformation Step' : 'Add Transformation Step'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">&times;</button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* Step name */}
          <Field>
            <Label>Step name (optional)</Label>
            <TextInput value={name} onChange={setName} placeholder={`Set ${outputField || 'fieldName'}`} />
          </Field>

          {/* Output field */}
          <Field>
            <Label>Output field name *</Label>
            <TextInput value={outputField} onChange={setOutputField} placeholder="e.g. fullName, statusCode" />
            <p className="text-xs text-slate-400 mt-1">
              This field will be added or overwritten in the document.
            </p>
          </Field>

          {/* Operation type */}
          <Field>
            <Label>Operation *</Label>
            <select
              value={opType}
              onChange={e => setOpType(e.target.value as OperationType)}
              className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white w-full"
            >
              {(Object.entries(OP_LABELS) as [OperationType, string][]).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </Field>

          {/* Operation-specific config */}
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
            {renderOpFields()}
          </div>

          {/* Live preview */}
          {outputField && (
            <div className={`mt-4 rounded-lg p-3 border text-xs font-mono ${preview?.ok === false ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
              <span className="font-sans font-semibold text-slate-500 block mb-1">Preview</span>
              {preview
                ? `${outputField} = ${preview.value}`
                : 'Enter an output field name to see a preview'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-slate-200 shrink-0">
          <button onClick={onClose} className="px-4 py-1.5 text-sm rounded border border-slate-300 hover:bg-slate-50">
            Cancel
          </button>
          <button onClick={handleSave} className="px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700">
            {step ? 'Update Step' : 'Add Step'}
          </button>
        </div>
      </div>
    </div>
  )
}
