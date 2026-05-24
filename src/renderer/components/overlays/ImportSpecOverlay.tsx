import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { parseMappingDocument, detectFormat } from '../../utils/mappingParser'

interface Props { onClose: () => void }

export default function ImportSpecOverlay({ onClose }: Props): React.ReactElement {
  const { applyParsedMapping } = useAppStore()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const handleParse = (): void => {
    if (!text.trim()) { setError('Paste a mapping document first'); return }
    try {
      const format = text.trimStart().startsWith('name:') || text.trimStart().startsWith('steps:') ? 'yaml' : 'md'
      const mapping = parseMappingDocument(text, format)
      applyParsedMapping(mapping)
      onClose()
    } catch (e) {
      setError(`Parse error: ${(e as Error).message}`)
    }
  }

  const handleUpload = async (): Promise<void> => {
    if (window.electronAPI) {
      const result = await window.electronAPI.importSpec()
      if (!result.success || !result.data) return
      try {
        const mapping = parseMappingDocument(result.data, (result.ext as 'md' | 'yaml') ?? 'md')
        applyParsedMapping(mapping)
        onClose()
      } catch (e) {
        setError(`Parse error: ${(e as Error).message}`)
      }
    } else {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = '.md,.yaml,.yml'
      input.onchange = async () => {
        const file = input.files?.[0]; if (!file) return
        const data = await file.text()
        const ext = detectFormat(file.name)
        try {
          const mapping = parseMappingDocument(data, ext)
          applyParsedMapping(mapping)
          onClose()
        } catch (e) {
          setError(`Parse error: ${(e as Error).message}`)
        }
      }
      input.click()
    }
  }

  return (
    <div className="border-b-2 border-emerald-500 bg-emerald-50 px-4 py-3">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <div className="text-xs font-semibold text-emerald-800 mb-1">Import mapping spec</div>
          <div className="text-xs text-emerald-600 mb-2">Paste a <code>.mapping.md</code> or <code>.mapping.yaml</code> rule document — or upload a file.</div>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setError('') }}
            rows={5}
            className="w-full border border-emerald-300 rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-emerald-500 resize-none bg-white"
            placeholder={'# Mapping: My Integration\n\n## Steps\n\n| # | Output Field | Operation | Details |\n|---|---|---|---|\n| 1 | fullName | concat | fields=firstName lastName, separator=" " |'}
          />
          {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
        </div>
        <div className="flex flex-col gap-2 shrink-0 pt-5">
          <button onClick={handleParse} className="text-xs bg-emerald-600 text-white px-3 py-1.5 rounded hover:bg-emerald-700 whitespace-nowrap">Parse &amp; import</button>
          <button onClick={handleUpload} className="text-xs bg-slate-700 text-white px-3 py-1.5 rounded hover:bg-slate-600 whitespace-nowrap">Upload file</button>
          <button onClick={onClose} className="text-xs text-slate-500 hover:text-slate-700 text-center">Cancel</button>
        </div>
      </div>
    </div>
  )
}
