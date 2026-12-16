import { useState } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, GitFork, Plus, Trash2 } from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { formatDue, PRIORITY_TONE, STATUS_TONE } from '../lib/derive'
import { Badge, Button, EmptyState, Modal } from '../components/ui'
import { ProjectMindMap } from '../components/ProjectMindMap'
import { TaskDialog } from '../components/TaskParts'

export function Roadmap() {
  const { projects, tasks, updates, toggleMilestone, updateTask, deleteTask, hasPaidPlan, toast } = useApp()
  const { navigate } = useRouter()
  const [taskOpen, setTaskOpen] = useState(false)
  const [taskProjectId, setTaskProjectId] = useState(null)
  const [taskMilestoneId, setTaskMilestoneId] = useState('')
  const [previewTaskId, setPreviewTaskId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState('')

  const previewTask = previewTaskId ? tasks.find((t) => t.id === previewTaskId) ?? null : null
  const previewProject = previewTask ? projects.find((p) => p.id === previewTask.projectId) ?? null : null
  const previewMilestone =
    previewTask && previewProject
      ? (previewProject.milestones || []).find((m) => m.id === previewTask.milestoneId) ?? null
      : null

  return (
    <div className="page page--roadmap">
      {projects.length === 0 ? (
        <EmptyState
          icon={GitFork}
          title="No project roadmap yet"
          description="Create a project with milestones to visualize releases, phases, and tasks on your interactive mind map."
          action={
            <Button variant="primary" icon={Plus} onClick={() => navigate('/projects/new')}>
              New project
            </Button>
          }
        />
      ) : (
        <ProjectMindMap
          projects={projects}
          tasks={tasks}
          updates={updates}
          fillHeight
          onToggleMilestone={(projectId, milestoneId) => toggleMilestone(projectId, milestoneId)}
          onOpenProject={(projectId) => navigate(`/projects/${projectId}`)}
          onOpenTask={(task) => setPreviewTaskId(task.id)}
          onNewUpdate={(projectId) => navigate(`/updates/new?project=${projectId}`)}
          onAddTask={(projectId, milestoneId) => {
            if (!hasPaidPlan) {
              toast('Tasks are locked', 'error', 'Pay to add tasks.')
              return
            }
            setTaskProjectId(projectId)
            setTaskMilestoneId(milestoneId || '')
            setTaskOpen(true)
          }}
        />
      )}

      <Modal
        open={Boolean(previewTask)}
        onClose={() => {
          setPreviewTaskId(null)
          setConfirmDeleteId('')
        }}
        title={previewTask?.title || 'Task info'}
        description={
          previewProject
            ? `${previewProject.name}${previewMilestone ? ` · ${previewMilestone.label}` : ''}`
            : undefined
        }
        footer={
          previewTask ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={CheckCircle2}
                onClick={() =>
                  updateTask(previewTask.id, {
                    status: previewTask.status === 'Completed' ? 'To do' : 'Completed',
                  })
                }
              >
                {previewTask.status === 'Completed' ? 'Reopen' : 'Mark complete'}
              </Button>
              {confirmDeleteId === previewTask.id ? (
                <>
                  <Button
                    variant="ghost-danger"
                    size="sm"
                    icon={Trash2}
                    onClick={() => {
                      deleteTask(previewTask.id)
                      setConfirmDeleteId('')
                      setPreviewTaskId(null)
                    }}
                  >
                    Confirm delete
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId('')}>
                    Keep
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost-danger"
                  size="sm"
                  icon={Trash2}
                  onClick={() => setConfirmDeleteId(previewTask.id)}
                >
                  Delete
                </Button>
              )}
              <span className="modal__footer-spacer" />
              <Button variant="secondary" onClick={() => setPreviewTaskId(null)}>Close</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const target = previewTask.projectId
                    ? `/projects/${previewTask.projectId}/tasks/${previewTask.id}`
                    : `/tasks/${previewTask.id}`
                  setPreviewTaskId(null)
                  navigate(target)
                }}
              >
                Open full details <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </>
          ) : null
        }
      >
        {previewTask ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Badge tone={STATUS_TONE[previewTask.status] || 'gray'} dot>{previewTask.status}</Badge>
              <Badge tone={PRIORITY_TONE[previewTask.priority] || 'gray'}>{previewTask.priority}</Badge>
              {previewTask.due ? (
                <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <CalendarDays size={12} aria-hidden="true" /> Due {formatDue(previewTask.due)}
                </span>
              ) : null}
            </div>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
              {previewTask.description?.trim() || 'No description added yet. Open full details to add notes, checklist items, or GitHub refs.'}
            </p>
          </div>
        ) : null}
      </Modal>

      <TaskDialog
        open={taskOpen}
        onClose={() => {
          setTaskOpen(false)
          setTaskProjectId(null)
          setTaskMilestoneId('')
        }}
        task={null}
        defaultProjectId={taskProjectId ?? projects[0]?.id}
        defaultMilestoneId={taskMilestoneId}
      />
    </div>
  )
}
