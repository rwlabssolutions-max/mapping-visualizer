import React, { useState, useMemo } from 'react'
import { useAppStore } from '../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../utils/transformationEngine'
import { formatFieldValue } from '../utils/documentParser'
import type { QualityCheck, CheckOperator } from '../types'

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

function CheckForm({ check, allFields, onSave, onCancel }: {
  check?: QualityCheck
  allFields: string[]
  onSave: (c: QualityCheck) => void
  onCancel: () => void
}): React.ReactElement {
  const [name, setName] = useState(check?.name ?? '')
  const [field, setField] = useState(check?.field ?? allFields[0] ?? '')
  const [operator, setOperator] = useState<CheckOperator>(check?.operator ?? 'equals')
  const [expected, setExpected] = useState(check?.expectedValue ?? '')

  const opDef = OPERATORS.find(o => o.value === operator)

  const handleSave = (): void => {
    if (!field) { alert('Select a field'); return }
    onSave({
      id: check?.id ?? crypto.randomUUID(),
      name: name || `${field} ${operator.replace(/_/g, ' ')}${opDef?.hasValue ? ` ${expected}` : ''}`,
      field,
      operator,
      expectedValue: expected
    })
  }

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
      <div className="flex gap-2">
        <div className="flex-1">
          <label className="text-xs text-slate-500 block mb-1">Name (optional)</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Check description"
            className="w-full border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400"
          />
        </div>
      </div>
      <div className="flex gap-2 flex-wrap">
        <div>
          <label className="text-xs text-slate-500 block mb-1">Field</label>
          {allFields.length > 0 ? (
            <select
              value={field}
              onChange={e => setField(e.target.value)}
              className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
            >
              {allFields.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          ) : (
            <input
              value={field}
              onChange={e => setField(e.target.value)}
              placeholder="fieldName"
              className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400"
            />
          )}
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">Condition</label>
          <select
            value={operator}
            onChange={e => setOperator(e.target.value as CheckOperator)}
            className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 bg-white"
          >
            {OPERATORS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        {opDef?.hasValue && (
          <div>
            <label className="text-xs text-slate-500 block mb-1">Expected value</label>
            <input
              value={expected}
              onChange={e => setExpected(e.target.value)}
              placeholder="expected"
              className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400"
            />
          </div>
        )}
      </div>
      <div className="flex gap-2 justify-end pt-1">
        <button onClick={onCancel} className="text-xs px-3 py-1 rounded border border-slate-300 hover:bg-slate-100">Cancel</button>
        <button onClick={handleSave} className="text-xs px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700">
          {check ? 'Update' : 'Add Check'}
        </button>
      </div>
    </div>
  )
}

export default function QualityChecks(): React.ReactElement {
  const { qualityChecks, pipeline, sourceDocument, lookupTables, addQualityCheck, updateQualityCheck, removeQualityCheck } = useAppStore()
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [runAgainst, setRunAgainst] = useState<'final' | 'source'>('final')

  const finalDoc = useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables).at(-1) ?? sourceDocument,
    [pipeline, sourceDocument, lookupTables]
  )
  const checkDoc = runAgainst === 'final' ? finalDoc : sourceDocument

  const allFields = useMemo(() => Object.keys(finalDoc), [finalDoc])

  const results = useMemo(() => evaluateAllChecks(qualityChecks, checkDoc), [qualityChecks, checkDoc])

  const passCt = qualityChecks.filter(c => results.get(c.id)?.status === 'pass').length
  const failCt = qualityChecks.filter(c => results.get(c.id)?.status === 'fail').length
  const errCt = qualityChecks.filter(c => results.get(c.id)?.status === 'error').length

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-3 py-2 border-b border-slate-200 bg-slate-50 shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-slate-500">Run against:</span>
          <select
            value={runAgainst}
            onChange={e => setRunAgainst(e.target.value as 'final' | 'source')}
            className="text-xs border border-slate-300 rounded px-1.5 py-0.5 bg-white focus:outline-none"
          >
            <option value="final">Final document</option>
            <option value="source">Source document</option>
          </select>
        </div>
        {qualityChecks.length > 0 && (
          <div className="flex gap-2 text-xs">
            {passCt > 0 && <span className="text-green-600 font-medium">{passCt} pass</span>}
            {failCt > 0 && <span className="text-red-600 font-medium">{failCt} fail</span>}
            {errCt > 0 && <span className="text-amber-600 font-medium">{errCt} error</span>}
          </div>
        )}
        <div className="ml-auto">
          <button
            onClick={() => { setShowForm(true); setEditingId(null) }}
            className="text-xs px-2.5 py-1 rounded bg-blue-600 text-white hover:bg-blue-700"
          >
            + Add Check
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
        {showForm && !editingId && (
          <CheckForm
            allFields={allFields}
            onSave={c => { addQualityCheck(c); setShowForm(false) }}
            onCancel={() => setShowForm(false)}
          />
        )}

        {qualityChecks.length === 0 && !showForm ? (
          <div className="text-xs text-slate-400 text-center py-6">
            No quality checks yet — add checks to validate field values
          </div>
        ) : (
          qualityChecks.map(check => {
            const result = results.get(check.id)
            const isEditing = editingId === check.id

            if (isEditing) {
              return (
                <CheckForm
                  key={check.id}
                  check={check}
                  allFields={allFields}
                  onSave={c => { updateQualityCheck(check.id, c); setEditingId(null) }}
                  onCancel={() => setEditingId(null)}
                />
              )
            }

            const statusIcon = result?.status === 'pass' ? '✓' : result?.status === 'fail' ? '✗' : result?.status === 'error' ? '!' : '–'
            const statusColor = result?.status === 'pass' ? 'text-green-600 bg-green-50 border-green-200'
              : result?.status === 'fail' ? 'text-red-600 bg-red-50 border-red-200'
              : 'text-amber-600 bg-amber-50 border-amber-200'

            return (
              <div key={check.id} className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-xs ${statusColor}`}>
                <span className="font-bold text-sm mt-0.5 shrink-0">{statusIcon}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-700 truncate">{check.name}</div>
                  <div className="text-slate-500 mt-0.5">
                    <span className="font-mono">{check.field}</span>
                    {' '}
                    <span>{check.operator.replace(/_/g, ' ')}</span>
                    {check.expectedValue && <span className="font-mono ml-1">"{check.expectedValue}"</span>}
                  </div>
                  {result && (
                    <div className="mt-0.5">
                      {result.status === 'error'
                        ? <span className="text-amber-600">{result.message}</span>
                        : <span>actual: <span className="font-mono">{formatFieldValue(result.actual)}</span></span>
                      }
                    </div>
                  )}
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => setEditingId(check.id)} className="text-slate-400 hover:text-slate-600 px-1">Edit</button>
                  <button onClick={() => removeQualityCheck(check.id)} className="text-slate-400 hover:text-red-500 px-1">×</button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
