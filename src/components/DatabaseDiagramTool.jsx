import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Copy, Database, KeyRound, Link2, Plus, Save, Trash2, X } from 'lucide-react'
import { useApp } from '../state/store'
import { getAuthToken, toolService } from '../services'
import { Button } from './ui'

const STORAGE_KEY = 'tusk-tools-db-diagram-v1'
const COL_TYPES = ['uuid', 'int', 'varchar', 'text', 'boolean', 'timestamp', 'jsonb', 'decimal']

const INITIAL_TABLES = [
  {
    id: 'tbl-users',
    name: 'users',
    x: 90,
    y: 90,
    columns: [
      { id: 'c1', name: 'id', type: 'uuid', pk: true, fk: false },
      { id: 'c2', name: 'email', type: 'varchar', pk: false, fk: false },
      { id: 'c3', name: 'created_at', type: 'timestamp', pk: false, fk: false },
    ],
  },
  {
    id: 'tbl-projects',
    name: 'projects',
    x: 440,
    y: 90,
    columns: [
      { id: 'c4', name: 'id', type: 'uuid', pk: true, fk: false },
      { id: 'c5', name: 'user_id', type: 'uuid', pk: false, fk: true },
      { id: 'c6', name: 'title', type: 'varchar', pk: false, fk: false },
    ],
  },
]

const INITIAL_RELATIONS = [
  { id: 'rel-1', fromTable: 'tbl-users', toTable: 'tbl-projects', label: '1:N' },
]

function buildSql(tables) {
  return tables
    .map((table) => {
      const safeName = (table.name || 'untitled').replace(/[^a-zA-Z0-9_]/g, '_')
      const lines = table.columns.map((col) => {
        const colName = (col.name || 'col').replace(/[^a-zA-Z0-9_]/g, '_')
        return `  ${colName} ${col.type.toUpperCase()}${col.pk ? ' PRIMARY KEY' : ''}`
      })
      return `CREATE TABLE ${safeName} (\n${lines.join(',\n')}\n);`
    })
    .join('\n\n')
}

export function DatabaseDiagramTool({ onBack }) {
  const { session, toast } = useApp()
  const stageRef = useRef(null)
  const hydratedRef = useRef(false)
  const [name, setName] = useState('Database Schema')
  const [tables, setTables] = useState(INITIAL_TABLES)
  const [relations, setRelations] = useState(INITIAL_RELATIONS)
  const [selectedId, setSelectedId] = useState('tbl-users')
  const [linkFrom, setLinkFrom] = useState(null)
  const [drag, setDrag] = useState(null)
  const [dbSynced, setDbSynced] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    const load = async () => {
      let hasLocal = false
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (parsed?.name) setName(parsed.name)
          if (Array.isArray(parsed?.tables) && parsed.tables.length) {
            setTables(parsed.tables)
            hasLocal = true
          }
          if (Array.isArray(parsed?.relations)) setRelations(parsed.relations)
          setDbSynced(Boolean(parsed?.dbSynced))
        }
      } catch { /* ignore */ }

      if (!hasLocal && getAuthToken() && session?.id) {
        try {
          const res = await toolService.getByUser(session.id, 'diagram')
          if (!alive) return
          const dbTables = res?.canvas?.data?.tables
          if (Array.isArray(dbTables) && dbTables.length) {
            const dbName = res.canvas.name || 'Database Schema'
            const dbRels = Array.isArray(res.canvas.data.relations) ? res.canvas.data.relations : []
            setName(dbName)
            setTables(dbTables)
            setRelations(dbRels)
            setDbSynced(true)
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: dbName, tables: dbTables, relations: dbRels, dbSynced: true }))
            } catch { /* ignore */ }
          }
        } catch { /* keep local defaults */ }
      }
      if (alive) hydratedRef.current = true
    }
    void load()
    return () => { alive = false }
  }, [session?.id])

  useEffect(() => {
    if (!hydratedRef.current) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, tables, relations, dbSynced }))
    } catch { /* ignore */ }
  }, [name, tables, relations, dbSynced])

  const addTable = () => {
    const id = `tbl-${Date.now()}`
    const offset = (tables.length % 5) * 44
    const next = {
      id,
      name: `table_${tables.length + 1}`,
      x: 120 + offset,
      y: 120 + offset,
      columns: [
        { id: `c-${Date.now()}-1`, name: 'id', type: 'uuid', pk: true, fk: false },
        { id: `c-${Date.now()}-2`, name: 'name', type: 'varchar', pk: false, fk: false },
      ],
    }
    setTables((cur) => [...cur, next])
    setSelectedId(id)
    setDbSynced(false)
  }

  const removeTable = (id) => {
    setTables((cur) => cur.filter((t) => t.id !== id))
    setRelations((cur) => cur.filter((r) => r.fromTable !== id && r.toTable !== id))
    if (selectedId === id) setSelectedId(null)
    if (linkFrom === id) setLinkFrom(null)
    setDbSynced(false)
  }

  const renameTable = (id, nextName) => {
    setTables((cur) => cur.map((t) => (t.id === id ? { ...t, name: nextName } : t)))
    setDbSynced(false)
  }

  const addColumn = (tableId) => {
    const col = { id: `c-${Date.now()}`, name: 'column', type: 'varchar', pk: false, fk: false }
    setTables((cur) => cur.map((t) => (t.id === tableId ? { ...t, columns: [...t.columns, col] } : t)))
    setDbSynced(false)
  }

  const updateColumn = (tableId, colId, patch) => {
    setTables((cur) =>
      cur.map((t) =>
        t.id === tableId
          ? { ...t, columns: t.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)) }
          : t,
      ),
    )
    setDbSynced(false)
  }

  const removeColumn = (tableId, colId) => {
    setTables((cur) =>
      cur.map((t) => (t.id === tableId ? { ...t, columns: t.columns.filter((c) => c.id !== colId) } : t)),
    )
    setDbSynced(false)
  }

  const handleTableClick = (tableId) => {
    if (linkFrom) {
      if (linkFrom !== tableId) {
        const exists = relations.some((r) => r.fromTable === linkFrom && r.toTable === tableId)
        if (!exists) {
          setRelations((cur) => [...cur, { id: `rel-${Date.now()}`, fromTable: linkFrom, toTable: tableId, label: '1:N' }])
          setDbSynced(false)
          toast('Relation linked', 'success')
        }
      }
      setLinkFrom(null)
      return
    }
    setSelectedId(tableId)
  }

  const startDrag = (event, table) => {
    if (['INPUT', 'SELECT', 'BUTTON'].includes(event.target.tagName)) return
    event.stopPropagation()
    setSelectedId(table.id)
    setDrag({
      id: table.id,
      startX: event.clientX,
      startY: event.clientY,
      origX: table.x,
      origY: table.y,
    })
  }

  const onPointerMove = (event) => {
    if (!drag) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    setTables((cur) =>
      cur.map((t) =>
        t.id === drag.id
          ? { ...t, x: Math.max(16, Math.round(drag.origX + dx)), y: Math.max(16, Math.round(drag.origY + dy)) }
          : t,
      ),
    )
  }

  const saveSchema = async () => {
    const cleanName = name.trim() || 'Database Schema'
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: cleanName, tables, relations, dbSynced: false }))
    } catch { /* ignore */ }

    if (tables.length === 0) {
      toast('Add a table first', 'error', 'Cannot save an empty database diagram.')
      return
    }
    if (!getAuthToken()) {
      toast('Saved locally', 'neutral', 'Sign in to sync your database diagram to the database.')
      return
    }

    setSaving(true)
    try {
      await toolService.save({ kind: 'diagram', name: cleanName, data: { tables, relations } })
      setDbSynced(true)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: cleanName, tables, relations, dbSynced: true }))
      } catch { /* ignore */ }
      toast('Saved to database', 'success', `${tables.length} tables · ${relations.length} relations synced.`)
    } catch {
      toast('Database save failed', 'error', 'Your draft is still safe in local storage.')
    } finally {
      setSaving(false)
    }
  }

  const copySql = () => {
    navigator.clipboard?.writeText(buildSql(tables))
    toast('SQL copied', 'success', 'CREATE TABLE statements copied to clipboard.')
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
            <Database size={13} aria-hidden="true" />
            Database Diagram
          </span>
          <input
            type="text"
            className="input tools-name-input"
            aria-label="Diagram name"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setDbSynced(false)
            }}
            maxLength={120}
          />
        </div>
        <div className="tools-fs-head__right">
          <span className={`tools-sync-pill ${dbSynced ? 'is-synced' : ''}`}>
            {dbSynced ? 'Synced to DB' : 'Saved locally'}
          </span>
          <Button variant="secondary" size="sm" icon={Plus} onClick={addTable}>Add table</Button>
          <Button
            variant={linkFrom ? 'primary' : 'secondary'}
            size="sm"
            icon={Link2}
            disabled={!selectedId && !linkFrom}
            onClick={() => setLinkFrom((cur) => (cur ? null : selectedId))}
          >
            {linkFrom ? 'Click target table…' : 'Link relation'}
          </Button>
          <Button variant="secondary" size="sm" icon={Copy} onClick={copySql}>Copy SQL</Button>
          <Button variant="primary" size="sm" icon={Save} disabled={saving} onClick={saveSchema}>
            {saving ? 'Saving…' : 'Save to DB'}
          </Button>
        </div>
      </header>

      <div
        ref={stageRef}
        className={`db-stage ${linkFrom ? 'is-linking' : ''}`}
        onPointerMove={onPointerMove}
        onPointerUp={() => { if (drag) { setDbSynced(false); setDrag(null) } }}
        onPointerLeave={() => { if (drag) { setDbSynced(false); setDrag(null) } }}
      >
        <svg className="db-stage__lines" aria-hidden="true">
          {relations.map((rel) => {
            const from = tables.find((t) => t.id === rel.fromTable)
            const to = tables.find((t) => t.id === rel.toTable)
            if (!from || !to) return null
            const x1 = from.x + 250
            const y1 = from.y + 44
            const x2 = to.x
            const y2 = to.y + 44
            const mx = (x1 + x2) / 2
            return (
              <g key={rel.id}>
                <path
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="var(--blue)"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                />
                <text x={mx} y={(y1 + y2) / 2 - 6} textAnchor="middle" className="db-rel-label">
                  {rel.label}
                </text>
              </g>
            )
          })}
        </svg>

        {tables.map((table) => {
          const isSelected = table.id === selectedId
          const isLinkSource = table.id === linkFrom
          return (
            <div
              key={table.id}
              className={`db-table ${isSelected ? 'is-selected' : ''} ${isLinkSource ? 'is-link-source' : ''}`}
              style={{ left: table.x, top: table.y }}
              onClick={() => handleTableClick(table.id)}
            >
              <div className="db-table__head" onPointerDown={(e) => startDrag(e, table)}>
                <Database size={13} aria-hidden="true" />
                <input
                  type="text"
                  className="db-table__name"
                  aria-label="Table name"
                  value={table.name}
                  onChange={(e) => renameTable(table.id, e.target.value)}
                />
                <button
                  type="button"
                  className="db-table__icon-btn"
                  aria-label={`Delete table ${table.name}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    removeTable(table.id)
                  }}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="db-table__cols">
                {table.columns.map((col) => (
                  <div key={col.id} className="db-col">
                    <button
                      type="button"
                      className={`db-col__key ${col.pk ? 'is-pk' : col.fk ? 'is-fk' : ''}`}
                      title="Toggle PK / FK"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (col.pk) updateColumn(table.id, col.id, { pk: false, fk: true })
                        else if (col.fk) updateColumn(table.id, col.id, { pk: false, fk: false })
                        else updateColumn(table.id, col.id, { pk: true, fk: false })
                      }}
                    >
                      {col.pk ? 'PK' : col.fk ? 'FK' : <KeyRound size={10} />}
                    </button>
                    <input
                      type="text"
                      className="db-col__name"
                      aria-label="Column name"
                      value={col.name}
                      onChange={(e) => updateColumn(table.id, col.id, { name: e.target.value })}
                    />
                    <select
                      className="db-col__type"
                      aria-label="Column type"
                      value={col.type}
                      onChange={(e) => updateColumn(table.id, col.id, { type: e.target.value })}
                    >
                      {COL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <button
                      type="button"
                      className="db-col__del"
                      aria-label="Remove column"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeColumn(table.id, col.id)
                      }}
                    >
                      <X size={11} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="db-table__add"
                onClick={(e) => {
                  e.stopPropagation()
                  addColumn(table.id)
                }}
              >
                <Plus size={12} aria-hidden="true" />
                Add column
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
