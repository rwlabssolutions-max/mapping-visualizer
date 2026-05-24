import React, { useState } from 'react'
import type { LookupTable, LookupEntry } from '../../types'

interface Props {
  table?: LookupTable
  onSave: (table: LookupTable) => void
  onClose: () => void
}

export default function LookupTableModal({ table, onSave, onClose }: Props): React.ReactElement {
  const [name, setName] = useState(table?.name ?? '')
  const [entries, setEntries] = useState<LookupEntry[]>(
    table?.entries.length ? table.entries : [{ key: '', value: '' }]
  )
  const [bulkText, setBulkText] = useState('')
  const [mode, setMode] = useState<'rows' | 'bulk'>('rows')

  const updateEntry = (i: number, field: 'key' | 'value', val: string): void => {
    const next = [...entries]; next[i] = { ...next[i], [field]: val }; setEntries(next)
  }

  const parseBulk = (): void => {
    const parsed: LookupEntry[] = []
    for (const line of bulkText.split('\n')) {
      const t = line.trim(); if (!t) continue
      const sep = t.indexOf('\t') !== -1 ? t.indexOf('\t') : t.indexOf(',')
      if (sep === -1) continue
      parsed.push({ key: t.slice(0, sep).trim(), value: t.slice(sep + 1).trim() })
    }
    if (parsed.length) { setEntries(parsed); setMode('rows') }
  }

  const handleSave = (): void => {
    if (!name.trim()) { alert('Table name is required'); return }
    onSave({ id: table?.id ?? crypto.randomUUID(), name: name.trim(), entries: entries.filter(e => e.key.trim()) })
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl w-[480px] max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 shrink-0">
          <h2 className="font-semibold text-slate-800 text-sm">{table ? 'Edit Lookup Table' : 'Add Lookup Table'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-3">
            <label className="text-xs text-slate-500 font-medium block mb-1">Table name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. StatusMap"
              className="w-full border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-400" />
          </div>

          <div className="flex border border-slate-300 rounded overflow-hidden text-xs mb-3 w-fit">
            <button onClick={() => setMode('rows')} className={`px-3 py-1 ${mode === 'rows' ? 'bg-slate-700 text-white' : 'hover:bg-slate-50'}`}>Rows</button>
            <button onClick={() => setMode('bulk')} className={`px-3 py-1 ${mode === 'bulk' ? 'bg-slate-700 text-white' : 'hover:bg-slate-50'}`}>Bulk paste</button>
          </div>

          {mode === 'bulk' ? (
            <div>
              <p className="text-xs text-slate-400 mb-1">CSV or tab-separated (key, value per line)</p>
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)} rows={6}
                className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-blue-400 resize-none"
                placeholder={'active,ACTIVE\ninactive,INACTIVE'} />
              <button onClick={parseBulk} className="mt-2 text-xs px-3 py-1 rounded bg-slate-700 text-white hover:bg-slate-600">Parse &amp; switch to rows</button>
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-2 gap-x-2 mb-1 text-xs text-slate-500 font-medium"><span>Key</span><span>Value</span></div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {entries.map((e, i) => (
                  <div key={i} className="grid grid-cols-2 gap-x-2 items-center">
                    <input value={e.key} onChange={ev => updateEntry(i, 'key', ev.target.value)} placeholder="key"
                      className="border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400" />
                    <div className="flex gap-1 items-center">
                      <input value={e.value} onChange={ev => updateEntry(i, 'value', ev.target.value)} placeholder="value"
                        className="border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400 flex-1" />
                      <button onClick={() => setEntries(prev => prev.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-400 text-sm">×</button>
                    </div>
                  </div>
                ))}
              </div>
              <button onClick={() => setEntries(prev => [...prev, { key: '', value: '' }])} className="mt-2 text-xs text-blue-600 hover:text-blue-800">+ Add row</button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 shrink-0">
          <button onClick={onClose} className="text-sm px-4 py-1.5 rounded border border-slate-300 hover:bg-slate-50">Cancel</button>
          <button onClick={handleSave} className="text-sm px-4 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700">{table ? 'Update' : 'Add Table'}</button>
        </div>
      </div>
    </div>
  )
}
