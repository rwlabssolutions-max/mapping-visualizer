import React, { useState } from 'react'
import { useAppStore } from './store/appStore'
import Header from './components/Header'
import PipelineSidebar from './components/sidebar/PipelineSidebar'
import BeforePanel from './components/panels/BeforePanel'
import StepPanel from './components/panels/StepPanel'
import AfterPanel from './components/panels/AfterPanel'
import SourcePasteView from './components/panels/SourcePasteView'
import FinalStepView from './components/panels/FinalStepView'
import RuleBuilderModal from './components/RuleBuilderModal'
import { executeAllSteps } from './utils/transformationEngine'

export default function App(): React.ReactElement {
  const { pipeline, sourceDocument, lookupTables, currentViewIndex } = useAppStore()
  const [showAddStep, setShowAddStep] = useState(false)

  const sourceIsEmpty = Object.keys(sourceDocument).length === 0
  const isSourceSelected = currentViewIndex === 0
  const isFinalSelected = currentViewIndex === pipeline.length && pipeline.length > 0

  const snapshots = React.useMemo(
    () => executeAllSteps(pipeline, sourceDocument, lookupTables),
    [pipeline, sourceDocument, lookupTables]
  )

  const renderMain = (): React.ReactElement => {
    if (isSourceSelected && sourceIsEmpty) {
      return <SourcePasteView onDone={() => {}} />
    }
    if (isFinalSelected) {
      return (
        <div className="flex flex-1 overflow-hidden min-h-0">
          <div className="flex-1 flex overflow-hidden">
            <FinalStepView />
          </div>
        </div>
      )
    }
    if (isSourceSelected) {
      return (
        <div className="flex flex-1 overflow-hidden min-h-0">
          <div className="flex-1 overflow-hidden">
            <SourcePasteView onDone={() => {}} />
          </div>
        </div>
      )
    }
    // Normal step view
    return (
      <div className="flex flex-1 overflow-hidden min-h-0">
        <div className="flex-1 overflow-hidden flex flex-col">
          <BeforePanel />
        </div>
        <div className="w-[38%] overflow-hidden flex flex-col">
          <StepPanel />
        </div>
        <div className="flex-1 overflow-hidden flex flex-col border-l border-slate-200">
          <AfterPanel />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-slate-100 overflow-hidden">
      <Header />
      <div className="flex flex-1 overflow-hidden min-h-0">
        <PipelineSidebar onAddStep={() => setShowAddStep(true)} />
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {renderMain()}
        </div>
      </div>

      {showAddStep && (
        <RuleBuilderModal
          step={undefined}
          availableFields={Object.keys(snapshots[pipeline.length] ?? sourceDocument)}
          lookupTables={lookupTables}
          currentDoc={snapshots[pipeline.length] ?? sourceDocument}
          onSave={step => {
            useAppStore.getState().addStep(step)
            setShowAddStep(false)
          }}
          onClose={() => setShowAddStep(false)}
        />
      )}
    </div>
  )
}
