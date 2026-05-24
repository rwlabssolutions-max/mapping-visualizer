import React, { useState } from 'react'
import { useAppStore } from '../store/appStore'
import type { LookupTable, LookupEntry } from '../types'

function TableEditor({ table, onSave, onCancel }: {
  table?: LookupTable
  onSave: (t: LookupTable) => void
  onCancel: () => void
}): React.ReactElement {
  const [name, setName] = useState(table?.name ?? '')
  const [entries, setEntries] = useState<LookupEntry[]>(table?.entries ?? [{ key: '', value: '' }])
  const [bulkText, setBulkText] = useState('')
  const [mode, setMode] = useState<'rows' | 'bulk'>('rows')

  const updateEntry = (i: number, field: 'key' | 'value', val: string): void => {
    const next = [...entries]
    next[i] = { ...next[i], [field]: val }
    setEntries(next)
  }

  const addRow = (): void => setEntries(prev => [...prev, { key: '', value: '' }])

  const removeRow = (i: number): void => setEntries(prev => prev.filter((_, j) => j !== i))

  const parseBulk = (): void => {
    const parsed: LookupEntry[] = []
    for (const line of bulkText.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sepIdx = trimmed.indexOf('\t') !== -1 ? trimmed.indexOf('\t') : trimmed.indexOf(',')
      if (sepIdx === -1) continue
      parsed.push({ key: trimmed.slice(0, sepIdx).trim(), value: trimmed.slice(sepIdx + 1).trim() })
    }
    if (parsed.length) { setEntries(parsed); setMode('rows') }
  }

  const handleSave = (): void => {
    if (!name.trim()) { alert('Table name is required'); return }
    const clean = entries.filter(e => e.key.trim())
    onSave({
      id: table?.id ?? crypto.randomUUID(),
      name: name.trim(),
      entries: clean
    })
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-sm">
      <div className="px-3 py-2 border-b border-slate-200 flex items-center gap-3">
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Table name"
          className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400 flex-1"
        />
        <div className="flex text-xs border border-slate-300 rounded overflow-hidden">
          <button onClick={() => setMode('rows')} className={`px-2 py-1 ${mode === 'rows' ? 'bg-slate-700 text-white' : 'hover:bg-slate-50'}`}>Rows</button>
          <button onClick={() => setMode('bulk')} className={`px-2 py-1 ${mode === 'bulk' ? 'bg-slate-700 text-white' : 'hover:bg-slate-50'}`}>Bulk paste</button>
        </div>
      </div>

      {mode === 'bulk' ? (
        <div className="p-3">
          <p className="text-xs text-slate-400 mb-1">Paste CSV or tab-separated rows (key, value per line)</p>
          <textarea
            value={bulkText}
            onChange={e => setBulkText(e.target.value)}
            rows={6}
            className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-blue-400 resize-none"
            placeholder={'active,ACTIVE\ninactive,INACTIVE\npending,PENDING'}
          />
          <button onClick={parseBulk} className="mt-2 text-xs px-3 py-1 rounded bg-slate-700 text-white hover:bg-slate-600">
            Parse &amp; switch to rows
          </button>
        </div>
      ) : (
        <div className="p-3">
          <div className="grid grid-cols-2 gap-x-2 mb-1">
            <span className="text-xs text-slate-500 font-medium">Key</span>
            <span className="text-xs text-slate-500 font-medium">Value</span>
          </div>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {entries.map((e, i) => (
              <div key={i} className="grid grid-cols-2 gap-x-2 items-center">
                <input
                  value={e.key}
                  onChange={ev => updateEntry(i, 'key', ev.target.value)}
                  placeholder="key"
                  className="border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400"
                />
                <div className="flex gap-1 items-center">
                  <input
                    value={e.value}
                    onChange={ev => updateEntry(i, 'value', ev.target.value)}
                    placeholder="value"
                    className="border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400 flex-1"
                  />
                  <button onClick={() => removeRow(i)} className="text-slate-300 hover:text-red-400 text-sm shrink-0">×</button>
                </div>
              </div>
            ))}
          </div>
          <button onClick={addRow} className="mt-2 text-xs text-blue-600 hover:text-blue-800">+ Add row</button>
        </div>
      )}

      <div className="flex justify-end gap-2 px-3 pb-3">
        <button onClick={onCancel} className="text-xs px-3 py-1 rounded border border-slate-300 hover:bg-slate-50">Cancel</button>
        <button onClick={handleSave} className="text-xs px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700">
          {table ? 'Update Table' : 'Add Table'}
        </button>
      </div>
    </div>
  )
}

export default function LookupStore(): React.ReactElement {
  const { lookupTables, addLookupTable, updateLookupTable, removeLookupTable } = useAppStore()
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-slate-50 shrink-0">
        <span className="text-xs text-slate-500">
          {lookupTables.length} table{lookupTables.length !== 1 ? 's' : ''}
        </span>
        <button
          onClick={() => { setShowForm(true); setEditingId(null) }}
          className="text-xs px-2.5 py-1 rounded bg-blue-600 text-white hover:bg-blue-700"
        >
          + Add Table
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {showForm && !editingId && (
          <TableEditor
            onSave={t => { addLookupTable(t); setShowForm(false) }}
            onCancel={() => setShowForm(false)}
          />
        )}

        {lookupTables.length === 0 && !showForm ? (
          <div className="text-xs text-slate-400 text-center py-6">
            No lookup tables yet — add tables to use in transformations
          </div>
        ) : (
          lookupTables.map(table => {
            const isEditing = editingId === table.id
            const isExpanded = expandedId === table.id

            if (isEditing) {
              return (
                <TableEditor
                  key={table.id}
                  table={table}
                  onSave={t => { updateLookupTable(table.id, t); setEditingId(null) }}
                  onCancel={() => setEditingId(null)}
                />
              )
            }

            return (
              <div key={table.id} className="border border-slate-200 rounded-lg overflow-hidden">
                <div
                  className="flex items-center gap-2 px-3 py-2 bg-slate-50 cursor-pointer hover:bg-slate-100"
                  onClick={() => setExpandedId(isExpanded ? null : table.id)}
                >
                  <span className="text-slate-400 text-xs">{isExpanded ? '▼' : '▶'}</span>
                  <span className="text-sm font-medium text-slate-700 flex-1">{table.name}</span>
                  <span className="text-xs text-slate-400">{table.entries.length} entries</span>
                  <button
                    onClick={e => { e.stopPropagation(); setEditingId(table.id) }}
                    className="text-xs text-slate-400 hover:text-slate-700 px-1"
                  >
                    Edit
                  </button>
                  <button
                    onClick={e => { e.stopPropagation(); if (confirm(`Delete table "${table.name}"?`)) removeLookupTable(table.id) }}
                    className="text-xs text-slate-400 hover:text-red-500 px-1"
                  >
                    ×
                  </button>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200">
                    <div className="grid grid-cols-2 gap-x-0 text-xs font-medium text-slate-500 bg-slate-50 px-3 py-1 border-b border-slate-200">
                      <span>Key</span>
                      <span>Value</span>
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      {table.entries.length === 0 ? (
                        <div className="text-xs text-slate-400 text-center py-3">No entries</div>
                      ) : (
                        table.entries.map((e, i) => (
                          <div key={i} className={`grid grid-cols-2 px-3 py-1 text-xs font-mono ${i % 2 === 0 ? '' : 'bg-slate-50'}`}>
                            <span className="text-slate-600 truncate">{e.key}</span>
                            <span className="text-slate-800 truncate">{e.value}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
