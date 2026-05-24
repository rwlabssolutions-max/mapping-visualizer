import type { FlatDocument, FieldValue } from '../types'

function flattenObject(obj: unknown, prefix = ''): FlatDocument {
  const result: FlatDocument = {}

  if (obj === null || obj === undefined) return result

  if (Array.isArray(obj)) {
    obj.forEach((item, i) => {
      const key = prefix ? `${prefix}.${i}` : String(i)
      if (item !== null && typeof item === 'object') {
        Object.assign(result, flattenObject(item, key))
      } else {
        result[key] = item as FieldValue
      }
    })
    return result
  }

  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const key = prefix ? `${prefix}.${k}` : k
      if (v !== null && typeof v === 'object') {
        Object.assign(result, flattenObject(v, key))
      } else {
        result[key] = v as FieldValue
      }
    }
    return result
  }

  if (prefix) result[prefix] = obj as FieldValue
  return result
}

function parseJSON(text: string): FlatDocument | null {
  try {
    const parsed = JSON.parse(text)
    return flattenObject(parsed)
  } catch {
    return null
  }
}

function parseFlatKeyValue(text: string): FlatDocument {
  const result: FlatDocument = {}
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)

  for (const line of lines) {
    if (line.startsWith('#') || line.startsWith('//')) continue

    let key: string
    let rawValue: string

    const eqIdx = line.indexOf('=')
    const colonIdx = line.indexOf(':')

    if (eqIdx !== -1 && (colonIdx === -1 || eqIdx < colonIdx)) {
      key = line.slice(0, eqIdx).trim()
      rawValue = line.slice(eqIdx + 1).trim()
    } else if (colonIdx !== -1) {
      key = line.slice(0, colonIdx).trim()
      rawValue = line.slice(colonIdx + 1).trim()
    } else {
      continue
    }

    if (!key) continue

    if (rawValue === 'true') {
      result[key] = true
    } else if (rawValue === 'false') {
      result[key] = false
    } else if (rawValue === 'null' || rawValue === '') {
      result[key] = null
    } else if (!isNaN(Number(rawValue)) && rawValue !== '') {
      result[key] = Number(rawValue)
    } else {
      result[key] = rawValue.replace(/^["']|["']$/g, '')
    }
  }

  return result
}

export function parseDocument(text: string): FlatDocument {
  const trimmed = text.trim()
  if (!trimmed) return {}

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const json = parseJSON(trimmed)
    if (json !== null) return json
  }

  return parseFlatKeyValue(trimmed)
}

export function formatFieldValue(value: FieldValue | undefined): string {
  if (value === undefined || value === null) return 'null'
  if (typeof value === 'string') return `"${value}"`
  return String(value)
}
