import React, { useState } from 'react'
import { useAppStore } from '../store/appStore'

export default function Header(): React.ReactElement {
  const { projectName, setProjectName, exportProject, loadProject, resetProject } = useAppStore()
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState(projectName)

  const handleSave = async (): Promise<void> => {
    const data = JSON.stringify(exportProject(), null, 2)
    if (window.electronAPI) {
      await window.electronAPI.saveProject(data)
    } else {
      const blob = new Blob([data], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${projectName}.json`
      a.click()
      URL.revokeObjectURL(url)
    }
  }

  const handleLoad = async (): Promise<void> => {
    if (window.electronAPI) {
      const result = await window.electronAPI.loadProject()
      if (result.success && result.data) {
        try {
          loadProject(JSON.parse(result.data))
        } catch {
          alert('Invalid project file')
        }
      }
    }
  }

  const handleReset = (): void => {
    if (confirm('Reset project? All data will be lost.')) resetProject()
  }

  const commitName = (): void => {
    setProjectName(nameInput || 'Untitled Project')
    setEditingName(false)
  }

  return (
    <header className="flex items-center justify-between px-4 h-12 bg-slate-800 text-white shrink-0 select-none">
      <div className="flex items-center gap-3">
        <div className="w-6 h-6 bg-blue-500 rounded flex items-center justify-center text-xs font-bold">
          T
        </div>
        {editingName ? (
          <input
            autoFocus
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => e.key === 'Enter' && commitName()}
            className="bg-slate-700 text-white px-2 py-0.5 rounded text-sm border border-blue-400 outline-none w-56"
          />
        ) : (
          <span
            className="text-sm font-semibold cursor-pointer hover:text-blue-300 transition-colors"
            onClick={() => { setNameInput(projectName); setEditingName(true) }}
            title="Click to rename"
          >
            {projectName}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={handleLoad}
          className="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-slate-600 transition-colors"
        >
          Load
        </button>
        <button
          onClick={handleSave}
          className="px-3 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 transition-colors"
        >
          Save
        </button>
        <button
          onClick={handleReset}
          className="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-red-700 transition-colors"
        >
          Reset
        </button>
      </div>
    </header>
  )
}
