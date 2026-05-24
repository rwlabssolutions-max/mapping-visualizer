import React from 'react'
import { useAppStore } from '../../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../../utils/transformationEngine'
import { parseDocument, formatFieldValue } from '../../utils/documentParser'

export default function FinalStepView(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, qualityChecks, goldenText, currentMode } = useAppStore()

  const finalDoc = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables).at(-1) ?? sourceDocument,
    [pipeline, sourceDocument, lookupTables]
  )
  const goldenDoc = React.useMemo(() => parseDocument(goldenText), [goldenText])
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )
  const allKeys = Object.keys(finalDoc)
  const passCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'pass').length
  const failCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'fail').length

  if (currentMode === 'build') {
    return (
      <div className="flex flex-col h-full">
        <div className="w-full flex flex-col h-full bg-white">
          <div className="px-3 py-2 bg-slate-800 shrink-0">
            <span className="text-xs font-semibold text-white uppercase tracking-wide">Final Output</span>
            <div className="text-xs text-slate-400 mt-0.5">{pipeline.length} steps applied · {allKeys.length} fields</div>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2">
            {allKeys.length === 0
              ? <div className="text-xs text-slate-400 text-center mt-6">No output yet</div>
              : <div className="space-y-0.5">
                  {allKeys.map(key => (
                    <div key={key} className="flex items-start gap-1.5 px-2 py-1 text-xs">
                      <span className="mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 bg-slate-400" />
                      <span className="font-medium text-slate-700">{key}</span>
                      <span className="text-slate-300 mx-1">:</span>
                      <span className="font-mono text-slate-600">{formatFieldValue(finalDoc[key])}</span>
                    </div>
                  ))}
                </div>
            }
          </div>
        </div>
      </div>
    )
  }

  // Verify mode
  return (
    <div className="flex flex-col h-full bg-white">
      <div className="px-3 py-2 bg-violet-800 shrink-0 flex items-center gap-3">
        <span className="text-xs font-semibold text-white uppercase tracking-wide">Final Verification</span>
        <span className="text-xs text-green-300 font-bold">{passCount} ✓</span>
        <span className="text-xs text-red-300 font-bold">{failCount} ✗</span>
      </div>
      <div className="flex border-b border-slate-200 shrink-0">
        <div className="flex-1 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 text-center">Actual</div>
        <div className="w-px bg-slate-200" />
        <div className="flex-1 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 text-center">Golden</div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {allKeys.map(key => {
          const actual = finalDoc[key]
          const golden = goldenDoc[key]
          const hasGolden = key in goldenDoc
          const check = qualityChecks.find(c => c.field === key)
          const result = check ? checkResults.get(check.id) : undefined
          const status = hasGolden ? (result?.status ?? 'none') : 'none'
          return (
            <div key={key} className={`flex items-center gap-1 px-1 py-0.5 rounded mb-0.5 text-xs ${status === 'fail' ? 'bg-red-50' : ''}`}>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-slate-400 block truncate">{key}</span>
                <span className={`font-mono text-xs ${status === 'fail' ? 'text-red-600 font-bold' : 'text-slate-700'}`}>{formatFieldValue(actual)}</span>
              </div>
              <span className={`text-sm font-bold w-4 text-center shrink-0 ${
                !hasGolden ? 'text-slate-200' : status === 'pass' ? 'text-green-600' : status === 'fail' ? 'text-red-600' : 'text-slate-300'
              }`}>{!hasGolden ? '–' : status === 'pass' ? '✓' : status === 'fail' ? '✗' : '–'}</span>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-slate-300 block truncate">{key}</span>
                <span className={`font-mono text-xs ${hasGolden ? 'text-violet-600' : 'text-slate-300'}`}>{hasGolden ? formatFieldValue(golden) : '–'}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
