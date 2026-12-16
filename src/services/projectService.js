import { apiRequest } from './api'

export const projectService = {
  list() {
    return apiRequest('/projects')
  },

  get(id) {
    return apiRequest(`/projects/${id}`)
  },

  create(payload) {
    return apiRequest('/projects', { method: 'POST', body: payload })
  },

  update(id, patch) {
    return apiRequest(`/projects/${id}`, { method: 'PATCH', body: patch })
  },

  remove(id) {
    return apiRequest(`/projects/${id}`, { method: 'DELETE' })
  },

  addMilestone(projectId, label) {
    return apiRequest(`/projects/${projectId}/milestones`, {
      method: 'POST',
      body: { label },
    })
  },

  toggleMilestone(projectId, milestoneId) {
    return apiRequest(`/projects/${projectId}/milestones/${milestoneId}/toggle`, {
      method: 'PATCH',
    })
  },

  removeMilestone(projectId, milestoneId) {
    return apiRequest(`/projects/${projectId}/milestones/${milestoneId}`, {
      method: 'DELETE',
    })
  },

  reorderMilestones(projectId, milestoneIds) {
    return apiRequest(`/projects/${projectId}/milestones/reorder`, {
      method: 'PATCH',
      body: { milestoneIds },
    })
  },

  inviteCollaborator(projectId, identifier) {
    return apiRequest(`/projects/${projectId}/collaborators`, {
      method: 'POST',
      body: { identifier },
    })
  },

  removeCollaborator(projectId, userId) {
    return apiRequest(`/projects/${projectId}/collaborators/${userId}`, {
      method: 'DELETE',
    })
  },
}
