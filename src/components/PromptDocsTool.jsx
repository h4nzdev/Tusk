import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BookText, Check, Copy, FileText, Plus, Save, Sparkles, Trash2 } from 'lucide-react'
import { useApp } from '../state/store'
import { getAuthToken, toolService } from '../services'
import { Button } from './ui'

const STORAGE_KEY = 'tusk-tools-prompt-docs-v1'

const STARTER_ITEMS = [
  {
    id: 'tpl-feature',
    title: 'Feature Implementation Prompt',
    kind: 'prompt',
    tags: 'coding, feature',
    content: [
      'Implement {{feature}} in {{module}}.',
      '',
      'Requirements:',
      '- Keep changes minimal and consistent with existing codebase patterns.',
      '- Validate all user inputs and handle edge cases.',
      '',
      'Done when:',
      '- {{acceptance}}',
      '- Lint and build pass with no errors.',
    ].join('\n'),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tpl-bug',
    title: 'Bug Fix Prompt',
    kind: 'prompt',
    tags: 'debug, fix',
    content: [
      'Investigate and fix: {{issue}}.',
      '',
      'Repro steps:',
      '1. {{repro}}',
      '',
      'Constraints:',
      '- Fix the root cause once in shared code.',
      '- Add a focused regression test.',
    ].join('\n'),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'doc-notes',
    title: 'Workspace Notes',
    kind: 'doc',
    tags: 'docs',
    content: '# Project Notes\n\nKeep architecture decisions, API conventions, and reusable prompts here.',
    updatedAt: new Date().toISOString(),
  },
]

function extractVariables(text) {
  const seen = new Set()
  const out = []
  for (const match of String(text || '').matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)) {
    const key = match[1]
    if (!seen.has(key)) {
      seen.add(key)
      out.push(key)
    }
  }
  return out
}

function renderWithVariables(text, values) {
  return String(text || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, key) => {
    const val = values[key]
    return val && val.trim() ? val : full
  })
}

export function PromptDocsTool({ onBack }) {
  const { session, toast } = useApp()
  const hydratedRef = useRef(false)
  const [items, setItems] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        const list = Array.isArray(parsed) ? parsed : parsed?.items
        if (Array.isArray(list) && list.length) return list
      }
    } catch { /* ignore */ }
    return STARTER_ITEMS
  })
  const [dbSynced, setDbSynced] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        return Boolean(parsed && !Array.isArray(parsed) && parsed.dbSynced)
      }
    } catch { /* ignore */ }
    return false
  })
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState(() => items[0]?.id ?? null)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [varValues, setVarValues] = useState({})
  const [copied, setCopied] = useState(false)

  const active = items.find((item) => item.id === selectedId) ?? items[0] ?? null
  const variables = useMemo(() => extractVariables(active?.content), [active?.content])

  useEffect(() => {
    let alive = true
    const loadFromDbIfEmpty = async () => {
      const hasLocal = Boolean(localStorage.getItem(STORAGE_KEY))
      if (!hasLocal && getAuthToken() && session?.id) {
        try {
          const res = await toolService.getByUser(session.id, 'docs')
          if (!alive) return
          const dbItems = res?.canvas?.data?.items
          if (Array.isArray(dbItems) && dbItems.length) {
            setItems(dbItems)
            setSelectedId(dbItems[0].id)
            setDbSynced(true)
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: dbItems, dbSynced: true }))
            } catch { /* ignore */ }
          }
        } catch { /* keep starter items */ }
      }
      if (alive) hydratedRef.current = true
    }
    void loadFromDbIfEmpty()
    return () => { alive = false }
  }, [session?.id])

  useEffect(() => {
    if (!hydratedRef.current) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, dbSynced }))
    } catch { /* ignore */ }
  }, [items, dbSynced])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        String(item.tags || '').toLowerCase().includes(q)
      )
    })
  }, [items, filter, search])

  const saveToDatabase = async () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, dbSynced: false }))
    } catch { /* ignore */ }

    if (items.length === 0) {
      toast('Nothing to save', 'error', 'Add at least one doc or prompt template first.')
      return
    }
    if (!getAuthToken()) {
      toast('Saved locally', 'neutral', 'Sign in to sync your docs & prompts to the database.')
      return
    }

    setSaving(true)
    try {
      await toolService.save({ kind: 'docs', name: 'Docs & Prompts', data: { items } })
      setDbSynced(true)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, dbSynced: true }))
      } catch { /* ignore */ }
      toast('Saved to database', 'success', `${items.length} item${items.length === 1 ? '' : 's'} synced.`)
    } catch {
      toast('Database save failed', 'error', 'Your draft is still safe in local storage.')
    } finally {
      setSaving(false)
    }
  }

  const updateActive = (patch) => {
    if (!active) return
    setItems((cur) =>
      cur.map((item) =>
        item.id === active.id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
      ),
    )
    setDbSynced(false)
  }

  const createItem = (kind = 'prompt') => {
    const next = {
      id: `${kind}-${Date.now()}`,
      title: kind === 'prompt' ? 'Untitled Prompt Template' : 'Untitled Doc',
      kind,
      tags: '',
      content: kind === 'prompt' ? 'Describe the task for {{target}}:\n- ' : '# Heading\n\n',
      updatedAt: new Date().toISOString(),
    }
    const nextItems = [next, ...items]
    setItems(nextItems)
    setSelectedId(next.id)
    setVarValues({})
    setCopied(false)
    setDbSynced(false)
  }

  const deleteActive = () => {
    if (!active) return
    const nextItems = items.filter((item) => item.id !== active.id)
    setItems(nextItems)
    setSelectedId(nextItems[0]?.id ?? null)
    setVarValues({})
    setCopied(false)
    setDbSynced(false)
    toast('Deleted', 'neutral', active.title)
  }

  const copyContent = () => {
    if (!active) return
    const output = variables.length ? renderWithVariables(active.content, varValues) : active.content
    navigator.clipboard?.writeText(output)
    setCopied(true)
    toast('Copied to clipboard', 'success')
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="tools-fullscreen">
      <header className="tools-fs-head">
        <div className="tools-fs-head__left">
          <button type="button" className="tools-back" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" />
            All tools
          </button>
          <span className="tools-fs-badge">
            <BookText size={13} aria-hidden="true" />
            Docs & Prompt Templates
          </span>
        </div>
        <div className="tools-fs-head__right">
          <span className={`tools-sync-pill ${dbSynced ? 'is-synced' : ''}`}>
            {dbSynced ? 'Synced to DB' : 'Saved locally'}
          </span>
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => createItem('prompt')}>
            New prompt
          </Button>
          <Button variant="secondary" size="sm" icon={FileText} onClick={() => createItem('doc')}>
            New doc
          </Button>
          <Button variant="primary" size="sm" icon={Save} disabled={saving} onClick={saveToDatabase}>
            {saving ? 'Saving…' : 'Save to DB'}
          </Button>
        </div>
      </header>

      <div className="pdocs-layout">
        <aside className="pdocs-sidebar" aria-label="Docs and prompt templates">
          <input
            type="search"
            className="input"
            placeholder="Search docs & prompts…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="pdocs-filters" role="group" aria-label="Filter by type">
            {[
              { id: 'all', label: 'All' },
              { id: 'prompt', label: 'Prompts' },
              { id: 'doc', label: 'Docs' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`pdocs-filter ${filter === tab.id ? 'is-active' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="pdocs-list">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pdocs-item ${active?.id === item.id ? 'is-active' : ''}`}
                onClick={() => {
                  setSelectedId(item.id)
                  setVarValues({})
                  setCopied(false)
                }}
              >
                <span className="pdocs-item__top">
                  <span className="pdocs-item__title">{item.title || 'Untitled'}</span>
                  <span className={`pdocs-kind pdocs-kind--${item.kind}`}>
                    {item.kind === 'prompt' ? 'Prompt' : 'Doc'}
                  </span>
                </span>
                <span className="pdocs-item__preview">{item.content.replace(/\s+/g, ' ').slice(0, 72)}</span>
              </button>
            ))}
            {filtered.length === 0 ? (
              <p className="muted" style={{ fontSize: 12.5, padding: '10px 4px' }}>No matching items.</p>
            ) : null}
          </div>
        </aside>

        <main className="pdocs-editor">
          {active ? (
            <>
              <div className="pdocs-editor__head">
                <input
                  type="text"
                  className="input pdocs-title-input"
                  aria-label="Document title"
                  value={active.title}
                  onChange={(e) => updateActive({ title: e.target.value })}
                  placeholder="Template or doc title"
                />
                <select
                  className="input pdocs-kind-select"
                  aria-label="Type"
                  value={active.kind}
                  onChange={(e) => updateActive({ kind: e.target.value })}
                >
                  <option value="prompt">Prompt template</option>
                  <option value="doc">Doc</option>
                </select>
                <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copyContent}>
                  {copied ? 'Copied' : variables.length ? 'Copy filled' : 'Copy'}
                </Button>
                <Button variant="ghost-danger" size="sm" icon={Trash2} onClick={deleteActive}>
                  Delete
                </Button>
              </div>

              <input
                type="text"
                className="input pdocs-tags-input"
                aria-label="Tags"
                value={active.tags || ''}
                onChange={(e) => updateActive({ tags: e.target.value })}
                placeholder="Tags (comma-separated, e.g. feature, backend, review)"
              />

              {variables.length > 0 ? (
                <div className="pdocs-vars">
                  <span className="pdocs-vars__label">
                    <Sparkles size={12} aria-hidden="true" />
                    Template variables (fill before copying):
                  </span>
                  <div className="pdocs-vars__grid">
                    {variables.map((key) => (
                      <label key={key} className="pdocs-var">
                        <span>{`{{${key}}}`}</span>
                        <input
                          type="text"
                          className="input"
                          value={varValues[key] || ''}
                          onChange={(e) => setVarValues((cur) => ({ ...cur, [key]: e.target.value }))}
                          placeholder={`Value for ${key}`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              <textarea
                className="input input--textarea pdocs-textarea"
                aria-label="Content"
                value={active.content}
                onChange={(e) => updateActive({ content: e.target.value })}
                placeholder="Write your doc or prompt template here… Use {{variable}} for quick fill-in placeholders."
              />
            </>
          ) : (
            <div className="pdocs-empty">
              <p className="muted">No doc or prompt template selected.</p>
              <Button variant="primary" size="sm" icon={Plus} onClick={() => createItem('prompt')}>
                Create prompt template
              </Button>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
