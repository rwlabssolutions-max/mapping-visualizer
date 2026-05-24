import React, { useState } from 'react'
import { useAppStore } from '../../store/appStore'

interface Props { onClose: () => void }

export default function GoldenDocOverlay({ onClose }: Props): React.ReactElement {
  const { setGoldenText } = useAppStore()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const handleLoad = (): void => {
    if (!text.trim()) { setError('Paste a document first'); return }
    setGoldenText(text)
    onClose()
  }

  const handleUpload = (): void => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,.txt'
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) return
      const data = await file.text()
      setGoldenText(data)
      onClose()
    }
    input.click()
  }

  return (
    <div className="border-b-2 border-violet-500 bg-violet-950 px-4 py-3">
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <div className="text-xs font-semibold text-violet-200 mb-1">Paste expected output document</div>
          <div className="text-xs text-violet-400 mb-2">Each field becomes an "equals" check against the final output. Existing golden checks are replaced.</div>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setError('') }}
            rows={4}
            className="w-full border border-violet-700 rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-violet-400 resize-none bg-violet-900 text-violet-100 placeholder-violet-600"
            placeholder={'{"fullName": "Alice Smith", "statusCode": "ACTIVE"}'}
          />
          {error && <div className="text-xs text-red-400 mt-1">{error}</div>}
        </div>
        <div className="flex flex-col gap-2 shrink-0 pt-4">
          <button onClick={handleLoad} className="text-xs bg-violet-600 text-white px-3 py-1.5 rounded hover:bg-violet-500 whitespace-nowrap">Load &amp; generate checks</button>
          <button onClick={handleUpload} className="text-xs bg-violet-800 text-white px-3 py-1.5 rounded hover:bg-violet-700 whitespace-nowrap">Upload file</button>
          <button onClick={onClose} className="text-xs text-violet-500 hover:text-violet-300 text-center">Cancel</button>
        </div>
      </div>
    </div>
  )
}
