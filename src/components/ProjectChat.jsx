import { useEffect, useRef, useState } from 'react'
import { MessageSquare, SendHorizontal } from 'lucide-react'
import { useApp } from '../state/store'
import { formatDateTime } from '../lib/derive'
import { Badge } from './ui'

export function ProjectChat({ project, role = 'developer', messagesOverride, onSend }) {
  const { messages, sendProjectMessage, profile } = useApp()
  const [draft, setDraft] = useState('')
  const scrollRef = useRef(null)
  const isClient = role === 'client'
  const thread = messagesOverride ?? messages.filter((item) => item.projectId === project.id)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [thread.length])

  const send = () => {
    const text = draft.trim()
    if (!text) return
    const payload = {
      projectId: project.id,
      senderRole: role,
      senderName: isClient ? project.client : (profile?.name || 'Developer'),
      text,
    }
    if (onSend) onSend(payload)
    else sendProjectMessage(payload)
    setDraft('')
  }

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send()
    }
  }

  return (
    <div className="pchat">
      <div className="pchat__head">
        <div className="pchat__who">
          <span className="pchat__icon" aria-hidden="true">
            <MessageSquare size={16} />
          </span>
          <div>
            <p className="pchat__title">{isClient ? `Chat with your team` : `Chat with ${project.client}`}</p>
            <p className="pchat__meta">{project.name} · Synced locally across workspace &amp; client view</p>
          </div>
        </div>
        <Badge tone={isClient ? 'blue' : 'gray'}>{isClient ? 'Client' : 'Developer'}</Badge>
      </div>

      <div className="pchat__scroll" ref={scrollRef}>
        {thread.length === 0 ? (
          <div className="pchat__empty">
            <MessageSquare size={22} aria-hidden="true" />
            <p className="pchat__empty-title">No messages yet</p>
            <p className="pchat__empty-desc">
              {isClient
                ? 'Send a note or question directly to your development team.'
                : `Send a direct message to ${project.client}. Messages appear in their Client View too.`}
            </p>
          </div>
        ) : (
          <div className="pchat__list">
            {thread.map((msg) => {
              const mine = msg.senderRole === role
              return (
                <div key={msg.id} className={`pchat__msg ${mine ? 'is-mine' : 'is-theirs'}`}>
                  <div className="pchat__msg-head">
                    <span className="pchat__sender">{mine ? 'You' : msg.senderName}</span>
                    <span className="pchat__role">{msg.senderRole === 'client' ? 'Client' : 'Developer'}</span>
                  </div>
                  <div className="pchat__bubble">{msg.text}</div>
                  <span className="pchat__time">{formatDateTime(msg.createdAt)}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="pchat__composer-wrap">
        <div className="composer">
          <textarea
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={isClient ? 'Message your development team…' : `Message ${project.client}…`}
            aria-label="Write a message"
          />
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={send}
            disabled={!draft.trim()}
            aria-label="Send message"
          >
            <SendHorizontal size={14} aria-hidden="true" />
            Send
          </button>
        </div>
      </div>
    </div>
  )
}
