import { apiRequest } from './api'

function emitAiUsage(res) {
  if (typeof window === 'undefined' || !res) return res
  const hasInfo = res.aiLimit !== undefined || res.aiRemaining !== undefined || res.byok !== undefined
  if (!hasInfo) return res
  const byok = Boolean(res.byok)
  const limit = typeof res.aiLimit === 'number' ? res.aiLimit : null
  const remaining = typeof res.aiRemaining === 'number' ? res.aiRemaining : null
  const unlimited = byok || limit === null || limit >= 999
  const used = !unlimited && limit !== null && remaining !== null ? Math.max(0, limit - remaining) : 0
  window.dispatchEvent(
    new CustomEvent('tusk:ai-usage', {
      detail: { used, limit: unlimited ? null : limit, remaining: unlimited ? null : remaining, byok, unlimited },
    }),
  )
  return res
}

export const assistantService = {
  chat({ message, projectId = null, history = [] }) {
    return apiRequest('/assistant/chat', {
      method: 'POST',
      body: { message, projectId, history },
    }).then(emitAiUsage)
  },

  draftTask({ prompt, projectName = '' }) {
    return apiRequest('/assistant/draft-task', {
      method: 'POST',
      body: { prompt, projectName },
    }).then(emitAiUsage)
  },

  draftTasks({ projectId = '', milestoneLabel, projectName = '', projectDescription = '', prompt = '', existingTitles = [], kind = 'tasks' }) {
    return apiRequest('/assistant/draft-tasks', {
      method: 'POST',
      body: { projectId, milestoneLabel, projectName, projectDescription, prompt, existingTitles, kind },
    }).then(emitAiUsage)
  },

  draftAgentPrompt({ title = '', description = '', projectId = '', projectName = '', milestoneLabel = '', priority = '' }) {
    return apiRequest('/assistant/draft-agent-prompt', {
      method: 'POST',
      body: { title, description, projectId, projectName, milestoneLabel, priority },
      loadingLabel: 'Generating prompt…',
    }).then(emitAiUsage)
  },

  analyzeRepo(repoUrl) {
    return apiRequest('/assistant/analyze-repo', {
      method: 'POST',
      body: { repoUrl },
    }).then(emitAiUsage)
  },
}
