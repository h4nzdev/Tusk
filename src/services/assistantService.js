import { apiRequest } from './api'

export const assistantService = {
  chat({ message, projectId = null, history = [] }) {
    return apiRequest('/assistant/chat', {
      method: 'POST',
      body: { message, projectId, history },
    })
  },

  draftTask({ prompt, projectName = '' }) {
    return apiRequest('/assistant/draft-task', {
      method: 'POST',
      body: { prompt, projectName },
    })
  },

  draftTasks({ milestoneLabel, projectName = '', projectDescription = '', prompt = '', existingTitles = [] }) {
    return apiRequest('/assistant/draft-tasks', {
      method: 'POST',
      body: { milestoneLabel, projectName, projectDescription, prompt, existingTitles },
    })
  },
}
