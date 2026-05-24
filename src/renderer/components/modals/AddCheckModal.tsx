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
