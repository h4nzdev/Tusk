import { ArrowRight, FileText, GitPullRequest, ImageIcon, ListChecks } from 'lucide-react'
import { formatDate } from '../lib/derive'
import { Badge } from './ui'

export function UpdateBody({ update, compact = false }) {
  const sections = [
    { title: 'Completed', items: update.completed, tone: 'green' },
    { title: 'In progress', items: update.inProgress, tone: 'blue' },
    { title: 'Blockers & pending', items: update.blockers, tone: 'orange' },
  ].filter((section) => section.items?.length)

  return (
    <div className={`update-body ${compact ? 'update-body--compact' : ''}`}>
      {update.summary ? <p className="update-body__summary">{update.summary}</p> : null}
      <div className="update-body__sections">
        {sections.map((section) => (
          <section key={section.title} className="update-section">
            <h4 className={`update-section__title update-section__title--${section.tone}`}>
              <span className="update-section__marker" aria-hidden="true" />
              {section.title}
              <span className="update-section__count">{section.items.length}</span>
            </h4>
            <ul className="update-section__list">
              {section.items.map((item) => (
                <li key={item}>
                  <span className="update-section__bullet" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {update.attachments?.length ? (
        <div className="update-attachments">
          {update.attachments.map((name) => (
            <div className="attachment" key={name}>
              <span className="attachment__thumb"><ImageIcon size={16} aria-hidden="true" /></span>
              <span className="attachment__name">{name}</span>
              <span className="attachment__meta">Placeholder</span>
            </div>
          ))}
        </div>
      ) : null}
      {update.relatedTaskIds?.length || update.githubRefs?.length ? (
        <div className="update-links">
          {update.relatedTaskIds?.length ? (
            <span className="update-links__group">
              <ListChecks size={12} aria-hidden="true" />
              {update.relatedTaskIds.length} linked tasks
            </span>
          ) : null}
          {update.githubRefs?.map((ref) => (
            <span className="update-links__group update-links__group--mono" key={ref}>
              <GitPullRequest size={12} aria-hidden="true" />
              {ref}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function UpdateCard({ update, project, onOpen, onPublish }) {
  const milestone = project?.milestones?.find((m) => m.id === update.milestoneId) ?? null
  return (
    <article className="update-card">
      <span className="update-card__icon" aria-hidden="true">
        <FileText size={17} />
      </span>
      <div className="update-card__main">
        <div className="update-card__head">
          <span className="update-card__project">{project?.name ?? 'Project'}</span>
          {milestone ? <Badge tone="blue">{milestone.label}</Badge> : null}
          <Badge tone={update.status === 'published' ? 'green' : 'orange'} dot>
            {update.status === 'published' ? 'Published' : 'Draft'}
          </Badge>
        </div>
        <h3 className="update-card__title">{update.title || 'Untitled update'}</h3>
        <p className="update-card__summary">{update.summary || 'No summary yet.'}</p>
        <div className="update-card__meta">
          <span>{update.author}</span>
          <span aria-hidden="true">·</span>
          <span>
            {update.status === 'published'
              ? `Published ${formatDate(update.publishedAt, { withYear: true })}`
              : `Edited ${formatDate(update.updatedAt, { withYear: true })}`}
          </span>
          <span aria-hidden="true">·</span>
          <span>{[...update.completed, ...update.inProgress, ...update.blockers].length} notes</span>
        </div>
      </div>
      <div className="update-card__actions">
        {update.status === 'draft' && onPublish ? (
          <button type="button" className="link-btn" onClick={() => onPublish(update)}>Publish</button>
        ) : null}
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpen(update)}>
          {update.status === 'published' ? 'Open' : 'Edit'}
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}
