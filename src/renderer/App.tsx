import React, { useState } from 'react'
import Header from './components/Header'
import SourceDocument from './components/SourceDocument'
import TransformationPipeline from './components/TransformationPipeline'
import OutputDocument from './components/OutputDocument'
import QualityChecks from './components/QualityChecks'
import LookupStore from './components/LookupStore'

type BottomTab = 'checks' | 'lookup'

export default function App(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<BottomTab>('checks')

  return (
    <div className="flex flex-col h-screen bg-slate-100 overflow-hidden">
      {/* Top bar */}
      <Header />

      {/* Main three-panel area */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Source document — 22% */}
        <div className="w-[22%] min-w-[200px] overflow-hidden flex flex-col">
          <SourceDocument />
        </div>

        {/* Transformation pipeline — 45% */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <TransformationPipeline />
        </div>

        {/* Output document — 33% */}
        <div className="w-[33%] min-w-[220px] overflow-hidden flex flex-col border-l border-slate-200">
          <OutputDocument />
        </div>
      </div>

      {/* Bottom panel — quality checks + lookup store */}
      <div className="h-64 flex flex-col border-t border-slate-300 bg-white shrink-0">
        {/* Tab bar */}
        <div className="flex items-center border-b border-slate-200 bg-slate-50 shrink-0">
          <button
            onClick={() => setActiveTab('checks')}
            className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'checks'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Quality Checks
          </button>
          <button
            onClick={() => setActiveTab('lookup')}
            className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'lookup'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Lookup Store
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {activeTab === 'checks' && <QualityChecks />}
          {activeTab === 'lookup' && <LookupStore />}
        </div>
      </div>
    </div>
  )
}
