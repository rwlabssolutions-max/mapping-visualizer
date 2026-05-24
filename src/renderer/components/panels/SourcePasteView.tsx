import React, { useState, useEffect } from 'react'
import { useAppStore } from '../../store/appStore'

interface Props {
  onDone: () => void
}

export default function SourcePasteView({ onDone }: Props): React.ReactElement {
  const { sourceText, setSourceText } = useAppStore()
  const [text, setText] = useState(sourceText)
  const [error, setError] = useState('')

  const handle = (): void => {
    if (!text.trim()) { setError('Paste a document first'); return }
    setSourceText(text)
    setError('')
    onDone()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="flex-1 flex flex-col bg-white items-center justify-center p-8">
      <div className="w-full max-w-2xl">
        <div className="text-sm font-semibold text-slate-700 mb-1">Paste source document</div>
        <div className="text-xs text-slate-400 mb-3">Supports JSON, <code>key=value</code>, or <code>key: value</code> per line. Nested JSON is dot-flattened.</div>
        <textarea
          autoFocus
          value={text}
          onChange={e => { setText(e.target.value); setError('') }}
          rows={12}
          className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-mono focus:outline-none focus:border-blue-400 resize-none"
          placeholder={'JSON:\n{"firstName": "Alice", "lastName": "Smith"}\n\nFlat:\nfirstName=Alice\nlastName=Smith'}
        />
        {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
        <div className="flex gap-3 mt-3 items-center">
          <button onClick={handle} className="px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700">
            Parse &amp; load
          </button>
          {sourceText && (
            <button onClick={onDone} className="px-4 py-1.5 text-sm rounded border border-slate-300 hover:bg-slate-50">
              Cancel
            </button>
          )}
          <span className="text-xs text-slate-400">or Ctrl+Enter</span>
        </div>
      </div>
    </div>
  )
}
