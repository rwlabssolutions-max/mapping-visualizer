import React, { useState } from 'react'
import { useAppStore } from '../store/appStore'
import { executeAllSteps, evaluateAllChecks } from '../utils/transformationEngine'
import ImportSpecOverlay from './overlays/ImportSpecOverlay'
import GoldenDocOverlay from './overlays/GoldenDocOverlay'
import AddCheckModal from './modals/AddCheckModal'

export default function Header(): React.ReactElement {
  const {
    projectName, setProjectName, exportProject, loadProject, resetProject,
    currentMode, setMode, goldenText, pipeline, sourceDocument, lookupTables, qualityChecks, addQualityCheck
  } = useAppStore()

  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState(projectName)
  const [showImport, setShowImport] = useState(false)
  const [showGolden, setShowGolden] = useState(false)
  const [showAddCheck, setShowAddCheck] = useState(false)

  const goldenLoaded = goldenText.trim().length > 0
  const goldenCheckCount = qualityChecks.filter(c => c.source === 'golden').length

  const finalDoc = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables).at(-1) ?? sourceDocument,
    [pipeline, sourceDocument, lookupTables]
  )
  const checkResults = React.useMemo(
    () => evaluateAllChecks(qualityChecks, finalDoc),
    [qualityChecks, finalDoc]
  )
  const passCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'pass').length
  const failCount = qualityChecks.filter(c => checkResults.get(c.id)?.status === 'fail').length
  const firstFail = qualityChecks.find(c => checkResults.get(c.id)?.status === 'fail')
  const firstFailResult = firstFail ? checkResults.get(firstFail.id) : undefined

  const handleSave = async (): Promise<void> => {
    const data = JSON.stringify(exportProject(), null, 2)
    if (window.electronAPI) {
      await window.electronAPI.saveProject(data)
    } else {
      const blob = new Blob([data], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `${projectName}.json`; a.click()
      URL.revokeObjectURL(url)
    }
  }

  const handleLoad = async (): Promise<void> => {
    if (window.electronAPI) {
      const result = await window.electronAPI.loadProject()
      if (result.success && result.data) {
        try { loadProject(JSON.parse(result.data)) } catch { alert('Invalid project file') }
      }
    }
  }

  const commitName = (): void => { setProjectName(nameInput || 'Untitled Project'); setEditingName(false) }

  return (
    <div className="flex flex-col shrink-0">
      {/* Main header bar */}
      <header className="flex items-center justify-between px-4 h-12 bg-slate-800 text-white shrink-0 select-none gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-6 h-6 bg-blue-500 rounded flex items-center justify-center text-xs font-bold shrink-0">T</div>
          {editingName
            ? <input autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)}
                onBlur={commitName} onKeyDown={e => e.key === 'Enter' && commitName()}
                className="bg-slate-700 text-white px-2 py-0.5 rounded text-sm border border-blue-400 outline-none w-48" />
            : <span className="text-sm font-semibold cursor-pointer hover:text-blue-300 truncate"
                onClick={() => { setNameInput(projectName); setEditingName(true) }}>{projectName}</span>
          }
        </div>

        <div className="flex items-center gap-2">
          {/* Mode toggle */}
          <div className="flex bg-slate-900 rounded p-0.5 gap-0.5">
            <button onClick={() => setMode('build')}
              className={`px-3 py-1 text-xs rounded transition-colors ${currentMode === 'build' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}>
              Build{currentMode === 'build' ? ' ●' : ''}
            </button>
            <button onClick={() => setMode('verify')}
              className={`px-3 py-1 text-xs rounded transition-colors ${currentMode === 'verify' ? 'bg-violet-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'}`}>
              Verify{currentMode === 'verify' ? ' ●' : ''}
            </button>
          </div>

          {/* Golden doc status (Verify mode, golden loaded) */}
          {currentMode === 'verify' && goldenLoaded && (
            <div className="flex items-center gap-1.5 bg-slate-900 rounded px-2 py-1 border border-violet-700">
              <span className="text-xs text-violet-300">Golden:</span>
              <span className="text-xs text-emerald-400 font-semibold">{goldenCheckCount} checks</span>
              <button onClick={() => setShowGolden(true)} className="text-xs text-violet-400 hover:text-violet-200 ml-1">replace</button>
            </div>
          )}

          {/* Import spec */}
          <button onClick={() => setShowImport(!showImport)}
            className={`px-3 py-1 text-xs rounded transition-colors ${showImport ? 'bg-emerald-700 text-white' : 'bg-emerald-600 text-white hover:bg-emerald-500'}`}>
            Import spec
          </button>

          {/* Paste golden (Verify mode, golden NOT loaded) */}
          {currentMode === 'verify' && !goldenLoaded && (
            <button onClick={() => setShowGolden(!showGolden)}
              className={`px-3 py-1 text-xs rounded transition-colors ${showGolden ? 'bg-violet-700 text-white' : 'bg-violet-600 text-white hover:bg-violet-500'}`}>
              Paste golden doc ↓
            </button>
          )}

          <button onClick={handleLoad} className="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-slate-600">Load</button>
          <button onClick={handleSave} className="px-3 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500">Save</button>
          <button onClick={() => { if (confirm('Reset project? All data will be lost.')) resetProject() }}
            className="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-red-700">Reset</button>
        </div>
      </header>

      {/* Import spec overlay */}
      {showImport && <ImportSpecOverlay onClose={() => setShowImport(false)} />}

      {/* Golden doc overlay */}
      {showGolden && <GoldenDocOverlay onClose={() => setShowGolden(false)} />}

      {/* Verify mode summary strip — when checks exist */}
      {currentMode === 'verify' && qualityChecks.length > 0 && (
        <div className="flex items-center gap-3 px-4 py-2 bg-white border-b border-slate-200 text-xs shrink-0">
          <span className="font-semibold text-slate-600">Final result:</span>
          {passCount > 0 && <span className="text-green-600 font-semibold bg-green-50 border border-green-200 rounded px-1.5">{passCount} ✓ pass</span>}
          {failCount > 0 && <span className="text-red-600 font-semibold bg-red-50 border border-red-200 rounded px-1.5">{failCount} ✗ fail</span>}
          {firstFail && firstFailResult && (
            <span className="text-slate-500 truncate">
              {firstFail.field}: got <span className="font-mono text-red-600">{String(firstFailResult.actual ?? 'null')}</span>
              {' '}expected <span className="font-mono text-green-700">"{firstFail.expectedValue}"</span>
            </span>
          )}
          <button onClick={() => setShowAddCheck(true)} className="ml-auto text-blue-600 hover:text-blue-800 shrink-0">+ Add check</button>
        </div>
      )}

      {/* Verify mode prompt — no checks, no golden */}
      {currentMode === 'verify' && qualityChecks.length === 0 && !goldenLoaded && (
        <div className="flex items-center gap-3 px-4 py-2 bg-violet-50 border-b border-violet-200 text-xs shrink-0">
          <span className="text-violet-600">No checks defined.</span>
          <button onClick={() => setShowGolden(true)} className="text-violet-700 font-semibold hover:underline">Paste a golden document</button>
          <span className="text-violet-400">or</span>
          <button onClick={() => setShowAddCheck(true)} className="text-violet-700 font-semibold hover:underline">add a check manually</button>
        </div>
      )}

      {showAddCheck && (
        <AddCheckModal
          availableFields={Object.keys(finalDoc)}
          onSave={check => { addQualityCheck(check); setShowAddCheck(false) }}
          onClose={() => setShowAddCheck(false)}
        />
      )}
    </div>
  )
}
