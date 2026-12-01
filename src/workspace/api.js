import config from './config.json'

function coreOrigin() {
  const configured = import.meta.env.VITE_CORE_API_URL
  if (!configured) return window.location.origin
  const url = new URL(configured)
  const local = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (!(url.protocol === 'https:' || (local && url.protocol === 'http:'))
      || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('The Core API origin is incorrectly configured.')
  }
  return url.origin
}

export function getValue(object, path) {
  return path?.split('|').map(key => key.split('.').reduce((node, part) => node?.[part], object))
    .find(value => value !== undefined && value !== null && value !== '')
}

export function resolveSchema(schema = {}) {
  if (!schema) return {}
  if (schema.$ref) return { ...config.schemas[schema.$ref.split('/').at(-1)], ...schema, $ref: undefined }
  return schema
}

export function missingParams(op, params) {
  return [...op.path.matchAll(/\{([a-z_]+)\}/g)]
    .map(([, key]) => key).filter(key => params[key] === undefined || params[key] === '')
}

export class ApiError extends Error {
  constructor(message, status, requestId) {
    super(message)
    this.status = status
    this.requestId = requestId
  }
}

export async function call(id, { token, params = {}, query = {}, body, etag, key, signal } = {}) {
  const op = config.operations[id]
  if (op.auth && !token) throw new ApiError('Sign in to access this workspace.', 401)
  if (missingParams(op, params).length) throw new Error('Select the related record first.')
  const path = op.path.replace(/\{([a-z_]+)\}/g, (_, field) => encodeURIComponent(params[field]))
  const url = new URL(path, coreOrigin())
  for (const [name, value] of Object.entries(query)) {
    if (value !== '' && value !== undefined && value !== null) url.searchParams.set(name, value)
  }
  const headers = new Headers({ Accept: op.binary ? '*/*' : 'application/json' })
  if (op.auth) headers.set('Authorization', 'Bearer ' + token)
  if (etag) headers.set('If-Match', etag)
  if (key) headers.set('Idempotency-Key', key)
  let payload
  if (body !== undefined) {
    if (op.contentType === 'multipart/form-data') {
      payload = new FormData()
      for (const [field, value] of Object.entries(body)) payload.append(field, value)
    } else if (op.contentType === 'application/octet-stream') {
      headers.set('Content-Type', op.contentType)
      payload = body
    } else {
      headers.set('Content-Type', 'application/json')
      payload = JSON.stringify(body)
    }
  }
  const response = await fetch(url, {
    method: op.method, headers, body: payload, signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
  })
  const type = response.headers.get('Content-Type') || ''
  const json = type.includes('json')
  const data = response.status === 204 ? null
    : json ? await response.json()
      : response.ok && op.binary ? await response.blob() : null
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error
      : response.status === 403 ? 'You do not have permission for this action.'
        : response.status === 404 ? 'This record or feature is unavailable.'
          : `Core returned HTTP ${response.status}.`
    throw new ApiError(message, response.status, data?.requestId || response.headers.get('X-Request-ID'))
  }
  if (!json && !op.binary && response.status !== 204) {
    throw new Error('Core returned an unexpected response. Check the API origin.')
  }
  return { data, etag: response.headers.get('ETag'), headers: response.headers }
}

export function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
