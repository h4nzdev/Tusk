import { useState } from 'react'
import { FileText, ListChecks, Sparkles } from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { AssistantChat } from '../components/AssistantChat'
import { Badge, DemoTag, Select } from '../components/ui'
import { Button, EmptyState } from '../components/ui'
import { FolderClosed } from 'lucide-react'

export function Assistant() {
  const { projects, tasks, updates, profile } = useApp()
  const { query } = useRouter()
  const [projectId, setProjectId] = useState(
    query.project && projects.some((project) => project.id === query.project) ? query.project : (projects[0]?.id ?? ''),
  )
  const project = projects.find((item) => item.id === projectId)
  const repoCount = project?.repo?.connected ? 0 : 0
  const projectTasks = tasks.filter((task) => task.projectId === projectId)
  const projectUpdates = updates.filter((update) => update.projectId === projectId)
  const { navigate } = useRouter()
  if (projects.length===0) return (<div className="page"><EmptyState icon={FolderClosed} title="Create a project first" description="The assistant answers from your projects, tasks and updates. Create a project to get started." action={<Button variant="primary" onClick={() => navigate('/projects')}>Create a project</Button>} /></div>)

  return (
    <div className="page page--assistant">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">AI assistant</p>
          <h1 className="page-title">Ask about your projects</h1>
          <p className="page-head__desc">
            Explain progress in plain language using updates, tasks and repository activity.
          </p>
        </div>
        <div className="page-head__actions">
          <Select
            value={projectId}
            onChange={setProjectId}
            options={projects.map((item) => ({ value: item.id, label: item.name }))}
            aria-label="Choose project context"
          />
        </div>
      </header>

      <div className="assistant-layout">
        <div className="card card--flush assistant-card">
          <AssistantChat key={projectId} projectId={projectId} />
        </div>

        <aside className="assistant-side">
          <section className="card">
            <div className="assistant-side__head">
              <h2 className="card__title">Context</h2>
              <DemoTag>Sample</DemoTag>
            </div>
            <p className="card__desc">Answers cite the data currently in the demo workspace.</p>
            <ul className="context-list">
              <li>
                <span className="context-list__icon"><ListChecks size={14} aria-hidden="true" /></span>
                <span>{projectTasks.length} tasks</span>
                <Badge tone="gray">{projectTasks.filter((task) => task.status === 'Completed').length} done</Badge>
              </li>
              <li>
                <span className="context-list__icon"><FileText size={14} aria-hidden="true" /></span>
                <span>{projectUpdates.length} {projectUpdates.length === 1 ? 'update' : 'updates'}</span>
                <Badge tone="gray">{projectUpdates.filter((update) => update.status === 'published').length} published</Badge>
              </li>
              <li>
                <span className="context-list__icon"><GithubIcon size={14} aria-hidden="true" /></span>
                <span>{repoCount} GitHub items</span>
                <Badge tone="gray">Demo</Badge>
              </li>
            </ul>
            <p className="card__footnote">
              <Sparkles size={12} aria-hidden="true" /> {project?.client} · {project?.name}
            </p>
          </section>

          <section className="card">
            <h2 className="card__title">What works today</h2>
            <ul className="checklist">
              <li>Suggested questions produce relevant mock answers</li>
              <li>Answers show their supporting sources</li>
              <li>Progress cards, task lists, timelines and repo summaries render inline</li>
              <li>Conversation is reset when you switch projects</li>
            </ul>
          </section>

          <section className="card card--accent">
            <h2 className="card__title">Not connected</h2>
            <p className="card__desc">
              No language model or retrieval pipeline is wired up. Responses are predefined fixtures in
              <span className="mono"> src/data/mock.js</span>. The UI is ready for a real assistant endpoint when one exists.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
