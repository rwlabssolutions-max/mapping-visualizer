import React, { useState, useMemo } from 'react'
import { useAppStore } from '../store/appStore'
import { executeAllSteps, getOperationInputFields } from '../utils/transformationEngine'
import type { TransformationStep } from '../types'
import RuleBuilderModal from './RuleBuilderModal'

const OP_ICONS: Record<string, string> = {
  copy: '→',
  concat: '⊕',
  lookup: '⌕',
  conditional: '?',
  math: '±',
  string_transform: 'Aa',
  split: '÷',
  expression: '{ }'
}

const OP_COLORS: Record<string, string> = {
  copy: 'bg-slate-100 text-slate-600',
  concat: 'bg-purple-100 text-purple-700',
  lookup: 'bg-blue-100 text-blue-700',
  conditional: 'bg-amber-100 text-amber-700',
  math: 'bg-green-100 text-green-700',
  string_transform: 'bg-pink-100 text-pink-700',
  split: 'bg-orange-100 text-orange-700',
  expression: 'bg-indigo-100 text-indigo-700'
}

function opSummary(step: TransformationStep): string {
  const op = step.operation
  switch (op.type) {
    case 'copy': return `copy from ${op.sourceField}`
    case 'concat': return `join ${op.fields.join(', ')} with "${op.separator}"`
    case 'lookup': return `lookup ${op.sourceField} in table`
    case 'conditional': return `if ${op.sourceField} ${op.operator.replace(/_/g, ' ')} ...`
    case 'math': return `${op.field1} ${op.mathOperator} ${op.operand2Type === 'field' ? op.field2 : op.literal2}`
    case 'string_transform': return `${op.transform}(${op.sourceField})`
    case 'split': return `split ${op.sourceField} by "${op.delimiter}"[${op.index}]`
    case 'expression': return op.code.length > 32 ? op.code.slice(0, 32) + '…' : op.code
  }
}

export default function TransformationPipeline(): React.ReactElement {
  const {
    pipeline, currentViewIndex, lookupTables, sourceDocument,
    addStep, updateStep, removeStep, moveStep, toggleStepEnabled, setCurrentViewIndex
  } = useAppStore()

  const [modalStep, setModalStep] = useState<TransformationStep | undefined>(undefined)
  const [modalOpen, setModalOpen] = useState(false)

  const snapshots = useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  // Available fields up to step N (for rule builder)
  const fieldsUpTo = (stepIndex: number): string[] => {
    const doc = snapshots[stepIndex] ?? sourceDocument
    return Object.keys(doc)
  }

  const openAdd = (): void => {
    setModalStep(undefined)
    setModalOpen(true)
  }

  const openEdit = (step: TransformationStep): void => {
    setModalStep(step)
    setModalOpen(true)
  }

  const handleSave = (step: TransformationStep): void => {
    if (modalStep) {
      updateStep(modalStep.id, step)
    } else {
      addStep(step)
    }
    setModalOpen(false)
  }

  const editingStepIndex = modalStep ? pipeline.findIndex(s => s.id === modalStep.id) : pipeline.length

  return (
    <>
      <div className="flex flex-col h-full bg-white border-x border-slate-200">
        {/* Panel header */}
        <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
            Transformation Pipeline
          </span>
          <button
            onClick={openAdd}
            className="px-2.5 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            + Add Step
          </button>
        </div>

        {/* Step navigator strip */}
        <div className="flex items-center gap-1 px-3 py-2 overflow-x-auto border-b border-slate-100 shrink-0">
          <button
            onClick={() => setCurrentViewIndex(0)}
            className={`px-2 py-0.5 rounded text-xs whitespace-nowrap transition-colors ${currentViewIndex === 0 ? 'bg-slate-700 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
          >
            Source
          </button>
          {pipeline.map((s, i) => (
            <React.Fragment key={s.id}>
              <span className="text-slate-300 text-xs">›</span>
              <button
                onClick={() => setCurrentViewIndex(i + 1)}
                className={`px-2 py-0.5 rounded text-xs whitespace-nowrap transition-colors ${
                  currentViewIndex === i + 1
                    ? 'bg-blue-600 text-white'
                    : s.enabled ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-50'
                }`}
              >
                {i + 1}. {s.name}
              </button>
            </React.Fragment>
          ))}
          {pipeline.length > 0 && (
            <>
              <span className="text-slate-300 text-xs">›</span>
              <button
                onClick={() => setCurrentViewIndex(pipeline.length)}
                className={`px-2 py-0.5 rounded text-xs whitespace-nowrap transition-colors ${currentViewIndex === pipeline.length && pipeline.length > 0 ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
              >
                Final
              </button>
            </>
          )}
        </div>

        {/* Step cards */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
          {pipeline.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="text-4xl mb-3 text-slate-200">⇄</div>
              <p className="text-sm text-slate-400">No transformation steps yet</p>
              <p className="text-xs text-slate-300 mt-1">Click "+ Add Step" to get started</p>
            </div>
          ) : (
            pipeline.map((step, i) => {
              const isCurrent = currentViewIndex === i + 1
              const inputFields = getOperationInputFields(step.operation)

              return (
                <div
                  key={step.id}
                  onClick={() => setCurrentViewIndex(i + 1)}
                  className={`rounded-lg border transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-blue-400 bg-blue-50 shadow-sm'
                      : step.enabled
                      ? 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                      : 'border-slate-100 bg-slate-50 opacity-50'
                  }`}
                >
                  {/* Card header row */}
                  <div className="flex items-center gap-2 px-3 pt-2 pb-1">
                    <span className={`text-xs font-bold w-5 h-5 rounded flex items-center justify-center ${isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {i + 1}
                    </span>
                    <span className={`text-xs px-1.5 py-0.5 rounded font-mono ${OP_COLORS[step.operation.type] ?? 'bg-slate-100 text-slate-600'}`}>
                      {OP_ICONS[step.operation.type]} {step.operation.type}
                    </span>
                    <span className="text-sm font-medium text-slate-700 flex-1 truncate">{step.name}</span>
                    {!step.enabled && <span className="text-xs text-slate-400 italic">disabled</span>}
                  </div>

                  {/* Card body */}
                  <div className="px-3 pb-2 text-xs text-slate-500 font-mono">
                    <span className="text-slate-400 mr-1">→</span>
                    <span className="font-semibold text-slate-700">{step.outputField}</span>
                    <span className="text-slate-400 mx-1">=</span>
                    {opSummary(step)}
                  </div>

                  {/* Input fields row */}
                  {inputFields.length > 0 && (
                    <div className="px-3 pb-2 flex flex-wrap gap-1">
                      {inputFields.map(f => (
                        <span key={f} className="text-xs bg-blue-50 text-blue-600 border border-blue-200 rounded px-1.5 py-0.5">
                          {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div
                    className="flex items-center gap-1 px-3 pb-2"
                    onClick={e => e.stopPropagation()}
                  >
                    <button
                      onClick={() => openEdit(step)}
                      className="text-xs px-2 py-0.5 rounded border border-slate-200 hover:border-blue-400 hover:text-blue-600 transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => toggleStepEnabled(step.id)}
                      className="text-xs px-2 py-0.5 rounded border border-slate-200 hover:border-slate-400 transition-colors"
                    >
                      {step.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      onClick={() => moveStep(step.id, 'up')}
                      disabled={i === 0}
                      className="text-xs px-1.5 py-0.5 rounded border border-slate-200 hover:border-slate-400 disabled:opacity-30"
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => moveStep(step.id, 'down')}
                      disabled={i === pipeline.length - 1}
                      className="text-xs px-1.5 py-0.5 rounded border border-slate-200 hover:border-slate-400 disabled:opacity-30"
                    >
                      ▼
                    </button>
                    <button
                      onClick={() => { if (confirm(`Remove step "${step.name}"?`)) removeStep(step.id) }}
                      className="text-xs px-2 py-0.5 rounded border border-red-200 text-red-400 hover:bg-red-50 hover:text-red-600 transition-colors ml-auto"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Navigator bar */}
        {pipeline.length > 0 && (
          <div className="flex items-center justify-between px-3 py-2 border-t border-slate-200 bg-slate-50 shrink-0">
            <button
              onClick={() => setCurrentViewIndex(Math.max(0, currentViewIndex - 1))}
              disabled={currentViewIndex === 0}
              className="text-xs px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-30"
            >
              ◀ Prev
            </button>
            <span className="text-xs text-slate-500">
              {currentViewIndex === 0
                ? 'Viewing source'
                : `After step ${currentViewIndex} of ${pipeline.length}`}
            </span>
            <button
              onClick={() => setCurrentViewIndex(Math.min(pipeline.length, currentViewIndex + 1))}
              disabled={currentViewIndex === pipeline.length}
              className="text-xs px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-30"
            >
              Next ▶
            </button>
          </div>
        )}
      </div>

      {modalOpen && (
        <RuleBuilderModal
          step={modalStep}
          availableFields={fieldsUpTo(editingStepIndex)}
          lookupTables={lookupTables}
          currentDoc={snapshots[editingStepIndex] ?? sourceDocument}
          onSave={handleSave}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  )
}
