import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  FileText,
  ListChecks,
  Lock,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { mapApiMessage, mapApiProject, mapApiTask, mapApiUpdate, useApp } from '../state/store'
import { assistantService, clientService, createTuskSocket, getAuthToken, githubService } from '../services'
import { getClientPasscode, saveClientPasscode } from '../services/clientService'
import { useRouter } from '../lib/router'
import {
  formatDate,
  formatDateTime,
  PRIORITY_TONE,
  PROJECT_TONE,
  STATUS_TONE,
  taskStats,
  tasksForProject,
} from '../lib/derive'
import { buildClientOverview } from '../lib/clientOverview'
import { AssistantChat } from '../components/AssistantChat'
import { ProjectChat } from '../components/ProjectChat'
import { ProjectMindMap } from '../components/ProjectMindMap'
import { Badge, Button, Field, Modal, Progress, Ring, Segmented, Select } from '../components/ui'
import { UpdateBody } from '../components/UpdateCard'
import { Brand } from '../components/Sidebar'

const CLIENT_AI_PRESETS = [
  { id: 'auto', label: 'Suggest from codebase', prompt: '' },
  { id: 'core', label: 'Core build', prompt: 'Focus on the essential core implementation tasks for this milestone.' },
  { id: 'ui', label: 'UI & UX', prompt: 'Focus on user-facing features, interface states, and UX polish.' },
  { id: 'qa', label: 'Testing & QA', prompt: 'Focus on verification, edge cases, and quality checks.' },
]

export function ClientView({ projectId }) {
  const { projects, tasks, updates, sharing, theme, setTheme, addMilestone, toggleMilestone, addTasksToMilestone, updateTask, toast } = useApp()
  const { navigate, query, setQuery } = useRouter()
  const tab = ['overview', 'developer', 'roadmap', 'chat', 'ai'].includes(query?.tab) ? query.tab : 'overview'
  const setTab = (next) => setQuery({ tab: next })
  const [remote, setRemote] = useState(null)
  const [liveGithub, setLiveGithub] = useState(null)
  const [remoteOverview, setRemoteOverview] = useState(null)
  const [loadingRemote, setLoadingRemote] = useState(false)
  const [passcodeGate, setPasscodeGate] = useState(null)
  const [passcodeInput, setPasscodeInput] = useState('')
  const [passcodeError, setPasscodeError] = useState('')
  const [passcodeBusy, setPasscodeBusy] = useState(false)
  const [newMilestone, setNewMilestone] = useState('')
  const [addingMilestone, setAddingMilestone] = useState(false)
  const [bulkMilestoneId, setBulkMilestoneId] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkAiBusy, setBulkAiBusy] = useState(false)
  const [bulkAiMeta, setBulkAiMeta] = useState(null)
  const [editingTaskId, setEditingTaskId] = useState('')
  const [editingTaskTitle, setEditingTaskTitle] = useState('')
  const [savingTaskId, setSavingTaskId] = useState('')
  const [roadmapAddMilestoneId, setRoadmapAddMilestoneId] = useState('')
  const [roadmapTaskModal, setRoadmapTaskModal] = useState(null)
  const [roadmapTaskView, setRoadmapTaskView] = useState('preview')
  const [roadmapTaskDraft, setRoadmapTaskDraft] = useState({ title: '', status: 'To do', priority: 'Medium', description: '' })
  const [roadmapTaskBusy, setRoadmapTaskBusy] = useState(false)
  const [editingDetailDesc, setEditingDetailDesc] = useState(false)
  const [detailDescDraft, setDetailDescDraft] = useState('')
  const activeTaskId = query?.task || ''
  // Only use developer-local preview when opened via projectId (/client/<id>);
  // real share tokens (/client/<shareToken>) always go through the public client API so passcode & edit rules are enforced.
  const localProject = projects.find((item) => item.id === projectId)
  const shareToken = localProject?.shareToken || projectId

  useEffect(() => {
    if (!projectId) return undefined
    let cancelled = false

    const syncLive = async (initial = false) => {
      if (initial && !localProject) setLoadingRemote(true)
      try {
        if (shareToken) {
          const res = await clientService.getSharedProject(shareToken)
          if (cancelled) return
          if (res?.requiresPasscode && !localProject) {
            setPasscodeGate({
              projectName: res.projectName || 'Shared project',
              clientName: res.clientName || '',
            })
            if (res.invalidPasscode) {
              saveClientPasscode(shareToken, '')
              setPasscodeError('Incorrect passcode. Please try again.')
            }
            setRemote(null)
            setRemoteOverview(null)
            return
          }
          setPasscodeGate(null)
          if (!localProject) {
            setRemote({
              project: mapApiProject(res.project),
              tasks: (res.tasks || []).map((t) => mapApiTask(t)),
              updates: (res.updates || []).map((u) => mapApiUpdate(u, null, 'Team')),
              messages: (res.messages || []).map(mapApiMessage),
            })
          }
          if (res.github) setLiveGithub(res.github)
          try {
            const overviewRes = await clientService.getSharedOverview(shareToken)
            if (!cancelled && overviewRes?.overview) setRemoteOverview(overviewRes.overview)
          } catch { /* overview is optional for local preview */ }
          return
        }
      } catch {
        if (cancelled) return
        if (!localProject) setRemote(null)
      } finally {
        if (initial && !cancelled) setLoadingRemote(false)
      }

      // Developer preview fallback when share link is disabled
      if (localProject?.repo?.connected && getAuthToken()) {
        try {
          const ghRes = await githubService.getActivity(localProject.id)
          if (cancelled) return
          const first = Array.isArray(ghRes?.repos) ? ghRes.repos[0] : null
          if (first) {
            setLiveGithub({
              name: first.name,
              live: true,
              commits: (first.commits || []).slice(0, 5),
              pulls: (first.pulls || []).slice(0, 4),
              fetchedAt: new Date().toISOString(),
            })
          }
        } catch { /* ignore */ }
      }
    }

    syncLive(true)
    const interval = setInterval(() => syncLive(false), 30000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [localProject, projectId, shareToken])

  useEffect(() => {
    if (localProject || !shareToken || passcodeGate || !remote?.project?.id) return undefined
    const socket = createTuskSocket({
      shareToken,
      passcode: getClientPasscode(shareToken),
    })

    socket.on('project:message', ({ message: raw }) => {
      if (!raw) return
      const mapped = mapApiMessage(raw)
      setRemote((current) => {
        if (!current) return current
        if (current.messages.some((m) => m.id === mapped.id)) return current
        return { ...current, messages: [...current.messages, mapped] }
      })
    })

    socket.on('project:updated', ({ project: raw }) => {
      if (!raw) return
      setRemote((current) => (current ? { ...current, project: mapApiProject(raw, current.project) } : current))
    })

    socket.on('project:tasks', ({ action, tasks: rawTasks, taskId, taskIds }) => {
      setRemote((current) => {
        if (!current) return current
        if (action === 'delete' && (taskId || Array.isArray(taskIds))) {
          const removeSet = new Set([...(Array.isArray(taskIds) ? taskIds.map(String) : []), ...(taskId ? [String(taskId)] : [])])
          return { ...current, tasks: current.tasks.filter((t) => !removeSet.has(t.id)) }
        }
        if (!Array.isArray(rawTasks) || !rawTasks.length) return current
        const byId = new Map(current.tasks.map((t) => [t.id, t]))
        for (const doc of rawTasks) {
          const mapped = mapApiTask(doc)
          byId.set(mapped.id, mapped)
        }
        return { ...current, tasks: Array.from(byId.values()) }
      })
    })

    socket.on('project:update', ({ update: raw }) => {
      if (!raw) return
      const mapped = mapApiUpdate(raw, null, 'Team')
      if (mapped.status !== 'published') return
      setRemote((current) => {
        if (!current) return current
        const exists = current.updates.some((u) => u.id === mapped.id)
        const nextUpdates = exists
          ? current.updates.map((u) => (u.id === mapped.id ? mapped : u))
          : [mapped, ...current.updates]
        return { ...current, updates: nextUpdates }
      })
    })

    return () => {
      socket.disconnect()
    }
  }, [localProject, shareToken, passcodeGate, remote?.project?.id])

  const handleUnlockSharePasscode = async (event) => {
    event.preventDefault()
    const code = passcodeInput.trim().toUpperCase()
    if (!code || passcodeBusy) return
    setPasscodeBusy(true)
    setPasscodeError('')
    try {
      const res = await clientService.getSharedProject(shareToken, code)
      if (res?.requiresPasscode) {
        setPasscodeError('Incorrect passcode. Please check with your developer.')
        setPasscodeBusy(false)
        return
      }
      saveClientPasscode(shareToken, code)
      setPasscodeGate(null)
      setPasscodeInput('')
      setRemote({
        project: mapApiProject(res.project),
        tasks: (res.tasks || []).map((t) => mapApiTask(t)),
        updates: (res.updates || []).map((u) => mapApiUpdate(u, null, 'Team')),
        messages: (res.messages || []).map(mapApiMessage),
      })
      if (res.github) setLiveGithub(res.github)
      try {
        const overviewRes = await clientService.getSharedOverview(shareToken, code)
        setRemoteOverview(overviewRes?.overview || null)
      } catch { /* ignore overview errors */ }
    } catch (err) {
      setPasscodeError(err.message || 'Could not verify passcode.')
    } finally {
      setPasscodeBusy(false)
    }
  }

  const project = localProject || remote?.project
  const viewTasks = localProject ? tasks : (remote?.tasks ?? [])
  const viewUpdates = localProject ? updates : (remote?.updates ?? [])
  const overview = remoteOverview || buildClientOverview({ project, tasks: viewTasks, updates: viewUpdates })

  if (loadingRemote) {
    return (
      <div className="client-shell">
        <div className="client-empty">
          <Brand />
          <h1>Loading shared project…</h1>
        </div>
      </div>
    )
  }

  if (passcodeGate && !localProject) {
    return (
      <div className="client-shell" style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <div className="card" style={{ width: 'min(400px, 100%)', padding: '26px 24px', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 8 }}>
            <Brand />
            <span className="settings-head__icon" style={{ width: 44, height: 44, marginTop: 6 }}>
              <Lock size={20} aria-hidden="true" />
            </span>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>{passcodeGate.projectName}</h1>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {passcodeGate.clientName ? `Shared with ${passcodeGate.clientName}. ` : ''}
              Enter the share passcode from your developer to view this project.
            </p>
          </div>
          <form className="form" onSubmit={handleUnlockSharePasscode}>
            <div className="field">
              <label className="field__label" htmlFor="client-share-passcode">Share passcode</label>
              <input
                id="client-share-passcode"
                className="input input--mono"
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value.toUpperCase())
                  if (passcodeError) setPasscodeError('')
                }}
                placeholder="e.g. TS-4821"
                maxLength={16}
                autoFocus
              />
              {passcodeError ? <p className="field__error" role="alert">{passcodeError}</p> : null}
            </div>
            <Button variant="primary" type="submit" disabled={passcodeBusy || !passcodeInput.trim()} style={{ width: '100%' }}>
              {passcodeBusy ? 'Verifying…' : 'Unlock client portal'}
            </Button>
          </form>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="client-shell">
        <div className="client-empty">
          <Brand />
          <h1>This shared project is unavailable</h1>
          <p className="muted">The preview link may be incorrect or the project was removed from this demo session.</p>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/overview')}>
            <ArrowLeft size={14} /> Back to workspace
          </button>
        </div>
      </div>
    )
  }

  const handleSharedSend = async ({ text, senderName }) => {
    try {
      const res = await clientService.postMessage(projectId, { text, senderName })
      const msg = mapApiMessage(res.message)
      setRemote((current) =>
        current && !current.messages.some((m) => m.id === msg.id)
          ? { ...current, messages: [...current.messages, msg] }
          : current,
      )
    } catch (err) {
      toast('Could not send message', 'error', err.message)
    }
  }

  const handleAddMilestone = async (event) => {
    event.preventDefault()
    const clean = newMilestone.trim()
    if (!clean || addingMilestone) return
    setAddingMilestone(true)
    try {
      if (localProject) {
        await addMilestone(project.id, clean)
      } else {
        const res = await clientService.addMilestone(shareToken, clean)
        if (res?.project) {
          setRemote((current) => (current ? { ...current, project: mapApiProject(res.project, current.project) } : current))
        }
        toast('Milestone added', 'success', clean)
      }
      setNewMilestone('')
    } catch (err) {
      toast('Could not add milestone', 'error', err.message)
    } finally {
      setAddingMilestone(false)
    }
  }

  const handleGenerateTasks = async (milestone, linkedTasks, presetPrompt = null) => {
    if (bulkAiBusy) return
    setBulkAiBusy(true)
    setBulkAiMeta(null)
    try {
      const promptValue = presetPrompt !== null ? presetPrompt : bulkText.trim()
      const res = localProject && getAuthToken()
        ? await assistantService.draftTasks({
            projectId: project.id,
            milestoneLabel: milestone.label,
            projectName: project.name,
            projectDescription: project.description || '',
            prompt: promptValue,
            existingTitles: linkedTasks.map((t) => t.title),
          })
        : await clientService.draftTasks(shareToken, {
            milestoneLabel: milestone.label,
            prompt: promptValue,
            existingTitles: linkedTasks.map((t) => t.title),
          })
      const titles = Array.isArray(res?.titles) ? res.titles : []
      if (titles.length) {
        setBulkText(titles.join('\n'))
        setBulkAiMeta({
          reason: res?.reason || '',
          filesRead: Array.isArray(res?.filesRead) ? res.filesRead : [],
        })
        toast(`Generated ${titles.length} tasks`, 'success', 'Review or edit, then click Add tasks.')
      }
    } catch (err) {
      toast('AI generation failed', 'error', err.message)
    } finally {
      setBulkAiBusy(false)
    }
  }

  const handleToggleMilestone = async (milestone) => {
    try {
      if (localProject) {
        await toggleMilestone(project.id, milestone.id)
      } else {
        const res = await clientService.updateMilestone(shareToken, milestone.id, { done: !milestone.done })
        if (res?.project) {
          setRemote((current) => (current ? { ...current, project: mapApiProject(res.project) } : current))
        }
      }
    } catch (err) {
      toast('Could not update milestone', 'error', err.message)
    }
  }

  const handleCycleTaskStatus = async (task) => {
    const order = ['To do', 'In progress', 'Completed']
    const idx = order.indexOf(task.status)
    const nextStatus = order[(idx + 1) % order.length]
    setSavingTaskId(task.id)
    try {
      if (localProject) {
        await updateTask(task.id, { status: nextStatus })
      } else {
        const res = await clientService.updateTask(shareToken, task.id, { status: nextStatus })
        if (res?.task) {
          const mapped = mapApiTask(res.task)
          setRemote((current) =>
            current ? { ...current, tasks: current.tasks.map((t) => (t.id === mapped.id ? mapped : t)) } : current,
          )
        }
      }
    } catch (err) {
      toast('Could not update task', 'error', err.message)
    } finally {
      setSavingTaskId('')
    }
  }

  const handleSaveTaskTitle = async (event, task) => {
    event.preventDefault()
    const clean = editingTaskTitle.trim()
    if (!clean || clean === task.title) {
      setEditingTaskId('')
      return
    }
    setSavingTaskId(task.id)
    try {
      if (localProject) {
        await updateTask(task.id, { title: clean })
      } else {
        const res = await clientService.updateTask(shareToken, task.id, { title: clean })
        if (res?.task) {
          const mapped = mapApiTask(res.task)
          setRemote((current) =>
            current ? { ...current, tasks: current.tasks.map((t) => (t.id === mapped.id ? mapped : t)) } : current,
          )
        }
      }
      setEditingTaskId('')
    } catch (err) {
      toast('Could not rename task', 'error', err.message)
    } finally {
      setSavingTaskId('')
    }
  }

  const openTaskDetailModal = (task) => {
    if (!task) return
    setRoadmapTaskModal(task)
    setRoadmapTaskView('preview')
    setRoadmapTaskDraft({
      title: task.title || '',
      status: task.status || 'To do',
      priority: task.priority || 'Medium',
      description: task.description || '',
    })
  }

  const handleToggleModalTaskComplete = async () => {
    if (!roadmapTaskModal || roadmapTaskBusy || !canEditClient) return
    const nextStatus = roadmapTaskModal.status === 'Completed' ? 'To do' : 'Completed'
    setRoadmapTaskBusy(true)
    try {
      if (localProject) {
        await updateTask(roadmapTaskModal.id, { status: nextStatus })
      } else {
        const res = await clientService.updateTask(shareToken, roadmapTaskModal.id, { status: nextStatus })
        if (res?.task) {
          const mapped = mapApiTask(res.task)
          setRemote((current) =>
            current ? { ...current, tasks: current.tasks.map((t) => (t.id === mapped.id ? mapped : t)) } : current,
          )
        }
      }
      setRoadmapTaskModal((cur) => (cur ? { ...cur, status: nextStatus } : cur))
      setRoadmapTaskDraft((cur) => ({ ...cur, status: nextStatus }))
    } catch (err) {
      toast('Could not update task', 'error', err.message)
    } finally {
      setRoadmapTaskBusy(false)
    }
  }

  const handlePatchClientTask = async (task, patch) => {
    if (!task || !canEditClient) return
    setSavingTaskId(task.id)
    try {
      if (localProject) {
        await updateTask(task.id, patch)
      } else {
        const res = await clientService.updateTask(shareToken, task.id, {
          ...patch,
          ...(patch.due !== undefined ? { dueDate: patch.due || null } : {}),
        })
        if (res?.task) {
          const mapped = mapApiTask(res.task)
          setRemote((current) =>
            current ? { ...current, tasks: current.tasks.map((t) => (t.id === mapped.id ? mapped : t)) } : current,
          )
        }
      }
      toast('Task updated', 'success')
    } catch (err) {
      toast('Could not update task', 'error', err.message)
    } finally {
      setSavingTaskId('')
    }
  }

  const handleSaveRoadmapTask = async (event) => {
    event.preventDefault()
    if (!roadmapTaskModal || roadmapTaskBusy) return
    const cleanTitle = roadmapTaskDraft.title.trim()
    if (!cleanTitle) return
    setRoadmapTaskBusy(true)
    const payload = {
      title: cleanTitle,
      status: roadmapTaskDraft.status,
      priority: roadmapTaskDraft.priority,
      description: roadmapTaskDraft.description.trim(),
    }
    try {
      if (localProject) {
        await updateTask(roadmapTaskModal.id, payload)
      } else {
        const res = await clientService.updateTask(shareToken, roadmapTaskModal.id, payload)
        if (res?.task) {
          const mapped = mapApiTask(res.task)
          setRemote((current) =>
            current ? { ...current, tasks: current.tasks.map((t) => (t.id === mapped.id ? mapped : t)) } : current,
          )
        }
        toast('Task updated', 'success', cleanTitle)
      }
      setRoadmapTaskModal(null)
    } catch (err) {
      toast('Could not update task', 'error', err.message)
    } finally {
      setRoadmapTaskBusy(false)
    }
  }

  const handleSubmitBulkTasks = async (event, milestone) => {
    event.preventDefault()
    const titles = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    if (!titles.length || bulkBusy) return
    setBulkBusy(true)
    try {
      if (localProject) {
        await addTasksToMilestone({ projectId: project.id, milestoneId: milestone.id, titles })
      } else {
        const res = await clientService.addTasks(shareToken, { milestoneId: milestone.id, titles })
        const created = (res?.tasks || []).map((t) => mapApiTask(t))
        if (created.length) {
          const ids = new Set(created.map((t) => t.id))
          setRemote((current) =>
            current ? { ...current, tasks: [...created, ...current.tasks.filter((t) => !ids.has(t.id))] } : current,
          )
        }
        toast(`Added ${created.length} task${created.length === 1 ? '' : 's'}`, 'success', milestone.label)
      }
      setBulkText('')
      setBulkAiMeta(null)
      setBulkMilestoneId('')
    } catch (err) {
      toast('Could not add tasks', 'error', err.message)
    } finally {
      setBulkBusy(false)
    }
  }

  const stats = taskStats(tasksForProject(viewTasks, project.id))
  const published = viewUpdates
    .filter((update) => update.projectId === project.id && update.status === 'published')
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  const repo = liveGithub
    ? liveGithub
    : project.repo?.connected && project.repo?.name
      ? { name: project.repo.name, live: false, pulls: [], commits: [] }
      : null
  const settings = sharing[project.id]
  const shareOn = localProject ? (settings?.enabled && !settings.revoked) : true
  const canEditClient = localProject ? settings?.viewOnly === false : project.shareViewOnly === false
  const lastUpdated = published[0]?.publishedAt
  const activeTask = activeTaskId ? viewTasks.find((t) => t.id === activeTaskId) ?? null : null
  const activeTaskMilestone = activeTask?.milestoneId
    ? (project.milestones || []).find((m) => m.id === activeTask.milestoneId) ?? null
    : null
  const isChatMode = !activeTask && (tab === 'chat' || tab === 'ai')

  return (
    <div className={`client-shell ${isChatMode ? 'client-shell--chat' : ''}`}>
      <header className="client-topbar">
        <Brand />
        <span className="client-topbar__divider" aria-hidden="true" />
        <span className="client-topbar__project">{project.name}</span>
        <Badge tone="blue">Client Portal</Badge>
        <span className="client-topbar__spacer" />
        <div
          role="group"
          aria-label="Appearance"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            padding: 3,
            borderRadius: 999,
            border: '1px solid var(--border)',
            background: 'var(--bg-subtle)',
          }}
        >
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'System', icon: Monitor },
          ].map((opt) => {
            const Icon = opt.icon
            const active = theme === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                aria-pressed={active}
                title={`${opt.label} appearance`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 9px',
                  borderRadius: 999,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  background: active ? 'var(--surface)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: active ? 'var(--shadow-sm)' : 'none',
                }}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            )
          })}
        </div>
        <span className="client-topbar__client">{project.client}</span>
        <button type="button" className="client-topbar__back" onClick={() => navigate(`/projects/${project.id}/sharing`)}>
          <ArrowLeft size={13} aria-hidden="true" /> Workspace
        </button>
      </header>

      <main className={`client-main ${isChatMode ? 'client-main--chat' : ''}`}>
        {!isChatMode && !shareOn ? (
          <div className="client-notice" role="status">
            <Lock size={14} aria-hidden="true" />
            This share link is currently disabled. You are seeing a developer preview of the client view.
          </div>
        ) : null}

        {activeTask ? (
          <div className="page" style={{ padding: 0 }}>
            <div style={{ marginBottom: 14 }}>
              <button
                type="button"
                className="topbar__back"
                onClick={() => {
                  setEditingDetailDesc(false)
                  setQuery({ task: null })
                }}
              >
                <ArrowLeft size={14} aria-hidden="true" /> Back to {tab === 'roadmap' ? 'roadmap' : tab === 'developer' ? 'developer overview' : 'project overview'}
              </button>
            </div>

            <header className="page-head" style={{ marginBottom: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div className="page-head__text">
                <p className="eyebrow">
                  {project.client} · {project.name}
                  {activeTaskMilestone ? ` · ${activeTaskMilestone.label}` : ''}
                </p>
                <h1 className="page-title" style={{ fontSize: 28, lineHeight: 1.2 }}>{activeTask.title}</h1>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'center' }}>
                  <Badge tone={STATUS_TONE[activeTask.status] || 'blue'} dot>{activeTask.status}</Badge>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 600,
                      background: 'rgba(255, 255, 255, 0.16)',
                      color: '#ffffff',
                      border: '1px solid rgba(255, 255, 255, 0.22)',
                    }}
                  >
                    {activeTask.priority} priority
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 600,
                      background: 'rgba(255, 255, 255, 0.16)',
                      color: '#ffffff',
                      border: '1px solid rgba(255, 255, 255, 0.22)',
                    }}
                  >
                    <CalendarDays size={11} aria-hidden="true" /> {activeTask.due || 'No due date'}
                  </span>
                </div>
              </div>
              {canEditClient ? (
                <div className="page-head__actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Pencil}
                    onClick={() => {
                      setRoadmapTaskModal(activeTask)
                      setRoadmapTaskView('edit')
                      setRoadmapTaskDraft({
                        title: activeTask.title || '',
                        status: activeTask.status || 'To do',
                        priority: activeTask.priority || 'Medium',
                        description: activeTask.description || '',
                      })
                    }}
                  >
                    Edit
                  </Button>
                </div>
              ) : null}
            </header>

            <div
              className="client-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.55fr) minmax(280px, 1fr)',
                gap: 20,
                alignItems: 'start',
              }}
            >
              <section className="card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                  <h2 className="card__title" style={{ margin: 0 }}>Description</h2>
                  {canEditClient && !editingDetailDesc ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Pencil}
                      onClick={() => {
                        setDetailDescDraft(activeTask.description || '')
                        setEditingDetailDesc(true)
                      }}
                    >
                      {activeTask.description ? 'Edit description' : 'Add description'}
                    </Button>
                  ) : null}
                </div>

                {editingDetailDesc && canEditClient ? (
                  <form
                    className="form"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      await handlePatchClientTask(activeTask, { description: detailDescDraft.trim() })
                      setEditingDetailDesc(false)
                    }}
                  >
                    <textarea
                      className="input input--textarea"
                      rows={5}
                      value={detailDescDraft}
                      onChange={(e) => setDetailDescDraft(e.target.value)}
                      placeholder="Add task details, acceptance criteria, or notes…"
                      autoFocus
                    />
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <Button variant="secondary" size="sm" type="button" onClick={() => setEditingDetailDesc(false)}>
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" type="submit" disabled={savingTaskId === activeTask.id}>
                        {savingTaskId === activeTask.id ? 'Saving…' : 'Save description'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: activeTask.description ? 'var(--text-primary)' : 'var(--text-tertiary)', whiteSpace: 'pre-wrap' }}>
                    {activeTask.description || 'No description yet.'}
                  </p>
                )}
              </section>

              <aside className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 className="card__title" style={{ margin: 0 }}>Details</h2>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span className="muted" style={{ fontSize: 13 }}>Project</span>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setQuery({ task: null, tab: 'overview' })}
                  >
                    {project.name}
                  </button>
                </div>
                {activeTaskMilestone ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <span className="muted" style={{ fontSize: 13 }}>Milestone</span>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{activeTaskMilestone.label}</span>
                  </div>
                ) : null}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span className="muted" style={{ fontSize: 13 }}>Status</span>
                  {canEditClient ? (
                    <Select
                      id="client-detail-status"
                      value={activeTask.status}
                      disabled={savingTaskId === activeTask.id}
                      onChange={(value) => handlePatchClientTask(activeTask, { status: value })}
                      options={['To do', 'In progress', 'In review', 'Completed']}
                    />
                  ) : (
                    <Badge tone={STATUS_TONE[activeTask.status] || 'blue'} dot>{activeTask.status}</Badge>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span className="muted" style={{ fontSize: 13 }}>Priority</span>
                  {canEditClient ? (
                    <Select
                      id="client-detail-priority"
                      value={activeTask.priority}
                      disabled={savingTaskId === activeTask.id}
                      onChange={(value) => handlePatchClientTask(activeTask, { priority: value })}
                      options={['Low', 'Medium', 'High']}
                    />
                  ) : (
                    <Badge tone={PRIORITY_TONE[activeTask.priority] || 'gray'}>{activeTask.priority}</Badge>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span className="muted" style={{ fontSize: 13 }}>Due date</span>
                  {canEditClient ? (
                    <input
                      type="date"
                      className="input"
                      style={{ width: 'auto', height: 34, fontSize: 12.5 }}
                      value={activeTask.due && /^\d{4}-\d{2}-\d{2}$/.test(activeTask.due) ? activeTask.due : ''}
                      disabled={savingTaskId === activeTask.id}
                      onChange={(e) => handlePatchClientTask(activeTask, { due: e.target.value })}
                    />
                  ) : (
                    <span className="muted" style={{ fontSize: 13 }}>{activeTask.due || 'Not set'}</span>
                  )}
                </div>
                {!canEditClient ? (
                  <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
                    View-only mode is enabled by the development team.
                  </p>
                ) : null}
              </aside>
            </div>
          </div>
        ) : (
        <>
        {!isChatMode ? (
          <>
            <motion.section
              className="client-hero"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 28 }}
            >
              <div className="client-hero__text">
                <div className="client-hero__brand">
                  {project.logo ? (
                    <img src={project.logo} alt={`${project.client} logo`} className="client-hero__logo" />
                  ) : null}
                  <p className="eyebrow">{project.client}</p>
                </div>
                <h1 className="client-hero__title">{project.name}</h1>
                <p className="client-hero__desc">{project.description}</p>
                <div className="client-hero__meta">
                  <Badge tone={PROJECT_TONE[project.status]} dot>{project.status}</Badge>
                  <span><CalendarDays size={13} aria-hidden="true" /> Target {project.dueDate}</span>
                  <span><FileText size={13} aria-hidden="true" /> Updated {formatDate(lastUpdated, { withYear: true })}</span>
                </div>
              </div>
              <div className="client-hero__ring">
                <Ring value={project.progress} size={116} stroke={9} tone="blue">
                  <span className="ring__value tabular">{project.progress}%</span>
                  <span className="ring__label">delivered</span>
                </Ring>
              </div>
            </motion.section>
          </>
        ) : null}

        <div className="client-tabs">
          <Segmented
            label="Client view sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'overview', label: 'Project overview' },
              { value: 'developer', label: 'Developer overview' },
              { value: 'roadmap', label: 'Roadmap' },
              { value: 'chat', label: 'Team chat' },
              { value: 'ai', label: 'AI Assistant' },
            ]}
          />
          <p className="client-tabs__hint">
            {tab === 'overview'
              ? 'Official progress and published updates from your team.'
              : tab === 'developer'
                ? 'Plain-language analysis of delivery health and task priorities.'
                : tab === 'roadmap'
                ? canEditClient
                  ? 'Interactive mind map — click + on any phase to add tasks, click tasks to edit, or complete phases.'
                  : 'Visual mind map of releases, phases, and tasks (view-only).'
                : tab === 'chat'
                  ? 'Direct conversation with your development team.'
                  : 'Separate AI Q&A based only on what is shared here.'}
          </p>
        </div>

        {tab === 'overview' ? (
          <>
            <div className="client-grid">
              <section className="card">
                <h2 className="card__title">Progress at a glance</h2>
                <p className="card__desc">Work completed against the agreed scope.</p>
                <div className="client-stats">
                  <div className="client-stat">
                    <span className="client-stat__value tabular">{stats.completed}</span>
                    <span className="client-stat__label">Tasks complete</span>
                  </div>
                  <div className="client-stat">
                    <span className="client-stat__value tabular">{stats.inProgress + stats.inReview}</span>
                    <span className="client-stat__label">In progress</span>
                  </div>
                  <div className="client-stat">
                    <span className="client-stat__value tabular">{stats.todo}</span>
                    <span className="client-stat__label">Planned</span>
                  </div>
                </div>
                <Progress value={project.progress} tone="blue" label="Overall delivery progress" />
                {(project.milestones?.length || 0) > 0 ? (
                  <ul className="client-milestones">
                    {project.milestones.map((m) => {
                      const linked = tasksForProject(viewTasks, project.id).filter((t) => t.milestoneId === m.id)
                      const linkedDone = linked.filter((t) => t.status === 'Completed').length
                      const milestonePercent = m.done ? 100 : linked.length ? Math.round((linkedDone / linked.length) * 100) : 0
                      const addingBulk = bulkMilestoneId === m.id
                      return (
                        <li key={m.id} className={`client-milestone ${m.done ? 'is-done' : ''}`}>
                          <div className="client-milestone__head">
                            {canEditClient ? (
                              <button
                                type="button"
                                onClick={() => handleToggleMilestone(m)}
                                title={m.done ? 'Mark milestone incomplete' : 'Mark milestone complete'}
                                aria-label={m.done ? `Mark ${m.label} incomplete` : `Mark ${m.label} complete`}
                                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex', color: 'inherit' }}
                              >
                                <CheckCircle2 size={15} aria-hidden="true" />
                              </button>
                            ) : (
                              <CheckCircle2 size={14} aria-hidden="true" />
                            )}
                            <span className="client-milestone__label">{m.label}</span>
                            <span className="muted client-milestone__pct">{milestonePercent}% · {m.done ? 'Complete' : linked.length ? 'In progress' : 'Not started'}</span>
                            {canEditClient ? (
                              <button
                                type="button"
                                className="milestone__add-task"
                                onClick={() => {
                                  setBulkMilestoneId((cur) => (cur === m.id ? '' : m.id))
                                  setBulkText('')
                                  setBulkAiMeta(null)
                                }}
                                aria-expanded={addingBulk}
                              >
                                <ListChecks size={12} aria-hidden="true" /> Add tasks
                              </button>
                            ) : null}
                          </div>
                          {linked.length > 0 ? (
                            <ul className="client-milestone__tasks" aria-label={`Tasks for ${m.label}`}>
                              {linked.map((t) => {
                                const isEditing = canEditClient && editingTaskId === t.id
                                return (
                                  <li key={t.id} className={`client-milestone__task ${t.status === 'Completed' ? 'is-done' : ''}`}>
                                    <span className="client-milestone__task-dot" aria-hidden="true" />
                                    {isEditing ? (
                                      <form
                                        onSubmit={(e) => handleSaveTaskTitle(e, t)}
                                        style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}
                                      >
                                        <input
                                          className="input"
                                          style={{ height: 28, fontSize: 12.5, padding: '0 8px', flex: 1, minWidth: 0 }}
                                          value={editingTaskTitle}
                                          onChange={(e) => setEditingTaskTitle(e.target.value)}
                                          autoFocus
                                        />
                                        <button
                                          type="submit"
                                          className="milestone__add-task"
                                          disabled={savingTaskId === t.id}
                                          title="Save task title"
                                        >
                                          <Check size={12} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="milestone__add-task"
                                          onClick={() => setEditingTaskId('')}
                                          title="Cancel"
                                        >
                                          <X size={12} aria-hidden="true" />
                                        </button>
                                      </form>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          className="client-milestone__task-title"
                                          onClick={() => openTaskDetailModal(t)}
                                          title="View task details"
                                          style={{
                                            background: 'none',
                                            border: 'none',
                                            padding: 0,
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                            color: 'inherit',
                                            font: 'inherit',
                                          }}
                                        >
                                          {t.title}
                                        </button>
                                        <Badge tone={PRIORITY_TONE[t.priority] || 'gray'} className="client-milestone__task-priority">
                                          {t.priority || 'Medium'}
                                        </Badge>
                                        {canEditClient ? (
                                          <>
                                            <button
                                              type="button"
                                              className="milestone__add-task"
                                              style={{ padding: '2px 6px' }}
                                              title="Edit task title"
                                              aria-label={`Edit ${t.title}`}
                                              onClick={() => {
                                                setEditingTaskId(t.id)
                                                setEditingTaskTitle(t.title)
                                              }}
                                            >
                                              <Pencil size={11} aria-hidden="true" />
                                            </button>
                                            <button
                                              type="button"
                                              className="client-milestone__task-status"
                                              style={{ cursor: 'pointer', border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}
                                              disabled={savingTaskId === t.id}
                                              title="Click to cycle status"
                                              onClick={() => handleCycleTaskStatus(t)}
                                            >
                                              {t.status}
                                            </button>
                                          </>
                                        ) : (
                                          <span className="client-milestone__task-status">{t.status}</span>
                                        )}
                                      </>
                                    )}
                                  </li>
                                )
                              })}
                            </ul>
                          ) : (
                            <p className="client-milestone__empty">No tasks added yet.</p>
                          )}
                          {addingBulk && canEditClient ? (
                            <form
                              className="milestone-bulk"
                              style={{ marginTop: 8 }}
                              onSubmit={(event) => handleSubmitBulkTasks(event, m)}
                            >
                              <label className="milestone-bulk__label" htmlFor={`client-bulk-${m.id}`}>
                                Quick AI suggestions or type one task per line
                              </label>
                              <div className="filter-chips" style={{ margin: '2px 0 6px' }} role="group" aria-label="Quick AI task presets">
                                {CLIENT_AI_PRESETS.map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    className="chip"
                                    disabled={bulkAiBusy}
                                    onClick={() => handleGenerateTasks(m, linked, preset.prompt)}
                                  >
                                    <Sparkles size={11} aria-hidden="true" style={{ marginRight: 4 }} />
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                              {bulkAiMeta?.reason || bulkAiMeta?.filesRead?.length ? (
                                <div className="repo-insight" style={{ margin: '2px 0 6px', padding: '8px 10px' }} role="status">
                                  {bulkAiMeta.reason ? (
                                    <p className="repo-insight__summary" style={{ margin: 0, fontSize: 12.5 }}>
                                      <Sparkles size={12} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 5 }} />
                                      {bulkAiMeta.reason}
                                    </p>
                                  ) : null}
                                  {bulkAiMeta.filesRead?.length ? (
                                    <div className="repo-insight__meta" style={{ marginTop: bulkAiMeta.reason ? 4 : 0 }}>
                                      <span>Read: <b>{bulkAiMeta.filesRead.join(', ')}</b></span>
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                              <textarea
                                id={`client-bulk-${m.id}`}
                                className="input input--textarea milestone-bulk__input"
                                rows={4}
                                value={bulkText}
                                onChange={(event) => setBulkText(event.target.value)}
                                placeholder="Paste notes or click a preset / Generate with AI, or type one task per line…"
                              />
                              <div className="milestone-bulk__actions">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  type="button"
                                  icon={Sparkles}
                                  disabled={bulkAiBusy}
                                  onClick={() => handleGenerateTasks(m, linked)}
                                >
                                  {bulkAiBusy ? 'Generating…' : 'Generate with AI'}
                                </Button>
                                <span style={{ flex: 1 }} />
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  type="button"
                                  onClick={() => {
                                    setBulkMilestoneId('')
                                    setBulkText('')
                                    setBulkAiMeta(null)
                                  }}
                                >
                                  Cancel
                                </Button>
                                <Button variant="primary" size="sm" type="submit" icon={Plus} disabled={bulkBusy || !bulkText.trim()}>
                                  {bulkBusy ? 'Adding…' : 'Add tasks'}
                                </Button>
                              </div>
                            </form>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="muted" style={{ fontSize: 12.5 }}>No milestones added yet.</p>
                )}
                {canEditClient ? (
                  <form
                    onSubmit={handleAddMilestone}
                    style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}
                  >
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 0, height: 36, fontSize: 13 }}
                      value={newMilestone}
                      onChange={(e) => setNewMilestone(e.target.value)}
                      placeholder="Suggest or add a milestone phase…"
                      aria-label="New milestone name"
                    />
                    <Button variant="secondary" size="sm" type="submit" icon={Plus} disabled={addingMilestone || !newMilestone.trim()}>
                      {addingMilestone ? 'Adding…' : 'Add milestone'}
                    </Button>
                  </form>
                ) : (
                  <p className="muted" style={{ fontSize: 12, marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                    View-only mode is enabled by the development team.
                  </p>
                )}
              </section>

              <section className="card">
                <h2 className="card__title">Repository highlights</h2>
                <p className="card__desc">Live commits and pull requests synced from GitHub.</p>
                {repo ? (
                  <>
                    <div className="client-repo">
                      <GithubIcon size={15} aria-hidden="true" />
                      <span className="mono">{repo.name}</span>
                      <Badge tone={repo.live ? 'green' : 'gray'} dot>
                        {repo.live ? 'Live' : 'Syncing'}
                      </Badge>
                    </div>
                    {repo.pulls.length === 0 && repo.commits.length === 0 ? (
                      <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>
                        {repo.live ? 'No recent commits or pull requests yet.' : 'Connecting to GitHub…'}
                      </p>
                    ) : (
                      <ul className="client-activity">
                        {repo.pulls.slice(0, 3).map((pull) => (
                          <li key={`pr-${pull.number}`}>
                            <span className="client-activity__dot" aria-hidden="true" />
                            <span>
                              {pull.url ? (
                                <a href={pull.url} target="_blank" rel="noreferrer" className="client-activity__title">
                                  {pull.title}
                                </a>
                              ) : (
                                <span className="client-activity__title">{pull.title}</span>
                              )}
                              <span className="client-activity__meta">
                                {pull.state} · PR #{pull.number} · {pull.author}{pull.updated ? ` · ${pull.updated}` : ''}
                              </span>
                            </span>
                          </li>
                        ))}
                        {repo.commits.slice(0, 4).map((commit) => (
                          <li key={commit.sha}>
                            <span className="client-activity__dot" aria-hidden="true" />
                            <span>
                              {commit.url ? (
                                <a href={commit.url} target="_blank" rel="noreferrer" className="client-activity__title">
                                  {commit.message}
                                </a>
                              ) : (
                                <span className="client-activity__title">{commit.message}</span>
                              )}
                              <span className="client-activity__meta">
                                {commit.author ? `${commit.author} · ` : ''}{commit.time} · {commit.sha}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="muted">No repository has been linked to this project.</p>
                )}
                <p className="card__footnote">Auto-refreshes every 30s from GitHub.</p>
              </section>
            </div>

            <section className="client-section">
              <div className="client-section__head">
                <div>
                  <h2 className="client-section__title">Project updates</h2>
                  <p className="client-section__desc">Published notes from your development team, newest first.</p>
                </div>
                <Badge tone="gray">{published.length} published</Badge>
              </div>

              {published.length === 0 ? (
                <div className="client-empty-inline">
                  <FileText size={18} aria-hidden="true" />
                  <p>No updates have been published yet.</p>
                </div>
              ) : (
                <div className="client-updates">
                  {published.map((update) => (
                    <article className="client-update" key={update.id}>
                      <header className="client-update__head">
                        <div>
                          <p className="client-update__date">{formatDateTime(update.publishedAt)}</p>
                          <h3 className="client-update__title">{update.title}</h3>
                        </div>
                        <Badge tone="green" dot>Published</Badge>
                      </header>
                      <UpdateBody update={update} />
                      <footer className="client-update__foot">Written by {update.author}</footer>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : tab === 'developer' ? (
          <section className="client-section" aria-label="Developer overview">
            <div className="client-section__head">
              <div>
                <h2 className="client-section__title">
                  <Activity size={18} aria-hidden="true" /> Developer overview
                </h2>
                <p className="client-section__desc">
                  A plain-language analysis of delivery health, task priorities, and recent progress.
                </p>
              </div>
              <Badge tone={overview.healthTone || 'blue'} dot>{overview.healthLabel || 'On track'}</Badge>
            </div>

            <div className="client-grid">
              <section className="card">
                <div className="analysis-health">
                  <Ring value={overview.healthScore} size={68} stroke={6} tone={overview.healthTone === 'green' ? 'teal' : overview.healthTone === 'orange' ? 'orange' : 'blue'}>
                    <span className="analysis-health__score tabular">{overview.healthScore}</span>
                  </Ring>
                  <div className="analysis-health__meta">
                    <h3 className="analysis-section-title" style={{ margin: 0 }}>Delivery health</h3>
                    <p className="muted" style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5 }}>{overview.summary}</p>
                  </div>
                </div>
                <div className="client-stats" style={{ marginTop: 14 }}>
                  <div className="client-stat">
                    <span className="client-stat__value tabular">{overview.stats.openTasks}</span>
                    <span className="client-stat__label">Open tasks</span>
                  </div>
                  <div className="client-stat">
                    <span className="client-stat__value tabular">{overview.stats.overdueCount}</span>
                    <span className="client-stat__label">Overdue</span>
                  </div>
                  <div className="client-stat">
                    <span className="client-stat__value tabular">{overview.stats.openHighPriority}</span>
                    <span className="client-stat__label">High priority open</span>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }} aria-label="Task priorities breakdown">
                  {['High', 'Medium', 'Low'].map((level) => (
                    <Badge key={level} tone={PRIORITY_TONE[level] || 'gray'}>
                      {level}: {overview.priorityBreakdown?.[level] ?? 0}
                    </Badge>
                  ))}
                </div>
              </section>

              <section className="card">
                <h2 className="card__title">What this means</h2>
                <ul className="analysis-insights">
                  {(overview.highlights || []).map((item) => (
                    <li className={`analysis-insight analysis-insight--${item.tone || 'blue'}`} key={item.id}>
                      <span className={`analysis-insight__icon analysis-insight__icon--${item.tone || 'blue'}`}>
                        {item.tone === 'red' || item.tone === 'orange'
                          ? <AlertTriangle size={14} aria-hidden="true" />
                          : <CheckCircle2 size={14} aria-hidden="true" />}
                      </span>
                      <div className="analysis-insight__body">
                        <span className="analysis-insight__title">{item.title}</span>
                        <p className="analysis-insight__msg">{item.message}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="card">
              <h2 className="card__title">Task priorities</h2>
              <p className="card__desc">Every task in this project with its current priority.</p>
              {(overview.tasks || []).length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>No tasks have been added yet.</p>
              ) : (
                <ul className="client-milestone__tasks" style={{ marginLeft: 0, marginTop: 10 }} aria-label="Tasks and priorities">
                  {overview.tasks.map((task) => (
                    <li key={task.id} className={`client-milestone__task ${task.status === 'Completed' ? 'is-done' : ''}`}>
                      <span className="client-milestone__task-dot" aria-hidden="true" />
                      <span className="client-milestone__task-title">{task.title}</span>
                      <Badge tone={PRIORITY_TONE[task.priority] || 'gray'} className="client-milestone__task-priority">{task.priority}</Badge>
                      <span className="client-milestone__task-status">{task.status}{task.overdue ? ' · Overdue' : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </section>
        ) : tab === 'roadmap' ? (
          <section aria-label="Project roadmap">
            <ProjectMindMap
              projects={[project]}
              tasks={viewTasks}
              updates={viewUpdates}
              readOnly={!canEditClient}
              onToggleMilestone={(_projId, milestoneId) => {
                const target = (project.milestones || []).find((m) => m.id === milestoneId)
                if (target) handleToggleMilestone(target)
              }}
              onAddTask={(_projId, milestoneId) => {
                setBulkText('')
                setBulkAiMeta(null)
                setRoadmapAddMilestoneId(milestoneId)
              }}
              onOpenTask={openTaskDetailModal}
            />
          </section>
        ) : tab === 'chat' ? (
          <section className="client-chat-full" aria-label="Team chat">
            <div className="card card--flush client-assistant client-assistant--full">
              <ProjectChat
                project={project}
                role="client"
                messagesOverride={localProject ? undefined : remote?.messages}
                onSend={localProject ? undefined : handleSharedSend}
              />
            </div>
          </section>
        ) : (
          <section className="client-chat-full" aria-label="AI Assistant">
            <div className="card card--flush client-assistant client-assistant--full">
              <AssistantChat
                projectId={project.id}
                shareToken={shareToken}
                starterMessage={`Hi — I can explain ${project.name} using live progress, updates, and repository activity. What would you like to know?`}
              />
            </div>
          </section>
        )}

        {!isChatMode ? (
          <footer className="client-footer">
            <Brand />
            <span>Client preview generated by Tusk · demo data</span>
            <span className="client-footer__sep" aria-hidden="true" />
            <span>{project.client}</span>
          </footer>
        ) : null}
        </>
        )}
      </main>

      <Modal
        open={Boolean(roadmapAddMilestoneId) && canEditClient}
        onClose={() => {
          setRoadmapAddMilestoneId('')
          setBulkText('')
          setBulkAiMeta(null)
        }}
        title={`Add tasks to ${(project.milestones || []).find((m) => m.id === roadmapAddMilestoneId)?.label || 'phase'}`}
        description="Type one task per line, or use AI presets to draft tasks from the project."
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={Sparkles}
              disabled={bulkAiBusy}
              onClick={() => {
                const target = (project.milestones || []).find((m) => m.id === roadmapAddMilestoneId)
                if (!target) return
                const linked = tasksForProject(viewTasks, project.id).filter((t) => t.milestoneId === target.id)
                handleGenerateTasks(target, linked)
              }}
            >
              {bulkAiBusy ? 'Generating…' : 'Generate with AI'}
            </Button>
            <span className="modal__footer-spacer" />
            <Button
              variant="secondary"
              onClick={() => {
                setRoadmapAddMilestoneId('')
                setBulkText('')
                setBulkAiMeta(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              disabled={bulkBusy || !bulkText.trim()}
              onClick={async (event) => {
                const target = (project.milestones || []).find((m) => m.id === roadmapAddMilestoneId)
                if (!target) return
                await handleSubmitBulkTasks(event, target)
                setRoadmapAddMilestoneId('')
              }}
            >
              {bulkBusy ? 'Adding…' : 'Add tasks'}
            </Button>
          </>
        }
      >
        <div className="form">
          <div className="filter-chips" role="group" aria-label="Quick AI task presets">
            {CLIENT_AI_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="chip"
                disabled={bulkAiBusy}
                onClick={() => {
                  const target = (project.milestones || []).find((m) => m.id === roadmapAddMilestoneId)
                  if (!target) return
                  const linked = tasksForProject(viewTasks, project.id).filter((t) => t.milestoneId === target.id)
                  handleGenerateTasks(target, linked, preset.prompt)
                }}
              >
                <Sparkles size={11} aria-hidden="true" />
                {preset.label}
              </button>
            ))}
          </div>
          {bulkAiMeta ? (
            <p className="muted" style={{ fontSize: 12 }}>
              {bulkAiMeta.reason ? `${bulkAiMeta.reason} ` : ''}
              {bulkAiMeta.filesRead?.length ? `Read: ${bulkAiMeta.filesRead.slice(0, 4).join(', ')}` : ''}
            </p>
          ) : null}
          <textarea
            className="input input--textarea"
            rows={5}
            value={bulkText}
            onChange={(event) => setBulkText(event.target.value)}
            placeholder="One task per line, or click a preset / Generate with AI…"
            autoFocus
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(roadmapTaskModal)}
        onClose={() => {
          setRoadmapTaskModal(null)
          setRoadmapTaskView('preview')
        }}
        title={roadmapTaskView === 'edit' && canEditClient ? 'Task details' : (roadmapTaskModal?.title || 'Task details')}
        description={
          roadmapTaskModal
            ? `${project.name}${
                roadmapTaskModal.milestoneId
                  ? ` · ${(project.milestones || []).find((m) => m.id === roadmapTaskModal.milestoneId)?.label || 'Phase'}`
                  : ''
              }`
            : undefined
        }
        footer={
          roadmapTaskModal ? (
            roadmapTaskView === 'edit' && canEditClient ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={ArrowLeft}
                  disabled={roadmapTaskBusy}
                  onClick={() => setRoadmapTaskView('preview')}
                >
                  Back
                </Button>
                <span className="modal__footer-spacer" />
                <Button
                  variant="secondary"
                  onClick={() => {
                    setRoadmapTaskModal(null)
                    setRoadmapTaskView('preview')
                  }}
                  disabled={roadmapTaskBusy}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  disabled={roadmapTaskBusy || !roadmapTaskDraft.title.trim()}
                  onClick={handleSaveRoadmapTask}
                >
                  {roadmapTaskBusy ? 'Saving…' : 'Save changes'}
                </Button>
              </>
            ) : (
              <>
                {canEditClient ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={CheckCircle2}
                    disabled={roadmapTaskBusy}
                    onClick={handleToggleModalTaskComplete}
                  >
                    {roadmapTaskModal.status === 'Completed' ? 'Reopen' : 'Mark complete'}
                  </Button>
                ) : null}
                <span className="modal__footer-spacer" />
                <Button
                  variant="secondary"
                  onClick={() => {
                    setRoadmapTaskModal(null)
                    setRoadmapTaskView('preview')
                  }}
                >
                  Close
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const id = roadmapTaskModal.id
                    setRoadmapTaskModal(null)
                    setRoadmapTaskView('preview')
                    setQuery({ task: id })
                  }}
                >
                  Open full details <ArrowRight size={14} aria-hidden="true" />
                </Button>
              </>
            )
          ) : null
        }
      >
        {roadmapTaskModal ? (
          roadmapTaskView === 'edit' && canEditClient ? (
            <form className="form" onSubmit={handleSaveRoadmapTask}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                <Badge tone={STATUS_TONE[roadmapTaskDraft.status] || 'blue'} dot>{roadmapTaskDraft.status}</Badge>
                <Badge tone={PRIORITY_TONE[roadmapTaskDraft.priority] || 'gray'}>{roadmapTaskDraft.priority} priority</Badge>
                {roadmapTaskModal.due ? (
                  <Badge tone="gray"><CalendarDays size={11} aria-hidden="true" /> Due {roadmapTaskModal.due}</Badge>
                ) : null}
              </div>
              <Field label="Title" htmlFor="roadmap-task-title">
                <input
                  id="roadmap-task-title"
                  className="input"
                  value={roadmapTaskDraft.title}
                  onChange={(e) => setRoadmapTaskDraft((cur) => ({ ...cur, title: e.target.value }))}
                  maxLength={120}
                  autoFocus
                />
              </Field>
              <div className="form-grid">
                <Field label="Status" htmlFor="roadmap-task-status">
                  <Select
                    id="roadmap-task-status"
                    value={roadmapTaskDraft.status}
                    onChange={(value) => setRoadmapTaskDraft((cur) => ({ ...cur, status: value }))}
                    options={['To do', 'In progress', 'In review', 'Completed']}
                  />
                </Field>
                <Field label="Priority" htmlFor="roadmap-task-priority">
                  <Select
                    id="roadmap-task-priority"
                    value={roadmapTaskDraft.priority}
                    onChange={(value) => setRoadmapTaskDraft((cur) => ({ ...cur, priority: value }))}
                    options={['Low', 'Medium', 'High']}
                  />
                </Field>
              </div>
              <Field label="Details & notes" htmlFor="roadmap-task-desc">
                <textarea
                  id="roadmap-task-desc"
                  className="input input--textarea"
                  rows={4}
                  value={roadmapTaskDraft.description}
                  onChange={(e) => setRoadmapTaskDraft((cur) => ({ ...cur, description: e.target.value }))}
                  placeholder="Optional details or feedback for the team…"
                />
              </Field>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <Badge tone={STATUS_TONE[roadmapTaskModal.status] || 'blue'} dot>{roadmapTaskModal.status}</Badge>
                <Badge tone={PRIORITY_TONE[roadmapTaskModal.priority] || 'gray'}>{roadmapTaskModal.priority}</Badge>
                {roadmapTaskModal.due ? (
                  <span className="muted" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <CalendarDays size={13} aria-hidden="true" /> Due {roadmapTaskModal.due}
                  </span>
                ) : null}
              </div>
              <p className="modal__text" style={{ margin: 0 }}>
                {roadmapTaskModal.description ||
                  (canEditClient
                    ? 'No description added yet. Open full details to edit status, priority, or add notes.'
                    : 'No description added yet.')}
              </p>
              {!canEditClient ? (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  View-only mode is enabled by your development team.
                </p>
              ) : null}
            </div>
          )
        ) : null}
      </Modal>
    </div>
  )
}
