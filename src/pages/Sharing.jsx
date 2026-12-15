import { useState } from 'react'
import { ShieldCheck, Users } from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { SharePanel } from '../components/SharePanel'
import { Badge, Button, DemoTag, EmptyState } from '../components/ui'
import { Share2 } from 'lucide-react'

export function Sharing() {
  const { projects, sharing } = useApp()
  const { query, navigate } = useRouter()
  const [projectId, setProjectId] = useState(
    query.project && projects.some((project) => project.id === query.project) ? query.project : (projects[0]?.id ?? ''),
  )

  if (projects.length===0) return (<div className="page"><header className="page-head"><div className="page-head__text"><p className="eyebrow">Client access</p><h1 className="page-title">Shared Access</h1><p className="page-head__desc">Read-only progress links for clients. Links are mock previews; access control ships with the backend.</p></div><div className="page-head__actions"><DemoTag>Frontend-only</DemoTag></div></header><EmptyState icon={Share2} title="No projects to share" description="Create a project first, then you can share a client preview link." action={<Button variant="primary" onClick={() => navigate('/projects')}>Create a project</Button>} /></div>)
  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Client access</p>
          <h1 className="page-title">Shared Access</h1>
          <p className="page-head__desc">
            Read-only progress links for clients. Links are mock previews; access control ships with the backend.
          </p>
        </div>
        <div className="page-head__actions">
          <DemoTag>Frontend-only</DemoTag>
        </div>
      </header>

      <div className="share-picker" role="tablist" aria-label="Choose a project to share">
        {projects.map((project) => {
          const settings = sharing[project.id]
          const active = project.id === projectId
          const on = settings?.enabled && !settings.revoked
          return (
            <button
              key={project.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`share-picker__item ${active ? 'is-active' : ''}`}
              onClick={() => setProjectId(project.id)}
            >
              <span className={`share-picker__dot share-picker__dot--${project.accent}`} aria-hidden="true" />
              <span className="share-picker__body">
                <span className="share-picker__name">{project.name}</span>
                <span className="share-picker__client">{project.client}</span>
              </span>
              <Badge tone={on ? 'green' : 'gray'} dot>{on ? 'Active' : 'Off'}</Badge>
            </button>
          )
        })}
      </div>

      <section className="card card--flush share-banner">
        <span className="share-banner__icon"><ShieldCheck size={18} aria-hidden="true" /></span>
        <div>
          <p className="share-banner__title">How sharing is protected</p>
          <p className="card__desc">
            This demo stores sharing settings in local state. A real implementation needs server-issued tokens,
            passcode hashing, expiration enforcement and view-only authorization before any link is safe to send.
          </p>
        </div>
        <span className="share-banner__tag"><Users size={13} aria-hidden="true" /> Client-safe view available</span>
      </section>

      <SharePanel key={projectId} projectId={projectId} />
    </div>
  )
}
