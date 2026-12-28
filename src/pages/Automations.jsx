import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  BellRing,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  KeyRound,
  Layers,
  LayoutGrid,
  Mail,
  MessageSquare,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Webhook,
  Workflow,
  X,
  Zap,
} from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { getAuthToken, workflowService } from '../services'
import { Badge, Button, DemoTag, Field, Segmented, Select, Switch } from '../components/ui'

const NODE_W = 228
const NODE_H = 88
const SNAP_RADIUS = 56

const GROQ_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'qwen/qwen3-32b',
  'openai/gpt-oss-120b',
]

const PALETTE = [
  {
    group: 'Triggers',
    category: 'trigger',
    items: [
      {
        type: 'github_push',
        label: 'GitHub Push',
        sub: 'Branch: main',
        icon: GitCommitHorizontal,
        configLabel: 'Watch branch',
        configDefault: 'main',
        apiSpec: {
          kind: 'github',
          systemLabel: 'Tusk GitHub OAuth',
          customLabel: 'Custom PAT',
          keyLabel: 'GitHub Personal Access Token',
          keyPlaceholder: 'ghp_xxxxxxxxxxxx',
          endpointLabel: 'Repository override (optional)',
          endpointPlaceholder: 'owner/repo',
        },
      },
      {
        type: 'pr_merged',
        label: 'PR Merged',
        sub: 'Base: main',
        icon: GitPullRequest,
        configLabel: 'Target branch',
        configDefault: 'main',
        apiSpec: {
          kind: 'github',
          systemLabel: 'Tusk GitHub OAuth',
          customLabel: 'Custom PAT',
          keyLabel: 'GitHub Personal Access Token',
          keyPlaceholder: 'ghp_xxxxxxxxxxxx',
          endpointLabel: 'Repository override (optional)',
          endpointPlaceholder: 'owner/repo',
        },
      },
      { type: 'task_changed', label: 'Task Updated', sub: 'Status changed', icon: CheckCircle2, configLabel: 'When status is', configDefault: 'In review' },
      { type: 'client_msg', label: 'Client Message', sub: 'Portal chat', icon: MessageSquare, configLabel: 'Source', configDefault: 'Client portal' },
      { type: 'schedule', label: 'Schedule / Cron', sub: 'Fridays 5:00 PM', icon: Clock3, configLabel: 'Schedule', configDefault: 'Every Friday 17:00' },
    ],
  },
  {
    group: 'Logic & AI',
    category: 'logic',
    items: [
      { type: 'if_condition', label: 'IF Condition', sub: 'Filter flow', icon: GitBranch, configLabel: 'Condition', configDefault: 'priority == "High"' },
      {
        type: 'ai_analyze',
        label: 'Groq AI Analyze',
        sub: 'llama-3.3-70b',
        icon: Sparkles,
        configLabel: 'AI instruction',
        configDefault: 'Match commits to open tasks & summarize',
        apiSpec: {
          kind: 'ai',
          systemLabel: 'Tusk System AI',
          customLabel: 'Custom AI API',
          providers: ['Groq', 'OpenAI', 'OpenRouter', 'Anthropic', 'Custom OpenAI-compatible'],
          defaultModel: 'llama-3.3-70b-versatile',
          keyLabel: 'API Key',
          keyPlaceholder: 'gsk_... or sk-...',
          endpointLabel: 'API Base URL (optional)',
          endpointPlaceholder: 'https://api.groq.com/openai/v1/chat/completions',
        },
      },
      { type: 'delay', label: 'Wait / Delay', sub: 'Wait 15 mins', icon: Clock3, configLabel: 'Delay duration', configDefault: '15 minutes' },
    ],
  },
  {
    group: 'Actions',
    category: 'action',
    items: [
      { type: 'complete_task', label: 'Complete Tasks', sub: 'Set → Completed', icon: CheckCircle2, configLabel: 'Target status', configDefault: 'Completed' },
      { type: 'client_update', label: 'Client Update', sub: 'Save draft', icon: FileText, configLabel: 'Delivery mode', configDefault: 'Save draft' },
      {
        type: 'send_email',
        label: 'Send Email',
        sub: 'Client / Team',
        icon: Mail,
        configLabel: 'Recipient',
        configDefault: 'Project client email',
        apiSpec: {
          kind: 'mail',
          systemLabel: 'Tusk System Mailer',
          customLabel: 'Custom Email API',
          providers: ['Resend', 'SendGrid', 'Postmark', 'Custom SMTP'],
          keyLabel: 'Provider API Key',
          keyPlaceholder: 're_... or SG....',
          endpointLabel: 'From address',
          endpointPlaceholder: 'updates@yourdomain.com',
        },
      },
      { type: 'post_chat', label: 'Post in Chat', sub: 'Project thread', icon: Send, configLabel: 'Message template', configDefault: 'Shipped new updates on {{branch}}' },
      { type: 'team_alert', label: 'Team Alert', sub: 'In-app ping', icon: BellRing, configLabel: 'Alert priority', configDefault: 'Normal' },
      {
        type: 'http_webhook',
        label: 'Discord / Slack',
        sub: 'POST webhook',
        icon: Webhook,
        configLabel: 'Webhook URL',
        configDefault: 'https://hooks.slack.com/...',
        apiSpec: {
          kind: 'webhook',
          systemLabel: 'Public Webhook',
          customLabel: 'Custom Auth Key',
          providers: ['Discord', 'Slack', 'Custom HTTP POST'],
          keyLabel: 'Authorization / Bearer Token',
          keyPlaceholder: 'Bearer xoxb-...',
          endpointLabel: 'Custom header name',
          endpointPlaceholder: 'Authorization',
        },
      },
    ],
  },
]

const NODE_DEFS = Object.fromEntries(
  PALETTE.flatMap((g) => g.items.map((item) => [item.type, { ...item, category: g.category }])),
)

const INITIAL_WORKFLOWS = [
  {
    id: 'wf-github-autopilot',
    name: 'GitHub Push → Client Update',
    description: 'Analyze new pushes with Groq AI, check off finished tasks, and draft + email the client update.',
    projectId: 'all',
    enabled: true,
    nodes: [
      { id: 'n1', type: 'github_push', label: 'GitHub Push', sub: 'Branch: main', x: 64, y: 150, config: 'main' },
      { id: 'n2', type: 'ai_analyze', label: 'Groq AI Analyze', sub: 'Match commits & files', x: 364, y: 150, config: 'Match commits to open tasks & summarize' },
      { id: 'n3', type: 'complete_task', label: 'Complete Tasks', sub: 'Set → Completed', x: 668, y: 74, config: 'Completed' },
      { id: 'n4', type: 'client_update', label: 'Client Update', sub: 'Save draft', x: 668, y: 230, config: 'Save draft' },
      { id: 'n5', type: 'send_email', label: 'Send Email', sub: 'Notify client', x: 968, y: 230, config: 'Project client email' },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n2', to: 'n3' },
      { id: 'e3', from: 'n2', to: 'n4' },
      { id: 'e4', from: 'n4', to: 'n5' },
    ],
  },
  {
    id: 'wf-client-triage',
    name: 'Client Message → Task Triage',
    description: 'Extract action items from client portal messages and ping the team if urgent.',
    projectId: 'all',
    enabled: true,
    nodes: [
      { id: 'n1', type: 'client_msg', label: 'Client Message', sub: 'Portal chat', x: 64, y: 150, config: 'Client portal' },
      { id: 'n2', type: 'ai_analyze', label: 'Groq AI Analyze', sub: 'Extract action items', x: 364, y: 150, config: 'Extract tasks & urgency from client message' },
      { id: 'n3', type: 'if_condition', label: 'IF Condition', sub: 'Urgent request?', x: 668, y: 150, config: 'urgency == "high"' },
      { id: 'n4', type: 'team_alert', label: 'Team Alert', sub: 'Ping developer', x: 968, y: 74, config: 'High' },
      { id: 'n5', type: 'http_webhook', label: 'Discord / Slack', sub: 'POST #client-alerts', x: 968, y: 230, config: 'https://discord.com/api/webhooks/...' },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n2', to: 'n3' },
      { id: 'e3', from: 'n3', to: 'n4' },
      { id: 'e4', from: 'n3', to: 'n5' },
    ],
  },
  {
    id: 'wf-friday-digest',
    name: 'Friday Weekly Client Digest',
    description: 'Summarize the week’s commits and tasks every Friday at 5 PM and send a client recap.',
    projectId: 'all',
    enabled: false,
    nodes: [
      { id: 'n1', type: 'schedule', label: 'Schedule / Cron', sub: 'Fridays 5:00 PM', x: 72, y: 150, config: 'Every Friday 17:00' },
      { id: 'n2', type: 'ai_analyze', label: 'Groq AI Analyze', sub: 'Summarize week', x: 372, y: 150, config: 'Summarize completed tasks & commits from last 7 days' },
      { id: 'n3', type: 'client_update', label: 'Client Update', sub: 'Auto-publish', x: 672, y: 150, config: 'Auto-publish' },
      { id: 'n4', type: 'send_email', label: 'Send Email', sub: 'Weekly report', x: 972, y: 150, config: 'Project client email' },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n2', to: 'n3' },
      { id: 'e3', from: 'n3', to: 'n4' },
    ],
  },
]

function clampZoom(v) {
  return Math.round(Math.min(1.5, Math.max(0.45, v)) * 100) / 100
}

function wirePath(x1, y1, x2, y2) {
  const dx = Math.max(58, Math.abs(x2 - x1) * 0.46)
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

function createNodeFromType(type, x, y) {
  const def = NODE_DEFS[type] || NODE_DEFS.github_push
  return {
    id: `n-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    type: def.type,
    label: def.label,
    sub: def.sub,
    x: Math.round(x / 8) * 8,
    y: Math.round(y / 8) * 8,
    config: def.configDefault || '',
    apiMode: 'system',
    apiProvider: def.apiSpec?.providers?.[0] || '',
    apiModel: def.apiSpec?.defaultModel || '',
    apiEndpoint: '',
    apiKey: '',
  }
}

/* ---------- Mini Graph Preview rendered inside each Automation Card ---------- */
function MiniWorkflowPreview({ nodes, edges }) {
  if (!nodes.length) {
    return (
      <div className="wf-mini wf-mini--empty">
        <Workflow size={18} aria-hidden="true" />
        <span>Empty canvas — click to add nodes</span>
      </div>
    )
  }

  const minX = Math.min(...nodes.map((n) => n.x)) - 24
  const minY = Math.min(...nodes.map((n) => n.y)) - 24
  const maxX = Math.max(...nodes.map((n) => n.x + NODE_W)) + 24
  const maxY = Math.max(...nodes.map((n) => n.y + NODE_H)) + 24
  const vbW = Math.max(540, maxX - minX)
  const vbH = Math.max(220, maxY - minY)
  const map = new Map(nodes.map((n) => [n.id, n]))

  return (
    <div className="wf-mini" aria-hidden="true">
      <svg className="wf-mini__svg" viewBox={`${minX} ${minY} ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet">
        {edges.map((e) => {
          const a = map.get(e.from)
          const b = map.get(e.to)
          if (!a || !b) return null
          return (
            <path
              key={e.id}
              d={wirePath(a.x + NODE_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2)}
              className="wf-mini__wire"
            />
          )
        })}
        {nodes.map((n) => {
          const cat = NODE_DEFS[n.type]?.category || 'action'
          return (
            <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
              <rect width={NODE_W} height={NODE_H} rx="16" className={`wf-mini__node wf-mini__node--${cat}`} />
              <rect width={NODE_W} height="8" rx="4" className={`wf-mini__bar wf-mini__bar--${cat}`} />
              <text x="18" y="42" className="wf-mini__label">
                {n.label.slice(0, 20)}
              </text>
              <text x="18" y="64" className="wf-mini__sub">
                {(n.sub || n.config || '').slice(0, 24)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/* ---------- Full-Screen Visual Workflow Studio (Portal over Tusk shell) ---------- */
function WorkflowStudioModal({ workflow, projects, session, mailStatus, isLiveBackend, onSave, onRunLive, onClose, toast }) {
  const [name, setName] = useState(workflow.name)
  const [enabled, setEnabled] = useState(workflow.enabled)
  const [projectId, setProjectId] = useState(workflow.projectId || 'all')
  const [nodes, setNodes] = useState(() => workflow.nodes.map((n) => ({ ...n })))
  const [edges, setEdges] = useState(() => workflow.edges.map((e) => ({ ...e })))
  const [selectedNodeId, setSelectedNodeId] = useState(() => workflow.nodes[0]?.id || null)
  const [selectedEdgeId, setSelectedEdgeId] = useState(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState(null)
  const [showApiKey, setShowApiKey] = useState(false)

  const [zoom, setZoom] = useState(0.94)
  const [pan, setPan] = useState({ x: 36, y: 48 })
  const [isPanning, setIsPanning] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)

  // Wire drawing with bidirectional magnetic snap:
  // { anchorId, direction: 'out' | 'in', startClientX, startClientY, moved, toX, toY, snapNodeId }
  const [draftWire, setDraftWire] = useState(null)
  const [simState, setSimState] = useState({ running: false, activeIds: [], doneIds: [] })

  const stageRef = useRef(null)
  const panRef = useRef(null)
  const dragNodeRef = useRef(null)
  const draftWireRef = useRef(null)
  const simTimersRef = useRef([])

  const setDraftWireSync = useCallback((next) => {
    draftWireRef.current = typeof next === 'function' ? next(draftWireRef.current) : next
    setDraftWire(draftWireRef.current)
  }, [])

  const clearSimTimers = useCallback(() => {
    for (const t of simTimersRef.current) clearTimeout(t)
    simTimersRef.current = []
  }, [])

  useEffect(() => () => clearSimTimers(), [clearSimTimers])

  // Lock background scroll while full-screen studio is open
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const clientToCanvas = useCallback(
    (clientX, clientY) => {
      const rect = stageRef.current?.getBoundingClientRect()
      if (!rect) return { x: 140, y: 140 }
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      }
    },
    [pan.x, pan.y, zoom],
  )

  // Find closest valid target port point for strict point-to-point magnetic snap
  const findSnapTarget = useCallback(
    (anchorId, direction, cx, cy) => {
      let bestId = null
      let bestDist = SNAP_RADIUS
      for (const n of nodes) {
        if (n.id === anchorId) continue
        const def = NODE_DEFS[n.type]
        if (direction === 'out' && def?.category === 'trigger') continue
        const portX = direction === 'out' ? n.x : n.x + NODE_W
        const portY = n.y + NODE_H / 2
        const dist = Math.hypot(cx - portX, cy - portY)
        if (dist <= bestDist) {
          bestDist = dist
          bestId = n.id
        }
      }
      return bestId
    },
    [nodes],
  )

  useEffect(() => {
    const el = stageRef.current
    if (!el) return undefined
    const onWheel = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      setZoom((z) => clampZoom(z + (event.deltaY < 0 ? 0.06 : -0.06)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      const tag = event.target?.tagName?.toLowerCase()
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select'
      if (event.key === 'Escape') {
        if (draftWireRef.current) {
          setDraftWireSync(null)
        }
        return
      }
      if (typing) return
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedEdgeId) {
          setEdges((cur) => cur.filter((e) => e.id !== selectedEdgeId))
          setSelectedEdgeId(null)
        } else if (selectedNodeId) {
          setNodes((cur) => cur.filter((n) => n.id !== selectedNodeId))
          setEdges((cur) => cur.filter((e) => e.from !== selectedNodeId && e.to !== selectedNodeId))
          setSelectedNodeId(null)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedEdgeId, selectedNodeId, setDraftWireSync])

  const connectNodes = useCallback(
    (fromId, toId) => {
      if (!fromId || !toId || fromId === toId) return
      const targetDef = NODE_DEFS[nodes.find((n) => n.id === toId)?.type]
      if (targetDef?.category === 'trigger') return
      const exists = edges.some((e) => e.from === fromId && e.to === toId)
      if (exists) return
      setEdges((cur) => [...cur, { id: `e-${Date.now()}-${Math.random().toString(16).slice(2, 5)}`, from: fromId, to: toId }])
      toast('Connected', 'success')
    },
    [edges, nodes, toast],
  )

  const onPaletteDragStart = (event, type) => {
    event.dataTransfer.setData('application/tusk-node', type)
    event.dataTransfer.effectAllowed = 'copy'
  }

  const onCanvasDragOver = (event) => {
    if (!event.dataTransfer.types.includes('application/tusk-node')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    if (!isDragOver) setIsDragOver(true)
  }

  const onCanvasDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setIsDragOver(false)
  }

  const onCanvasDrop = (event) => {
    event.preventDefault()
    setIsDragOver(false)
    const type = event.dataTransfer.getData('application/tusk-node')
    if (!type || !NODE_DEFS[type]) return
    const pt = clientToCanvas(event.clientX, event.clientY)
    const created = createNodeFromType(type, pt.x - NODE_W / 2, pt.y - NODE_H / 2)
    setNodes((cur) => [...cur, created])
    setSelectedNodeId(created.id)
    setSelectedEdgeId(null)
  }

  const addNodeFromClick = (type) => {
    const offset = (nodes.length % 5) * 32
    const created = createNodeFromType(type, 120 + offset, 110 + offset)
    setNodes((cur) => [...cur, created])
    setSelectedNodeId(created.id)
    setSelectedEdgeId(null)
  }

  const onStagePointerDown = (event) => {
    if (event.button !== 0) return
    if (event.target.closest('.wf-node, .wf-edge-del, button, input, select')) return
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
    setDraftWireSync(null)
    panRef.current = { startX: event.clientX - pan.x, startY: event.clientY - pan.y }
    setIsPanning(true)
  }

  const onNodePointerDown = (event, node) => {
    if (event.button !== 0) return
    if (event.target.closest('.wf-port, button')) return
    event.stopPropagation()
    setSelectedNodeId(node.id)
    setSelectedEdgeId(null)
    const pt = clientToCanvas(event.clientX, event.clientY)
    dragNodeRef.current = {
      id: node.id,
      offsetX: pt.x - node.x,
      offsetY: pt.y - node.y,
    }
  }

  const onPortPointerDown = (event, node, direction) => {
    event.stopPropagation()
    event.preventDefault()

    // Click-to-connect: clicking a compatible target point completes an active wire
    const activeWire = draftWireRef.current
    if (activeWire && activeWire.anchorId !== node.id) {
      if (activeWire.direction === 'out' && direction === 'in') {
        connectNodes(activeWire.anchorId, node.id)
        setDraftWireSync(null)
        return
      }
      if (activeWire.direction === 'in' && direction === 'out') {
        connectNodes(node.id, activeWire.anchorId)
        setDraftWireSync(null)
        return
      }
    }

    setSelectedNodeId(node.id)
    setSelectedEdgeId(null)
    const pt = clientToCanvas(event.clientX, event.clientY)

    // Grabbing an already-connected input point unplugs its wire so you can re-plug it into another card's point
    if (direction === 'in') {
      const existingIn = edges.find((e) => e.to === node.id)
      if (existingIn) {
        setEdges((cur) => cur.filter((e) => e.id !== existingIn.id))
        setDraftWireSync({
          anchorId: existingIn.from,
          direction: 'out',
          startClientX: event.clientX,
          startClientY: event.clientY,
          moved: true,
          toX: pt.x,
          toY: pt.y,
          snapNodeId: null,
        })
        return
      }
    }

    setDraftWireSync({
      anchorId: node.id,
      direction,
      startClientX: event.clientX,
      startClientY: event.clientY,
      moved: false,
      toX: pt.x,
      toY: pt.y,
      snapNodeId: null,
    })
  }

  // Global window pointer listeners keep node dragging & wire grabbing smooth even on fast pointer movement
  useEffect(() => {
    const onMove = (event) => {
      const wire = draftWireRef.current
      if (wire) {
        const pt = clientToCanvas(event.clientX, event.clientY)
        const moved = wire.moved || Math.hypot(event.clientX - wire.startClientX, event.clientY - wire.startClientY) > 6
        const snapNodeId = findSnapTarget(wire.anchorId, wire.direction, pt.x, pt.y)
        setDraftWireSync({ ...wire, moved, toX: pt.x, toY: pt.y, snapNodeId })
        return
      }
      if (dragNodeRef.current) {
        const { id, offsetX, offsetY } = dragNodeRef.current
        const pt = clientToCanvas(event.clientX, event.clientY)
        const nextX = Math.round((pt.x - offsetX) / 8) * 8
        const nextY = Math.round((pt.y - offsetY) / 8) * 8
        setNodes((cur) => cur.map((n) => (n.id === id ? { ...n, x: nextX, y: nextY } : n)))
        return
      }
      if (panRef.current) {
        setPan({
          x: event.clientX - panRef.current.startX,
          y: event.clientY - panRef.current.startY,
        })
      }
    }

    const onUp = () => {
      const wire = draftWireRef.current
      if (wire) {
        if (wire.snapNodeId) {
          if (wire.direction === 'out') connectNodes(wire.anchorId, wire.snapNodeId)
          else connectNodes(wire.snapNodeId, wire.anchorId)
          setDraftWireSync(null)
        } else if (wire.moved) {
          // Released after dragging into empty space -> cancel draft wire
          setDraftWireSync(null)
        }
        // If not moved (simple click on port), stay in click-to-connect mode!
      }
      panRef.current = null
      dragNodeRef.current = null
      setIsPanning(false)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [clientToCanvas, connectNodes, findSnapTarget, setDraftWireSync])

  const autoLayout = () => {
    if (!nodes.length) return
    const incomingCount = new Map(nodes.map((n) => [n.id, 0]))
    for (const e of edges) {
      if (incomingCount.has(e.to)) incomingCount.set(e.to, incomingCount.get(e.to) + 1)
    }
    const depth = new Map()
    const queue = nodes.filter((n) => incomingCount.get(n.id) === 0).map((n) => n.id)
    for (const id of queue) depth.set(id, 0)
    while (queue.length) {
      const id = queue.shift()
      const d = depth.get(id) ?? 0
      for (const e of edges) {
        if (e.from === id) {
          const nextD = Math.max(depth.get(e.to) ?? 0, d + 1)
          depth.set(e.to, nextD)
          queue.push(e.to)
        }
      }
    }
    const cols = new Map()
    for (const n of nodes) {
      const col = depth.get(n.id) ?? 0
      if (!cols.has(col)) cols.set(col, [])
      cols.get(col).push(n.id)
    }
    const pos = new Map()
    for (const [col, ids] of cols.entries()) {
      const startY = Math.max(56, 210 - ((ids.length - 1) * 140) / 2)
      ids.forEach((id, idx) => {
        pos.set(id, { x: 64 + col * 304, y: Math.round(startY + idx * 140) })
      })
    }
    setNodes((cur) => cur.map((n) => (pos.has(n.id) ? { ...n, ...pos.get(n.id) } : n)))
    setPan({ x: 36, y: 48 })
    setZoom(0.94)
  }

  const runPreviewSimulation = async () => {
    if (!nodes.length) {
      toast('Add a node first', 'neutral', 'Drag a trigger and an action onto the canvas.')
      return
    }
    if (isLiveBackend && onRunLive) {
      setSimState({ running: true, activeIds: nodes.map((n) => n.id), doneIds: [] })
      try {
        const draft = {
          ...workflow,
          name: name.trim() || 'Untitled workflow',
          enabled,
          projectId,
          nodes,
          edges,
        }
        const run = await onRunLive(draft)
        const doneIds = (run?.steps || []).filter((s) => s.status === 'completed').map((s) => s.nodeId)
        setSimState({ running: false, activeIds: [], doneIds })
        if (run?.status === 'failed') {
          toast('Workflow run failed', 'error', run.error || run.summary)
        } else {
          toast('Workflow executed', 'success', run?.summary || `Executed ${doneIds.length} steps.`)
        }
      } catch (err) {
        setSimState({ running: false, activeIds: [], doneIds: [] })
        toast('Workflow run failed', 'error', err.message)
      }
      return
    }
    clearSimTimers()
    const hasIn = new Set(edges.map((e) => e.to))
    const roots = nodes.filter((n) => !hasIn.has(n.id)).map((n) => n.id)
    const startIds = roots.length ? roots : [nodes[0].id]
    const visited = new Set()
    const waves = []
    let frontier = startIds
    while (frontier.length) {
      const clean = frontier.filter((id) => !visited.has(id))
      if (!clean.length) break
      clean.forEach((id) => visited.add(id))
      waves.push(clean)
      const next = []
      for (const id of clean) {
        for (const e of edges) {
          if (e.from === id && !visited.has(e.to)) next.push(e.to)
        }
      }
      frontier = next
    }

    setSimState({ running: true, activeIds: [], doneIds: [] })
    const done = []
    waves.forEach((wave, index) => {
      const tStart = setTimeout(() => {
        setSimState({ running: true, activeIds: wave, doneIds: [...done] })
      }, index * 520)
      const tDone = setTimeout(() => {
        done.push(...wave)
        const isLast = index === waves.length - 1
        setSimState({ running: !isLast, activeIds: [], doneIds: [...done] })
        if (isLast) {
          toast('Test flow complete (UI preview)', 'success', `Executed ${done.length} node${done.length === 1 ? '' : 's'}.`)
        }
      }, index * 520 + 420)
      simTimersRef.current.push(tStart, tDone)
    })
  }

  const handleSaveAndExit = async () => {
    await onSave({
      ...workflow,
      name: name.trim() || 'Untitled workflow',
      enabled,
      projectId,
      nodes,
      edges,
    })
    onClose()
  }

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) || null : null
  const selectedDef = selectedNode ? NODE_DEFS[selectedNode.type] : null
  const draftAnchorNode = draftWire ? nodeMap.get(draftWire.anchorId) : null
  const snapTargetNode = draftWire?.snapNodeId ? nodeMap.get(draftWire.snapNodeId) : null

  const updateSelectedNode = (patch) => {
    if (!selectedNodeId) return
    setNodes((cur) => cur.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)))
  }

  const duplicateSelectedNode = () => {
    if (!selectedNode) return
    const copy = {
      ...selectedNode,
      id: `n-${Date.now()}-${Math.random().toString(16).slice(2, 5)}`,
      x: selectedNode.x + 36,
      y: selectedNode.y + 36,
    }
    setNodes((cur) => [...cur, copy])
    setSelectedNodeId(copy.id)
  }

  const deleteSelectedNode = () => {
    if (!selectedNodeId) return
    setNodes((cur) => cur.filter((n) => n.id !== selectedNodeId))
    setEdges((cur) => cur.filter((e) => e.from !== selectedNodeId && e.to !== selectedNodeId))
    setSelectedNodeId(null)
  }

  const deleteEdge = (edgeId) => {
    setEdges((cur) => cur.filter((e) => e.id !== edgeId))
    if (selectedEdgeId === edgeId) setSelectedEdgeId(null)
    if (hoveredEdgeId === edgeId) setHoveredEdgeId(null)
  }

  const projectOptions = useMemo(
    () => [{ value: 'all', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name }))],
    [projects],
  )

  return createPortal(
    <div className="wf-fullscreen-shell" role="dialog" aria-modal="true" aria-label="Workflow studio">
      <header className="wf-topbar">
        <div className="wf-topbar__left">
          <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={handleSaveAndExit}>
            Automations
          </Button>
          <span className="wf-topbar__sep" aria-hidden="true" />
          <input
            className="wf-title-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Workflow name"
          />
          {isLiveBackend ? <Badge tone="blue">Live engine</Badge> : <DemoTag>UI Preview</DemoTag>}
          <Badge tone={enabled ? 'green' : 'gray'} dot>
            {enabled ? 'Active' : 'Paused'}
          </Badge>
        </div>

        <div className="wf-topbar__right">
          <Select
            aria-label="Project scope"
            value={projectId}
            onChange={setProjectId}
            options={projectOptions}
          />
          <Switch checked={enabled} onChange={setEnabled} label={enabled ? 'Active' : 'Paused'} />
          <Button
            variant="secondary"
            size="sm"
            icon={Play}
            onClick={runPreviewSimulation}
            disabled={simState.running}
          >
            {simState.running ? 'Running…' : isLiveBackend ? 'Run now' : 'Test flow'}
          </Button>
          <Button variant="primary" size="sm" icon={Check} onClick={handleSaveAndExit}>
            Save &amp; close
          </Button>
        </div>
      </header>

      <div className="wf-studio">
        {/* Single Left Sidebar: Draggable Node Palette */}
        <aside className="wf-palette" aria-label="Node palette">
          <div className="wf-palette__head">
            <span className="wf-palette__title">Nodes</span>
            <span className="wf-palette__hint">Drag or click</span>
          </div>
          <div className="wf-palette__scroll">
            {PALETTE.map((group) => (
              <div className="wf-palette__group" key={group.group}>
                <p className="wf-palette__group-label">{group.group}</p>
                <div className="wf-palette__items">
                  {group.items.map((item) => {
                    const Icon = item.icon
                    return (
                      <div
                        key={item.type}
                        className={`wf-palette-item wf-palette-item--${group.category}`}
                        draggable
                        onDragStart={(e) => onPaletteDragStart(e, item.type)}
                        onClick={() => addNodeFromClick(item.type)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            addNodeFromClick(item.type)
                          }
                        }}
                        title={`Drag onto canvas or click to add ${item.label}`}
                      >
                        <span className={`wf-node__icon wf-node__icon--${group.category}`}>
                          <Icon size={14} aria-hidden="true" />
                        </span>
                        <span className="wf-palette-item__text">
                          <span className="wf-palette-item__name">{item.label}</span>
                          <span className="wf-palette-item__sub">{item.sub}</span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Center Dot-Grid Canvas */}
        <div
          ref={stageRef}
          className={`wf-canvas-viewport ${isPanning ? 'is-panning' : ''} ${isDragOver ? 'is-drag-over' : ''} ${draftWire ? 'is-wiring' : ''}`}
          onDragOver={onCanvasDragOver}
          onDragLeave={onCanvasDragLeave}
          onDrop={onCanvasDrop}
          onPointerDown={onStagePointerDown}
          style={{
            backgroundPosition: `${pan.x}px ${pan.y}px`,
            backgroundSize: `${22 * zoom}px ${22 * zoom}px`,
          }}
        >
          <div
            className="wf-world"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          >
            {/* SVG Edges Layer (1:1 infinite pixel coordinates via overflow: visible) */}
            <svg className="wf-svg" width="1" height="1">
              <defs>
                <marker id="wf-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--text-tertiary)" />
                </marker>
                <marker id="wf-arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--blue)" />
                </marker>
                <marker id="wf-arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--green)" />
                </marker>
              </defs>

              {edges.map((edge) => {
                const a = nodeMap.get(edge.from)
                const b = nodeMap.get(edge.to)
                if (!a || !b) return null
                const x1 = a.x + NODE_W
                const y1 = a.y + NODE_H / 2
                const x2 = b.x - 6
                const y2 = b.y + NODE_H / 2
                const d = wirePath(x1, y1, x2, y2)
                const selected = selectedEdgeId === edge.id
                const hovered = hoveredEdgeId === edge.id
                const animated = simState.activeIds.includes(edge.to)
                const done = simState.doneIds.includes(edge.from) && simState.doneIds.includes(edge.to)
                const markerId =
                  animated || selected || hovered ? 'wf-arrow-blue' : done ? 'wf-arrow-green' : 'wf-arrow-muted'
                return (
                  <g
                    key={edge.id}
                    className={`wf-edge-group ${selected ? 'is-selected' : ''} ${hovered ? 'is-hovered' : ''} ${animated ? 'is-running' : ''} ${done ? 'is-done' : ''}`}
                    onMouseEnter={() => setHoveredEdgeId(edge.id)}
                    onMouseLeave={() => setHoveredEdgeId((cur) => (cur === edge.id ? null : cur))}
                  >
                    <path
                      d={d}
                      className="wf-wire-hit"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedEdgeId(selected ? null : edge.id)
                        setSelectedNodeId(null)
                      }}
                    />
                    <path d={d} className="wf-wire" markerEnd={`url(#${markerId})`} />
                  </g>
                )
              })}
            </svg>

            {/* Hover / Selected Edge Midpoint Disconnect Button */}
            {edges.map((edge) => {
              if (selectedEdgeId !== edge.id && hoveredEdgeId !== edge.id) return null
              const a = nodeMap.get(edge.from)
              const b = nodeMap.get(edge.to)
              if (!a || !b) return null
              const mx = (a.x + NODE_W + b.x) / 2
              const my = (a.y + b.y) / 2 + NODE_H / 2
              return (
                <button
                  key={`del-${edge.id}`}
                  type="button"
                  className="wf-edge-del"
                  style={{ left: mx, top: my }}
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() => setHoveredEdgeId((cur) => (cur === edge.id ? null : cur))}
                  onClick={(e) => {
                    e.stopPropagation()
                    deleteEdge(edge.id)
                  }}
                  title="Disconnect wire"
                  aria-label="Disconnect wire"
                >
                  <X size={12} />
                </button>
              )
            })}

            {/* Nodes Layer */}
            {nodes.map((node) => {
              const def = NODE_DEFS[node.type] || NODE_DEFS.github_push
              const Icon = def.icon
              const selected = selectedNodeId === node.id
              const isRunning = simState.activeIds.includes(node.id)
              const isDone = simState.doneIds.includes(node.id)
              const isTrigger = def.category === 'trigger'
              const isSnapTarget = draftWire?.snapNodeId === node.id
              const isValidInTarget = Boolean(
                draftWire && draftWire.direction === 'out' && draftWire.anchorId !== node.id && !isTrigger,
              )
              const isValidOutTarget = Boolean(
                draftWire && draftWire.direction === 'in' && draftWire.anchorId !== node.id,
              )
              const isWiringAnchor = draftWire?.anchorId === node.id
              const hasIncoming = edges.some((e) => e.to === node.id)
              const hasOutgoing = edges.some((e) => e.from === node.id)

              return (
                <div
                  key={node.id}
                  className={`wf-node wf-node--${def.category} ${selected ? 'is-selected' : ''} ${isRunning ? 'is-running' : ''} ${isDone ? 'is-done' : ''} ${isSnapTarget ? 'is-snap-target' : ''}`}
                  style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                >
                  {/* Input Port (left) — grab to drag backwards OR drop a wire here */}
                  {!isTrigger ? (
                    <span
                      className={`wf-port wf-port--in ${hasIncoming ? 'is-connected' : ''} ${isValidInTarget ? 'is-available' : ''} ${isSnapTarget && draftWire?.direction === 'out' ? 'is-snapped' : ''} ${isWiringAnchor && draftWire?.direction === 'in' ? 'is-active' : ''}`}
                      onPointerDown={(e) => onPortPointerDown(e, node, 'in')}
                      title="Grab & drag to connect, or drop a wire here"
                    />
                  ) : null}

                  <div className="wf-node__head">
                    <span className={`wf-node__icon wf-node__icon--${def.category}`}>
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="wf-node__cat">{def.category}</span>
                    {node.apiMode === 'custom' && def.apiSpec ? (
                      <span className="wf-node__api-tag" title="Uses custom API key">
                        <KeyRound size={10} aria-hidden="true" /> Custom
                      </span>
                    ) : null}
                    {isDone ? (
                      <span className="wf-node__status" title="Executed in test flow">
                        <CheckCircle2 size={13} />
                      </span>
                    ) : null}
                  </div>
                  <p className="wf-node__title">{node.label}</p>
                  <p className="wf-node__sub">{node.sub || node.config}</p>

                  {/* Output Point (right) — grab & drag directly to another card's left point */}
                  <span
                    className={`wf-port wf-port--out ${hasOutgoing ? 'is-connected' : ''} ${isValidOutTarget ? 'is-available' : ''} ${isSnapTarget && draftWire?.direction === 'in' ? 'is-snapped' : ''} ${isWiringAnchor && draftWire?.direction === 'out' ? 'is-active' : ''}`}
                    onPointerDown={(e) => onPortPointerDown(e, node, 'out')}
                    title="Grab this point and drag to another card's point to connect"
                  />
                </div>
              )
            })}

            {/* Live Dragging Line Overlay — always renders ABOVE cards in 1:1 canvas coordinates */}
            {draftWire && draftAnchorNode ? (() => {
              const startX =
                draftWire.direction === 'out'
                  ? draftAnchorNode.x + NODE_W
                  : snapTargetNode
                    ? snapTargetNode.x + NODE_W
                    : draftWire.toX
              const startY =
                draftWire.direction === 'out'
                  ? draftAnchorNode.y + NODE_H / 2
                  : snapTargetNode
                    ? snapTargetNode.y + NODE_H / 2
                    : draftWire.toY
              const endX =
                draftWire.direction === 'out'
                  ? snapTargetNode
                    ? snapTargetNode.x - 6
                    : draftWire.toX
                  : draftAnchorNode.x - 6
              const endY =
                draftWire.direction === 'out'
                  ? snapTargetNode
                    ? snapTargetNode.y + NODE_H / 2
                    : draftWire.toY
                  : draftAnchorNode.y + NODE_H / 2
              const tipX = draftWire.direction === 'out' ? endX : startX
              const tipY = draftWire.direction === 'out' ? endY : startY
              return (
                <svg className="wf-svg wf-svg--top" width="1" height="1">
                  <path
                    d={wirePath(startX, startY, endX, endY)}
                    className={`wf-wire wf-wire--draft ${snapTargetNode ? 'is-snapped' : ''}`}
                    markerEnd={`url(#${snapTargetNode ? 'wf-arrow-green' : 'wf-arrow-blue'})`}
                  />
                  <circle
                    cx={tipX}
                    cy={tipY}
                    r={snapTargetNode ? 7.5 : 6}
                    className={`wf-plug-dot ${snapTargetNode ? 'is-snapped' : ''}`}
                  />
                </svg>
              )
            })() : null}
          </div>

          {nodes.length === 0 ? (
            <div className="wf-empty-hint">
              <Workflow size={26} aria-hidden="true" />
              <p>Drag a <strong>Trigger</strong> node from the left sidebar onto the canvas to start building.</p>
            </div>
          ) : null}

          <div className="wf-controls" role="toolbar" aria-label="Canvas controls">
            <button type="button" onClick={() => setZoom((z) => clampZoom(z - 0.1))} title="Zoom out" aria-label="Zoom out">
              <Minus size={14} />
            </button>
            <span className="wf-controls__zoom mono">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => clampZoom(z + 0.1))} title="Zoom in" aria-label="Zoom in">
              <Plus size={14} />
            </button>
            <span className="wf-controls__sep" aria-hidden="true" />
            <button type="button" onClick={autoLayout} title="Auto-align nodes" aria-label="Auto-align nodes">
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                setPan({ x: 36, y: 48 })
                setZoom(0.94)
              }}
              title="Reset view"
              aria-label="Reset view"
            >
              <RotateCcw size={14} />
            </button>
          </div>

          <div className="wf-tip">
            Grab a card’s point and drag to another card’s point to connect · Grab a plugged-in left point to unplug/re-plug
          </div>
        </div>

        {/* Right Node Inspector */}
        <aside className="wf-inspector" aria-label="Node inspector">
          {selectedNode && selectedDef ? (
            <div className="wf-inspector__body">
              <div className="wf-inspector__head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`wf-node__icon wf-node__icon--${selectedDef.category}`}>
                    <selectedDef.icon size={15} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="wf-inspector__title">{selectedDef.label}</h3>
                    <p className="wf-inspector__cat">{selectedDef.category} node</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSelectedNodeId(null)}
                  aria-label="Close inspector"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="stack" style={{ gap: 12 }}>
                <Field label="Node label" htmlFor="wf-node-label">
                  <input
                    id="wf-node-label"
                    className="input"
                    value={selectedNode.label}
                    onChange={(e) => updateSelectedNode({ label: e.target.value })}
                  />
                </Field>

                <Field label={selectedDef.configLabel || 'Configuration'} htmlFor="wf-node-config">
                  <input
                    id="wf-node-config"
                    className="input input--mono"
                    value={selectedNode.config || ''}
                    onChange={(e) => updateSelectedNode({ config: e.target.value, sub: e.target.value })}
                  />
                </Field>

                <Field label="Subtitle preview" htmlFor="wf-node-sub">
                  <input
                    id="wf-node-sub"
                    className="input"
                    value={selectedNode.sub || ''}
                    onChange={(e) => updateSelectedNode({ sub: e.target.value })}
                  />
                </Field>

                {selectedDef.apiSpec ? (
                  <div className="wf-api-box">
                    <div className="wf-api-box__head">
                      <span className="wf-palette__group-label" style={{ margin: 0, padding: 0 }}>
                        <KeyRound size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
                        API Connection
                      </span>
                      <Badge tone={(selectedNode.apiMode || 'system') === 'custom' ? 'purple' : 'blue'}>
                        {(selectedNode.apiMode || 'system') === 'custom' ? 'Custom API' : 'System API'}
                      </Badge>
                    </div>

                    <Segmented
                      label="API source"
                      value={selectedNode.apiMode || 'system'}
                      onChange={(mode) => {
                        setShowApiKey(false)
                        updateSelectedNode({ apiMode: mode })
                      }}
                      options={[
                        { value: 'system', label: 'System API' },
                        { value: 'custom', label: 'Custom API' },
                      ]}
                    />

                    {(selectedNode.apiMode || 'system') === 'system' ? (
                      <div className="wf-api-system">
                        <p className="wf-api-system__title">{selectedDef.apiSpec.systemLabel}</p>
                        <p className="wf-api-system__desc">
                          {selectedDef.apiSpec.kind === 'ai'
                            ? session?.groqKeyConfigured
                              ? 'Uses your saved Groq API key from Settings (unlimited).'
                              : 'Uses Tusk’s built-in Groq AI key (or your Settings key once added).'
                            : selectedDef.apiSpec.kind === 'mail'
                              ? mailStatus?.configured
                                ? `Uses Tusk’s connected ${mailStatus.provider.toUpperCase()} mailer automatically.`
                                : 'Uses Tusk’s backend mailer (configure Resend/SMTP in backend/.env).'
                              : selectedDef.apiSpec.kind === 'github'
                                ? 'Uses your connected GitHub OAuth account from Tusk.'
                                : 'Sends a standard JSON POST with no extra auth header.'}
                        </p>
                        {selectedDef.apiSpec.kind === 'ai' ? (
                          <Field label="Model" htmlFor="wf-node-sys-model">
                            <Select
                              id="wf-node-sys-model"
                              value={selectedNode.apiModel || selectedDef.apiSpec.defaultModel || GROQ_MODELS[0]}
                              onChange={(apiModel) => updateSelectedNode({ apiModel, sub: apiModel })}
                              options={GROQ_MODELS.map((m) => ({ value: m, label: m }))}
                            />
                          </Field>
                        ) : null}
                      </div>
                    ) : (
                      <div className="stack" style={{ gap: 10 }}>
                        {selectedDef.apiSpec.providers?.length ? (
                          <Field label="Provider" htmlFor="wf-node-provider">
                            <Select
                              id="wf-node-provider"
                              value={selectedNode.apiProvider || selectedDef.apiSpec.providers[0]}
                              onChange={(apiProvider) => updateSelectedNode({ apiProvider })}
                              options={selectedDef.apiSpec.providers.map((p) => ({ value: p, label: p }))}
                            />
                          </Field>
                        ) : null}

                        {selectedDef.apiSpec.kind === 'ai' ? (
                          <Field label="Model ID" htmlFor="wf-node-custom-model">
                            <input
                              id="wf-node-custom-model"
                              className="input input--mono"
                              value={selectedNode.apiModel || ''}
                              onChange={(e) => updateSelectedNode({ apiModel: e.target.value, sub: e.target.value || selectedDef.sub })}
                              placeholder="e.g. gpt-4o-mini or llama-3.3-70b-versatile"
                            />
                          </Field>
                        ) : null}

                        <Field label={selectedDef.apiSpec.keyLabel || 'API Key'} htmlFor="wf-node-apikey">
                          <div style={{ display: 'flex', gap: 6 }}>
                            <input
                              id="wf-node-apikey"
                              type={showApiKey ? 'text' : 'password'}
                              className="input input--mono"
                              style={{ flex: 1, minWidth: 0 }}
                              value={selectedNode.apiKey || ''}
                              onChange={(e) => updateSelectedNode({ apiKey: e.target.value })}
                              placeholder={
                                selectedNode.hasApiKey
                                  ? 'Saved securely (enter new key to replace)'
                                  : selectedDef.apiSpec.keyPlaceholder || 'Enter API key…'
                              }
                              autoComplete="off"
                            />
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setShowApiKey((v) => !v)}
                              aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                              title={showApiKey ? 'Hide key' : 'Show key'}
                            >
                              {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                          </div>
                        </Field>

                        <Field label={selectedDef.apiSpec.endpointLabel || 'Endpoint URL'} htmlFor="wf-node-endpoint">
                          <input
                            id="wf-node-endpoint"
                            className="input input--mono"
                            value={selectedNode.apiEndpoint || ''}
                            onChange={(e) => updateSelectedNode({ apiEndpoint: e.target.value })}
                            placeholder={selectedDef.apiSpec.endpointPlaceholder || ''}
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                ) : null}

                <div className="wf-inspector__conns">
                  <p className="wf-palette__group-label">Connections</p>
                  {edges.filter((e) => e.from === selectedNode.id || e.to === selectedNode.id).length === 0 ? (
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                      Grab this card’s point and drag it to another card’s point to connect.
                    </p>
                  ) : (
                    <ul className="wf-conn-list">
                      {edges
                        .filter((e) => e.from === selectedNode.id || e.to === selectedNode.id)
                        .map((e) => {
                          const isOut = e.from === selectedNode.id
                          const other = nodeMap.get(isOut ? e.to : e.from)
                          return (
                            <li key={e.id} className="wf-conn-row">
                              <span>
                                <b>{isOut ? '→' : '←'}</b> {other?.label || 'Node'}
                              </span>
                              <button type="button" className="link-btn" onClick={() => deleteEdge(e.id)}>
                                Unlink
                              </button>
                            </li>
                          )
                        })}
                    </ul>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--separator)' }}>
                  <Button variant="secondary" size="sm" icon={Copy} onClick={duplicateSelectedNode} style={{ flex: 1 }}>
                    Duplicate
                  </Button>
                  <Button variant="ghost-danger" size="sm" icon={Trash2} onClick={deleteSelectedNode}>
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="wf-inspector__empty">
              <Sparkles size={20} aria-hidden="true" />
              <p className="wf-inspector__empty-title">Select a node</p>
              <p className="wf-inspector__empty-desc">
                Click any node on the canvas to configure it, drag from a right dot to snap-connect wires, or click <strong>+</strong> on a node to chain a new step.
              </p>
              <div className="wf-inspector__stats">
                <div><span>Nodes</span><b>{nodes.length}</b></div>
                <div><span>Connections</span><b>{edges.length}</b></div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>,
    document.body,
  )
}

/* ---------- Main Automations Dashboard (Live Backend + Offline Preview) ---------- */
export function Automations() {
  const { projects, session, mailStatus, toast } = useApp()
  const { navigate } = useRouter()
  const isLiveBackend = Boolean(getAuthToken())
  const [workflows, setWorkflows] = useState(() => (isLiveBackend ? [] : INITIAL_WORKFLOWS))
  const [loading, setLoading] = useState(isLiveBackend)
  const [editingId, setEditingId] = useState(null)
  const [scopeFilter, setScopeFilter] = useState('all')

  useEffect(() => {
    if (!isLiveBackend) {
      setWorkflows(INITIAL_WORKFLOWS)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    workflowService
      .list()
      .then((res) => {
        if (!cancelled) setWorkflows(Array.isArray(res?.workflows) ? res.workflows : [])
      })
      .catch((err) => {
        if (!cancelled) toast('Could not load workflows', 'error', err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isLiveBackend, toast])

  const projectOptions = useMemo(
    () => [{ value: 'all', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name }))],
    [projects],
  )

  const projectNameFor = (pid) => {
    if (!pid || pid === 'all') return 'All projects'
    return projects.find((p) => p.id === pid)?.name || 'Project'
  }

  const visibleWorkflows = useMemo(
    () =>
      scopeFilter === 'all'
        ? workflows
        : workflows.filter((wf) => wf.projectId === 'all' || wf.projectId === scopeFilter),
    [workflows, scopeFilter],
  )

  const editingWorkflow = editingId ? workflows.find((w) => w.id === editingId) || null : null

  const createWorkflow = async (template = null) => {
    const payload = template
      ? {
          name: template.name,
          description: template.description,
          projectId: scopeFilter,
          enabled: false,
          nodes: template.nodes.map((n) => ({ ...n })),
          edges: template.edges.map((e) => ({ ...e })),
        }
      : {
          name: 'New workflow',
          description: 'Custom visual automation workflow.',
          projectId: scopeFilter,
          enabled: false,
          nodes: [
            { id: `n-${Date.now()}-1`, type: 'github_push', label: 'GitHub Push', sub: 'Branch: main', x: 96, y: 160, config: 'main' },
          ],
          edges: [],
        }

    if (!isLiveBackend) {
      const fresh = { ...payload, id: `wf-${Date.now()}` }
      setWorkflows((cur) => [fresh, ...cur])
      setEditingId(fresh.id)
      return
    }

    try {
      const res = await workflowService.create(payload)
      if (res?.workflow) {
        setWorkflows((cur) => [res.workflow, ...cur])
        setEditingId(res.workflow.id)
      }
    } catch (err) {
      toast('Could not create workflow', 'error', err.message)
    }
  }

  const saveWorkflow = async (updated) => {
    if (!isLiveBackend) {
      setWorkflows((cur) => cur.map((w) => (w.id === updated.id ? updated : w)))
      toast('Workflow updated (UI preview)', 'success', updated.name)
      return updated
    }
    try {
      const res = await workflowService.update(updated.id, {
        name: updated.name,
        description: updated.description,
        enabled: updated.enabled,
        projectId: updated.projectId,
        nodes: updated.nodes,
        edges: updated.edges,
      })
      if (res?.workflow) {
        setWorkflows((cur) => cur.map((w) => (w.id === res.workflow.id ? res.workflow : w)))
        toast('Workflow saved', 'success', res.workflow.name)
        return res.workflow
      }
    } catch (err) {
      toast('Could not save workflow', 'error', err.message)
    }
    return updated
  }

  const runWorkflowLive = async (draft) => {
    const saved = await saveWorkflow(draft)
    const res = await workflowService.run(saved.id, {
      projectId: saved.projectId,
      skipDelays: true,
    })
    if (res?.workflow) {
      setWorkflows((cur) => cur.map((w) => (w.id === res.workflow.id ? res.workflow : w)))
    }
    return res?.run
  }

  const toggleWorkflow = async (id) => {
    const target = workflows.find((w) => w.id === id)
    if (!target) return
    const nextEnabled = !target.enabled
    setWorkflows((cur) => cur.map((w) => (w.id === id ? { ...w, enabled: nextEnabled } : w)))
    if (!isLiveBackend) return
    try {
      const res = await workflowService.update(id, { enabled: nextEnabled })
      if (res?.workflow) {
        setWorkflows((cur) => cur.map((w) => (w.id === id ? res.workflow : w)))
      }
    } catch (err) {
      setWorkflows((cur) => cur.map((w) => (w.id === id ? { ...w, enabled: target.enabled } : w)))
      toast('Could not update workflow', 'error', err.message)
    }
  }

  const duplicateWorkflow = async (wf) => {
    const payload = {
      name: `${wf.name} (copy)`,
      description: wf.description,
      projectId: wf.projectId,
      enabled: false,
      nodes: wf.nodes.map((n) => ({ ...n })),
      edges: wf.edges.map((e) => ({ ...e })),
    }
    if (!isLiveBackend) {
      const copy = { ...payload, id: `wf-${Date.now()}` }
      setWorkflows((cur) => [copy, ...cur])
      toast('Workflow duplicated', 'success', copy.name)
      return
    }
    try {
      const res = await workflowService.create(payload)
      if (res?.workflow) {
        setWorkflows((cur) => [res.workflow, ...cur])
        toast('Workflow duplicated', 'success', res.workflow.name)
      }
    } catch (err) {
      toast('Could not duplicate workflow', 'error', err.message)
    }
  }

  const deleteWorkflow = async (wf) => {
    if (!isLiveBackend) {
      setWorkflows((cur) => cur.filter((w) => w.id !== wf.id))
      toast('Workflow removed', 'neutral', wf.name)
      return
    }
    try {
      await workflowService.remove(wf.id)
      setWorkflows((cur) => cur.filter((w) => w.id !== wf.id))
      toast('Workflow deleted', 'neutral', wf.name)
    } catch (err) {
      toast('Could not delete workflow', 'error', err.message)
    }
  }

  const activeCount = workflows.filter((w) => w.enabled).length
  const totalNodes = workflows.reduce((sum, w) => sum + w.nodes.length, 0)
  const totalEdges = workflows.reduce((sum, w) => sum + w.edges.length, 0)

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Workflows</p>
          <h1 className="page-title">Automations</h1>
          <p className="page-head__desc">
            Preview your visual workflows below. Click any workflow or <strong>New automation</strong> to open the full-screen canvas.
          </p>
        </div>
        <div className="page-head__actions">
          {isLiveBackend ? <Badge tone="green" dot>Live engine</Badge> : <DemoTag>UI Preview</DemoTag>}
          <Select
            aria-label="Filter by project"
            value={scopeFilter}
            onChange={setScopeFilter}
            options={projectOptions}
          />
          <Button variant="primary" icon={Plus} onClick={() => createWorkflow()}>
            New automation
          </Button>
        </div>
      </header>

      <div className="stat-grid">
        <div className="stat stat--green">
          <div className="stat__top"><span className="stat__icon"><Zap size={16} aria-hidden="true" /></span></div>
          <p className="stat__value">{activeCount}</p>
          <p className="stat__label">Active workflows</p>
          <p className="stat__note">{workflows.length} total</p>
        </div>
        <div className="stat stat--blue">
          <div className="stat__top"><span className="stat__icon"><Workflow size={16} aria-hidden="true" /></span></div>
          <p className="stat__value">{totalNodes}</p>
          <p className="stat__label">Configured nodes</p>
          <p className="stat__note">Triggers, logic &amp; actions</p>
        </div>
        <div className="stat stat--purple">
          <div className="stat__top"><span className="stat__icon"><GitBranch size={16} aria-hidden="true" /></span></div>
          <p className="stat__value">{totalEdges}</p>
          <p className="stat__label">Connections</p>
          <p className="stat__note">Active wire links</p>
        </div>
        <div className="stat stat--orange">
          <div className="stat__top"><span className="stat__icon"><Sparkles size={16} aria-hidden="true" /></span></div>
          <p className="stat__value">14</p>
          <p className="stat__label">Available blocks</p>
          <p className="stat__note">Ready in studio</p>
        </div>
      </div>

      {projects.length > 0 ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-bar" style={{ margin: 0 }}>
            <div>
              <h2 className="card__title" style={{ margin: 0 }}>Live Project Autopilot &amp; Watchdogs</h2>
              <p className="card__desc" style={{ margin: '2px 0 0' }}>
                Jump straight into a project’s live GitHub push autopilot, weekly digest, or overdue watchdog settings.
              </p>
            </div>
            <Badge tone="green" dot>Live backend</Badge>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {projects.map((p) => (
              <Button
                key={p.id}
                variant="secondary"
                size="sm"
                icon={Zap}
                onClick={() => navigate(`/projects/${p.id}/autopilot`)}
              >
                {p.name}{p.repo?.connected ? ' · GitHub linked' : ''}
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {isLiveBackend && !loading && workflows.length === 0 ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-bar" style={{ margin: 0 }}>
            <div>
              <h2 className="card__title" style={{ margin: 0 }}>Start from a workflow template</h2>
              <p className="card__desc" style={{ margin: '2px 0 0' }}>
                Pick a starter workflow to save to your workspace and customize in the studio.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {INITIAL_WORKFLOWS.map((tpl) => (
              <Button key={tpl.id} variant="secondary" size="sm" icon={Plus} onClick={() => createWorkflow(tpl)}>
                {tpl.name}
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      <div className="wf-cards-grid">
        {visibleWorkflows.map((wf) => (
          <article className={`card card--flush wf-card ${wf.enabled ? '' : 'is-paused'}`} key={wf.id}>
            <button
              type="button"
              className="wf-card__preview-btn"
              onClick={() => setEditingId(wf.id)}
              aria-label={`Open ${wf.name} in full-screen studio`}
            >
              <MiniWorkflowPreview nodes={wf.nodes} edges={wf.edges} />
              <span className="wf-card__preview-pill">
                <Edit3 size={12} aria-hidden="true" /> Open full-screen editor
              </span>
            </button>

            <div className="wf-card__body">
              <div className="wf-card__top">
                <div>
                  <h2 className="wf-card__title">{wf.name}</h2>
                  <p className="wf-card__desc">{wf.description}</p>
                </div>
                <Switch
                  checked={wf.enabled}
                  onChange={() => toggleWorkflow(wf.id)}
                  label={wf.enabled ? 'On' : 'Off'}
                />
              </div>

              <div className="wf-card__meta">
                <Badge tone={wf.enabled ? 'green' : 'gray'} dot>
                  {wf.enabled ? 'Active' : 'Paused'}
                </Badge>
                <Badge tone="blue">
                  <Layers size={11} aria-hidden="true" /> {projectNameFor(wf.projectId)}
                </Badge>
                <span className="muted" style={{ fontSize: 12 }}>
                  {wf.nodes.length} nodes · {wf.edges.length} wires
                  {wf.runCount ? ` · ${wf.runCount} run${wf.runCount === 1 ? '' : 's'}` : ''}
                </span>
              </div>

              <div className="wf-card__actions">
                <Button variant="primary" size="sm" icon={Edit3} onClick={() => setEditingId(wf.id)}>
                  Edit workflow
                </Button>
                <Button variant="ghost" size="sm" icon={Copy} onClick={() => duplicateWorkflow(wf)}>
                  Duplicate
                </Button>
                <Button variant="ghost-danger" size="sm" icon={Trash2} onClick={() => deleteWorkflow(wf)}>
                  Delete
                </Button>
              </div>
            </div>
          </article>
        ))}

        <button type="button" className="wf-card-add" onClick={() => createWorkflow()}>
          <span className="wf-card-add__icon"><Plus size={20} aria-hidden="true" /></span>
          <span className="wf-card-add__title">Create new automation</span>
          <span className="wf-card-add__desc">Launch the full-screen drag-and-drop canvas</span>
        </button>
      </div>

      {editingWorkflow ? (
        <WorkflowStudioModal
          key={editingWorkflow.id}
          workflow={editingWorkflow}
          projects={projects}
          session={session}
          mailStatus={mailStatus}
          isLiveBackend={isLiveBackend}
          onSave={saveWorkflow}
          onRunLive={runWorkflowLive}
          onClose={() => setEditingId(null)}
          toast={toast}
        />
      ) : null}
    </div>
  )
}
