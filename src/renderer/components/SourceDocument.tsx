import React, { useState } from 'react'
import { useAppStore } from '../store/appStore'
import { getAllInputFields } from '../utils/transformationEngine'
import { formatFieldValue } from '../utils/documentParser'

export default function SourceDocument(): React.ReactElement {
  const { sourceText, sourceDocument, pipeline, setSourceText } = useAppStore()
  const [showPaste, setShowPaste] = useState(Object.keys(sourceDocument).length === 0)

  const inputFields = getAllInputFields(pipeline)
  const fieldKeys = Object.keys(sourceDocument)
  const usedCount = fieldKeys.filter(k => inputFields.has(k)).length

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Panel header */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Source Document</span>
        <button
          onClick={() => setShowPaste(!showPaste)}
          className="text-xs text-blue-600 hover:text-blue-800"
        >
          {showPaste ? 'Hide' : 'Edit'}
        </button>
      </div>

      {/* Paste area */}
      {showPaste && (
        <div className="px-3 pt-3 shrink-0">
          <textarea
            className="w-full h-36 text-xs font-mono border border-slate-300 rounded p-2 resize-none focus:outline-none focus:border-blue-400 placeholder-slate-400"
            placeholder={'Paste your document here...\n\nJSON:\n{"field": "value"}\n\nFlat:\nfield=value\nfield: value'}
            value={sourceText}
            onChange={(e) => {
              setSourceText(e.target.value)
              if (e.target.value.trim()) setShowPaste(false)
            }}
          />
          <div className="text-xs text-slate-400 mt-1 mb-2">
            Supports JSON and flat key=value or key: value formats
          </div>
        </div>
      )}

      {/* Field list */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {fieldKeys.length === 0 ? (
          <div className="text-xs text-slate-400 text-center mt-6">
            No fields yet — paste a document above
          </div>
        ) : (
          <div className="space-y-1">
            {fieldKeys.map(key => {
              const isUsed = inputFields.has(key)
              return (
                <div
                  key={key}
                  className={`flex items-start gap-2 px-2 py-1.5 rounded text-xs transition-colors ${
                    isUsed ? 'bg-blue-50 border border-blue-200' : 'bg-slate-50 border border-transparent'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${isUsed ? 'bg-blue-500' : 'bg-slate-300'}`}
                    title={isUsed ? 'Used by pipeline' : 'Not used'}
                  />
                  <div className="min-w-0 flex-1">
                    <span className={`font-medium ${isUsed ? 'text-blue-800' : 'text-slate-700'}`}>
                      {key}
                    </span>
                    <span className="text-slate-400 mx-1">:</span>
                    <span className={`font-mono ${isUsed ? 'text-blue-600' : 'text-slate-500'}`}>
                      {formatFieldValue(sourceDocument[key])}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer stats */}
      {fieldKeys.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-200 shrink-0 flex gap-3 text-xs text-slate-500">
          <span>{fieldKeys.length} fields</span>
          <span className="text-blue-600">{usedCount} used</span>
          <span>{fieldKeys.length - usedCount} unused</span>
        </div>
      )}
    </div>
  )
}
