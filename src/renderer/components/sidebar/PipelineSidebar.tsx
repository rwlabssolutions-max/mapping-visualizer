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
