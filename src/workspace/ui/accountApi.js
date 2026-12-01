import { detectDocumentInfo } from './DocumentViewer.jsx'
import { uploadWithProgress } from './uploadUtils.js'

export function apiOrigin() {
  const configured = import.meta.env.VITE_CORE_API_URL
  if (!configured) return window.location.origin
  return new URL(configured).origin
}

async function request(path, { token, method = 'GET', body, isForm = false, query = {}, signal } = {}) {
  const url = new URL(path, apiOrigin())
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  }
  const headers = new Headers({ Accept: 'application/json' })
  if (token) headers.set('Authorization', 'Bearer ' + token)
  let payload = body
  if (body !== undefined && !isForm) {
    headers.set('Content-Type', 'application/json')
    payload = JSON.stringify(body)
  }
  const res = await fetch(url, { method, headers, body: payload, signal, credentials: 'omit', cache: 'no-store' })
  const ct = res.headers.get('Content-Type') || ''
  const data = ct.includes('json') ? await res.json() : null
  if (!res.ok) {
    const err = new Error(data?.error || `Core returned HTTP ${res.status}`)
    err.status = res.status
    err.code = data?.code
    throw err
  }
  return data
}

export const getProfile = token => request('/api/v1/account/profile/', { token })
export const updateProfile = (token, body) => request('/api/v1/account/profile/', { token, method: 'PATCH', body })
export const uploadAvatar = (token, file, { onProgress, signal } = {}) => {
  const form = new FormData()
  form.append('file', file)
  if (onProgress || signal) {
    return uploadWithProgress(new URL('/api/v1/account/avatar/', apiOrigin()).href, {
      method: 'POST', token, formData: form, onProgress, signal,
    }).then(r => r.data)
  }
  return request('/api/v1/account/avatar/', { token, method: 'POST', body: form, isForm: true })
}
export const deleteAvatar = token => request('/api/v1/account/avatar/', { token, method: 'DELETE' })

export const getSettings = token => request('/api/v1/account/settings/', { token })
export const updateSettings = (token, body) => request('/api/v1/account/settings/', { token, method: 'PATCH', body })
export const changePassword = (token, body) => request('/api/v1/account/change-password/', { token, method: 'POST', body })

export const getOnboarding = token => request('/api/v1/account/onboarding/', { token })
export const submitOnboarding = (token, { file, documentType, declaredData, onProgress, signal }) => {
  const form = new FormData()
  form.append('file', file)
  form.append('document_type', documentType)
  form.append('declared_data', JSON.stringify(declaredData || {}))
  if (onProgress || signal) {
    return uploadWithProgress(new URL('/api/v1/account/onboarding/', apiOrigin()).href, {
      method: 'POST', token, formData: form, onProgress, signal,
    }).then(r => r.data)
  }
  return request('/api/v1/account/onboarding/', { token, method: 'POST', body: form, isForm: true })
}

export const uploadSchemeMedia = (token, file, { onProgress, signal } = {}) => {
  const form = new FormData()
  form.append('file', file)
  return uploadWithProgress(new URL('/api/v1/schemes/media/', apiOrigin()).href, {
    method: 'POST', token, formData: form, onProgress, signal,
  }).then(r => r.data)
}

export const uploadDirectDocument = (token, { applicationId, docType, customLabel = '', file, onProgress, signal }) => {
  const form = new FormData()
  form.append('application_id', applicationId)
  form.append('doc_type', docType)
  if (customLabel) form.append('custom_label', customLabel)
  form.append('file', file)
  return uploadWithProgress(new URL('/api/v1/documents/upload/', apiOrigin()).href, {
    method: 'POST', token, formData: form, onProgress, signal,
  })
}

export const aiAssist = (token, task, context = {}) =>
  request('/api/v1/ai/assist/', { token, method: 'POST', body: { task, context } })

export const listAdminVerifications = (token, query = {}) =>
  request('/api/v1/admin/verifications/', { token, query })
export const getAdminVerification = (token, userId) =>
  request(`/api/v1/admin/verifications/${encodeURIComponent(userId)}/`, { token })
export const decideAdminVerification = (token, userId, body) =>
  request(`/api/v1/admin/verifications/${encodeURIComponent(userId)}/decision/`, { token, method: 'POST', body })
export const provisionStaff = (token, body) =>
  request('/api/v1/admin/staff/provision/', { token, method: 'POST', body })

export const getAnalyticsOverview = token => request('/api/v1/analytics/overview/', { token })
export const getAgencyOverview = token => request('/api/v1/agencies/overview/', { token })
export const listInbox = (token, query = {}) => request('/api/v1/notifications/inbox/', { token, query })
export const markAllInboxRead = token => request('/api/v1/notifications/inbox/read-all/', { token, method: 'POST', body: {} })

export const listDocumentVault = token => request('/api/v1/documents/vault/', { token })
export const listApplicationMessages = (token, appId) =>
  request(`/api/v1/applications/${encodeURIComponent(appId)}/messages/`, { token })
export const postApplicationMessage = (token, appId, body) =>
  request(`/api/v1/applications/${encodeURIComponent(appId)}/messages/`, { token, method: 'POST', body: { body } })

export const matchSchemes = (token, query = {}) => request('/api/v1/schemes/match/', { token, query })
export const listShortlist = token => request('/api/v1/schemes/shortlist/', { token })
export const addShortlist = (token, code) =>
  request(`/api/v1/schemes/shortlist/${encodeURIComponent(code)}/`, { token, method: 'POST', body: {} })
export const removeShortlist = (token, code) =>
  request(`/api/v1/schemes/shortlist/${encodeURIComponent(code)}/`, { token, method: 'DELETE' })

export async function fetchAuthBlobUrl(token, path) {
  const url = new URL(path, apiOrigin())
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, credentials: 'omit' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}

export async function fetchAuthDocument(token, path, { fileName = '', mimeType = '' } = {}) {
  const url = new URL(path, apiOrigin())
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, credentials: 'omit' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const blob = await res.blob()
  const info = await detectDocumentInfo(blob, {
    fallbackName: fileName,
    fallbackMime: mimeType,
    headers: res.headers,
  })
  return {
    blob,
    url: URL.createObjectURL(blob),
    fileName: info.fileName,
    mimeType: info.mimeType,
  }
}
