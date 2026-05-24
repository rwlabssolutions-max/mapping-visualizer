import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, evaluateOperation } from '../../utils/transformationEngine'
import { formatFieldValue } from '../../utils/documentParser'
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

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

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
