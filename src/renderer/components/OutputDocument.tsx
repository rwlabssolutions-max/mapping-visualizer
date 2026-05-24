import React, { useMemo } from 'react'
import { useAppStore } from '../store/appStore'
import { executeAllSteps } from '../utils/transformationEngine'
import { formatFieldValue } from '../utils/documentParser'

export default function OutputDocument(): React.ReactElement {
  const { sourceDocument, pipeline, lookupTables, currentViewIndex } = useAppStore()

  const snapshots = useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const currentDoc = snapshots[currentViewIndex] ?? sourceDocument

  // Fields produced by each step (step index → field name)
  const stepOutputFields = useMemo(
    () => pipeline.map(s => s.enabled ? s.outputField : null),
    [pipeline]
  )

  // Determine origin of each field in the current doc
  const fieldOrigin = useMemo((): Map<string, 'source' | 'step' | 'current'> => {
    const map = new Map<string, 'source' | 'step' | 'current'>()
    const allKeys = new Set([...Object.keys(sourceDocument), ...Object.keys(currentDoc)])

    // The field produced by the current step (if viewing after a step)
    const currentStepField = currentViewIndex > 0 ? stepOutputFields[currentViewIndex - 1] : null

    for (const key of allKeys) {
      if (key === currentStepField) {
        map.set(key, 'current')
        continue
      }
      // Was this field produced by any prior step up to currentViewIndex - 1?
      const producedByStep = stepOutputFields
        .slice(0, currentViewIndex - 1)
        .some(f => f === key)

      if (producedByStep) {
        map.set(key, 'step')
      } else if (key in sourceDocument) {
        map.set(key, 'source')
      } else {
        map.set(key, 'step')
      }
    }
    return map
  }, [sourceDocument, currentDoc, currentViewIndex, stepOutputFields])

  const label =
    currentViewIndex === 0
      ? 'Source (no steps applied)'
      : currentViewIndex === pipeline.length
      ? `Final output (after ${pipeline.length} step${pipeline.length !== 1 ? 's' : ''})`
      : `After step ${currentViewIndex}: "${pipeline[currentViewIndex - 1]?.name}"`

  const allKeys = Array.from(new Set([...Object.keys(sourceDocument), ...Object.keys(currentDoc)]))

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Panel header */}
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Output</span>
        <div className="text-xs text-slate-400 mt-0.5 truncate">{label}</div>
      </div>

      {/* Legend */}
      <div className="flex gap-3 px-3 py-1.5 border-b border-slate-100 shrink-0">
        <span className="flex items-center gap-1 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-slate-300" /> Source
        </span>
        <span className="flex items-center gap-1 text-xs text-amber-600">
          <span className="w-2 h-2 rounded-full bg-amber-400" /> Transformed
        </span>
        <span className="flex items-center gap-1 text-xs text-green-600">
          <span className="w-2 h-2 rounded-full bg-green-500" /> Current step
        </span>
      </div>

      {/* Field list */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {allKeys.length === 0 ? (
          <div className="text-xs text-slate-400 text-center mt-6">
            No fields — add a source document and pipeline steps
          </div>
        ) : (
          <div className="space-y-1">
            {allKeys.map(key => {
              const origin = fieldOrigin.get(key) ?? 'source'
              const value = currentDoc[key]
              const missing = !(key in currentDoc)

              let rowClass = 'bg-slate-50 border-transparent'
              let dotClass = 'bg-slate-300'
              let keyClass = 'text-slate-700'
              let valClass = 'text-slate-500'

              if (!missing) {
                if (origin === 'current') {
                  rowClass = 'bg-green-50 border-green-200'
                  dotClass = 'bg-green-500'
                  keyClass = 'text-green-800 font-semibold'
                  valClass = 'text-green-700'
                } else if (origin === 'step') {
                  rowClass = 'bg-amber-50 border-amber-200'
                  dotClass = 'bg-amber-400'
                  keyClass = 'text-amber-800'
                  valClass = 'text-amber-700'
                }
              }

              return (
                <div
                  key={key}
                  className={`flex items-start gap-2 px-2 py-1.5 rounded text-xs border ${rowClass} ${missing ? 'opacity-30' : ''}`}
                >
                  <span className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                  <div className="min-w-0 flex-1">
                    <span className={`font-medium ${keyClass}`}>{key}</span>
                    <span className="text-slate-400 mx-1">:</span>
                    <span className={`font-mono ${valClass}`}>
                      {missing ? '(not yet produced)' : formatFieldValue(value)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      {allKeys.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-200 shrink-0 text-xs text-slate-400">
          {allKeys.length} fields total
        </div>
      )}
    </div>
  )
}
