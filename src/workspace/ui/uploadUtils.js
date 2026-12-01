export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

export function formatSpeed(bytesPerSec) {
  const bps = Number(bytesPerSec) || 0
  if (bps <= 0) return '0 KB/s'
  if (bps < 1024 * 1024) return `${Math.max(1, Math.round(bps / 1024))} KB/s`
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`
}

export function formatDuration(seconds) {
  const s = Math.max(0, Number(seconds) || 0)
  if (s < 1) return '< 1s'
  if (s < 60) return `${Math.round(s)}s`
  const mins = Math.floor(s / 60)
  const rem = Math.round(s % 60)
  return `${mins}m ${rem}s`
}

export function computeTransferStats({ loaded, total, startedAt }) {
  const now = performance.now()
  const elapsedSec = Math.max(0.05, (now - startedAt) / 1000)
  const safeTotal = Math.max(Number(total) || 0, Number(loaded) || 0, 1)
  const safeLoaded = Math.min(safeTotal, Math.max(0, Number(loaded) || 0))
  const percent = Math.min(100, Math.round((safeLoaded / safeTotal) * 100))
  const speedBps = safeLoaded / elapsedSec
  const remainingBytes = Math.max(0, safeTotal - safeLoaded)
  const remainingSec = speedBps > 0 ? remainingBytes / speedBps : null
  return {
    loaded: safeLoaded,
    total: safeTotal,
    percent,
    speedBps,
    elapsedSec,
    remainingSec,
  }
}

export function uploadWithProgress(
  url,
  { method = 'POST', token, formData, body, headers = {}, onProgress, signal } = {},
) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload aborted.', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    const startedAt = performance.now()
    xhr.open(method, url, true)
    xhr.withCredentials = false
    xhr.setRequestHeader('Accept', 'application/json')
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    for (const [k, v] of Object.entries(headers)) {
      if (v !== undefined && v !== null && v !== '') {
        xhr.setRequestHeader(k, v)
      }
    }

    const cleanupAbort = () => signal?.removeEventListener('abort', handleAbort)
    const handleAbort = () => {
      xhr.abort()
      cleanupAbort()
      reject(new DOMException('Upload canceled by user.', 'AbortError'))
    }
    if (signal) signal.addEventListener('abort', handleAbort, { once: true })

    xhr.upload.onprogress = event => {
      if (!onProgress) return
      const stats = computeTransferStats({
        loaded: event.loaded,
        total: event.lengthComputable ? event.total : event.loaded,
        startedAt,
      })
      onProgress({
        ...stats,
        stageLabel: stats.percent >= 100 ? 'Finalizing server verification...' : 'Uploading file...',
      })
    }

    xhr.onerror = () => {
      cleanupAbort()
      reject(new Error('Network error while uploading file.'))
    }

    xhr.onload = () => {
      cleanupAbort()
      const durationMs = Math.max(1, Math.round(performance.now() - startedAt))
      const ct = xhr.getResponseHeader('Content-Type') || ''
      let data = null
      if (ct.includes('json') && xhr.responseText) {
        try {
          data = JSON.parse(xhr.responseText)
        } catch {
          data = null
        }
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        const message = typeof data?.error === 'string' ? data.error : `Core returned HTTP ${xhr.status}.`
        const err = new Error(message)
        err.status = xhr.status
        err.code = data?.code
        err.requestId = data?.requestId || xhr.getResponseHeader('X-Request-ID')
        reject(err)
        return
      }
      if (onProgress) {
        const totalSize = formData ? 0 : (body?.size || 0)
        onProgress({
          loaded: totalSize || 1,
          total: totalSize || 1,
          percent: 100,
          speedBps: 0,
          elapsedSec: durationMs / 1000,
          remainingSec: 0,
          stageLabel: `Completed in ${formatDuration(durationMs / 1000)}`,
        })
      }
      resolve({
        data,
        status: xhr.status,
        etag: xhr.getResponseHeader('ETag'),
        requestId: xhr.getResponseHeader('X-Request-ID'),
        durationMs,
      })
    }

    xhr.send(formData || body || null)
  })
}
