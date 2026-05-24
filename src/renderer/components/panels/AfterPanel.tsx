import React from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../../utils/transformationEngine'
import { parseDocument, formatFieldValue } from '../../utils/documentParser'

export default function AfterPanel(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, currentViewIndex, currentMode, goldenText, qualityChecks } = useAppStore()

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const afterDoc = snapshots[currentViewIndex] ?? sourceDocument
  const currentStepField = currentViewIndex > 0 ? pipeline[currentViewIndex - 1]?.outputField : null

  const goldenDoc = React.useMemo(() => parseDocument(goldenText), [goldenText])
  const finalDoc = snapshots.at(-1) ?? sourceDocument
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )

  if (currentMode === 'verify') {
    // Actual | Golden split view
    const finalKeys = Object.keys(finalDoc)
    return (
      <div className="flex flex-col h-full bg-white">
        <div className="flex border-b border-slate-200 shrink-0">
          <div className="flex-1 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 text-center uppercase tracking-wide">Actual</div>
          <div className="w-px bg-slate-200" />
          <div className="flex-1 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 text-center uppercase tracking-wide">Golden</div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {finalKeys.length === 0
            ? <div className="text-xs text-slate-400 text-center mt-6">No output fields yet</div>
            : finalKeys.map(key => {
                const actualValue = afterDoc[key]
                const goldenValue = goldenDoc[key]
                const hasGolden = key in goldenDoc
                const notYetProduced = !(key in afterDoc)
                const check = qualityChecks.find(c => c.field === key)
                const result = check ? checkResults.get(check.id) : undefined
                const status = !hasGolden ? 'none' : notYetProduced ? 'pending' : result?.status ?? 'none'

                return (
                  <div key={key} className={`flex items-center gap-1 px-1 py-0.5 rounded mb-0.5 text-xs ${
                    status === 'fail' ? 'bg-red-50' : ''
                  }`}>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs text-slate-400 block truncate">{key}</span>
                      <span className={`font-mono text-xs ${
                        notYetProduced ? 'text-slate-300 italic' :
                        status === 'fail' ? 'text-red-600 font-semibold' : 'text-green-700 font-semibold'
                      }`}>
                        {notYetProduced ? `(step ${pipeline.findIndex(s => s.outputField === key) + 1})` : formatFieldValue(actualValue)}
                      </span>
                    </div>
                    <span className={`text-sm font-bold shrink-0 w-4 text-center ${
                      !hasGolden ? 'text-slate-200' :
                      notYetProduced ? 'text-slate-300' :
                      status === 'pass' ? 'text-green-600' :
                      status === 'fail' ? 'text-red-600' : 'text-slate-300'
                    }`}>
                      {!hasGolden ? '–' : notYetProduced ? '–' : status === 'pass' ? '✓' : status === 'fail' ? '✗' : '–'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs text-slate-300 block truncate">{key}</span>
                      <span className={`font-mono text-xs ${hasGolden ? 'text-violet-600' : 'text-slate-300'}`}>
                        {hasGolden ? formatFieldValue(goldenValue) : '–'}
                      </span>
                    </div>
                  </div>
                )
              })
          }
        </div>
        <div className="px-3 py-1.5 border-t border-slate-100 text-xs text-slate-400 shrink-0 flex gap-3">
          <span className="text-green-600">{finalKeys.filter(k => { const c = qualityChecks.find(q => q.field === k); return c && checkResults.get(c.id)?.status === 'pass' }).length} ✓</span>
          <span className="text-red-600">{finalKeys.filter(k => { const c = qualityChecks.find(q => q.field === k); return c && checkResults.get(c.id)?.status === 'fail' }).length} ✗</span>
        </div>
      </div>
    )
  }

  // Build mode
  const allKeys = Object.keys(afterDoc)
  return (
    <div className="flex flex-col h-full bg-white">
      <div className="px-3 py-2 bg-green-50 border-b border-green-100 shrink-0">
        <span className="text-xs font-semibold text-green-700 uppercase tracking-wide">After</span>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {allKeys.length === 0
          ? <div className="text-xs text-slate-400 text-center mt-6">No output yet</div>
          : <div className="space-y-0.5">
              {allKeys.map(key => {
                const isNew = key === currentStepField
                return (
                  <div key={key} className={`flex items-start gap-1.5 px-2 py-1 rounded text-xs ${
                    isNew ? 'bg-green-50 border border-green-300' : ''
                  }`}>
                    <span className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${isNew ? 'bg-green-500' : 'bg-slate-200'}`} />
                    <div className="min-w-0 flex-1">
                      <span className={`font-medium ${isNew ? 'text-green-800 font-bold' : 'text-slate-300'}`}>{key}</span>
                      <span className="text-slate-200 mx-1">:</span>
                      <span className={`font-mono ${isNew ? 'text-green-700' : 'text-slate-300'}`}>
                        {formatFieldValue(afterDoc[key])}
                      </span>
                    </div>
                    {isNew && <span className="text-green-500 text-xs shrink-0">✦</span>}
                  </div>
                )
              })}
            </div>
        }
      </div>
      <div className="px-3 py-1.5 border-t border-slate-100 text-xs text-slate-400 shrink-0">
        {allKeys.length} fields · {currentStepField ? '1 new/changed' : 'no change'}
      </div>
    </div>
  )
}
