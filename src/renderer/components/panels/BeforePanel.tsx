import React from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, getOperationInputFields } from '../../utils/transformationEngine'
import { formatFieldValue } from '../../utils/documentParser'

export default function BeforePanel(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, currentViewIndex } = useAppStore()

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const beforeDoc = snapshots[Math.max(0, currentViewIndex - 1)] ?? sourceDocument
  const currentStep = currentViewIndex > 0 ? pipeline[currentViewIndex - 1] : undefined
  const inputFields = currentStep ? new Set(getOperationInputFields(currentStep.operation)) : new Set<string>()
  const allKeys = Object.keys(beforeDoc)

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Before</span>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {allKeys.length === 0
          ? <div className="text-xs text-slate-400 text-center mt-6">No source document</div>
          : <div className="space-y-0.5">
              {allKeys.map(key => {
                const isInput = inputFields.has(key)
                return (
                  <div key={key} className={`flex items-start gap-1.5 px-2 py-1 rounded text-xs ${
                    isInput ? 'bg-yellow-50 border border-yellow-200' : ''
                  }`}>
                    <span className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${isInput ? 'bg-yellow-400' : 'bg-slate-200'}`} />
                    <div className="min-w-0 flex-1">
                      <span className={`font-medium ${isInput ? 'text-yellow-800' : 'text-slate-300'}`}>{key}</span>
                      <span className="text-slate-200 mx-1">:</span>
                      <span className={`font-mono ${isInput ? 'text-yellow-700' : 'text-slate-300'}`}>
                        {formatFieldValue(beforeDoc[key])}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
        }
      </div>
      <div className="px-3 py-1.5 border-t border-slate-100 text-xs text-slate-400 shrink-0">
        {allKeys.length} fields · {inputFields.size} used by step
      </div>
    </div>
  )
}
