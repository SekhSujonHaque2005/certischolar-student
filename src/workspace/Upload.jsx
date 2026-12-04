import { useEffect, useId, useRef, useState } from 'react'
import { CloudUpload } from 'lucide-react'
import config from './config.json'
import { call } from './api.js'
import { label } from './Fields.jsx'
import DropUploadField from './ui/DropUploadField.jsx'
import AgentProgress, { useAgentProgress } from './ui/AgentProgress.jsx'
import { computeTransferStats } from './ui/uploadUtils.js'
import { AriaListbox } from './ui/RadixUI.jsx'

const mimeTypes = ['application/pdf', 'image/png', 'image/jpeg']
const byteLimit = 10 * 1024 * 1024

async function sha256(file) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

function loadReceipt(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key))
  } catch {
    return null
  }
}

function saveReceipt(key, value) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
  } catch { /* The active upload can continue without browser storage. */ }
}

export default function Upload({ context, runtime }) {
  const field = useId()
  const [type, setType] = useState('')
  const [file, setFile] = useState(null)
  const [state, setState] = useState(null)
  const controller = useRef(null)
  const working = useRef(null)
  const ready = Boolean(runtime.token && context.params.application_id)
  const types = config.operations.uploadDocument?.body?.properties?.doc_type?.enum || []
  const uploadSteps = [
    'Compute SHA-256 integrity hash',
    'Transfer encrypted file chunks',
    'Finalize server storage & scan',
    'Run OCR extraction & field matching',
  ]
  const agentProgress = useAgentProgress(uploadSteps, Boolean(state?.busy), { stepIntervalMs: 1400 })
  useEffect(() => () => controller.current?.abort(), [])

  async function upload(event) {
    event.preventDefault()
    if (!file || !type || !ready || working.current?.busy) return
    if (!mimeTypes.includes(file.type) || file.size > byteLimit || !file.size) {
      setState({ error: 'Choose a PDF, PNG, or JPEG file no larger than 10 MiB.' })
      return
    }
    const active = new AbortController()
    controller.current = active
    working.current = { ...working.current, busy: true }
    setState({ busy: true, bytes: 0 })
    const request = { token: runtime.token, params: context.params, signal: active.signal }
    try {
      const digest = await sha256(file)
      if (active.signal.aborted) return
      const scope = ['cs-upload', runtime.claims?.user_id, context.params.application_id, type, digest].join(':')
      const prior = working.current?.scope === scope ? working.current : loadReceipt(scope)
      let session
      if (prior?.id) {
        try {
          const result = await call('getDocumentUpload', { ...request, params: { ...request.params, upload_id: prior.id } })
          session = result.data
        } catch (error) {
          if (![404, 410].includes(error.status)) throw error
          saveReceipt(scope, null)
        }
      }
      let key = session ? prior.key : crypto.randomUUID()
      if (!session) {
        if (prior?.key && !prior.id) key = prior.key
        working.current = { busy: true, scope, key }
        saveReceipt(scope, { key })
        let result
        try {
          result = await call('beginDocumentUpload', {
            ...request, key, body: {
              doc_type: type, file_name: file.name, mime_type: file.type, sha256: digest, size: file.size,
            },
          })
        } catch (error) {
          if (error.status === 410) {
            saveReceipt(scope, null)
            working.current = null
          }
          throw error
        }
        session = result.data
      }
      if (!session?.id || session.expectedSize !== file.size || !Number.isSafeInteger(session.nextOffset) ||
          session.nextOffset < 0 || session.nextOffset > file.size ||
          !Number.isSafeInteger(session.chunkSize) || session.chunkSize <= 0) {
        throw new Error('Core returned an invalid upload session.')
      }
      const receipt = { scope, id: session.id, key }
      working.current = { ...receipt, busy: true }
      saveReceipt(scope, receipt)
      const params = { ...request.params, upload_id: session.id }
      let offset = session.nextOffset
      setState({ busy: true, bytes: offset, progress: computeTransferStats({ loaded: offset, total: file.size, startedAt: performance.now() }) })
      const startedAt = performance.now()
      while (offset < file.size) {
        const end = Math.min(offset + session.chunkSize, file.size)
        const result = await call('putDocumentUploadChunk', {
          ...request, params: { ...params, offset }, body: file.slice(offset, end),
        })
        if (result.data?.nextOffset !== end) throw new Error('Upload progress changed. Resume the upload.')
        offset = end
        setState({
          busy: true,
          bytes: offset,
          progress: {
            ...computeTransferStats({ loaded: offset, total: file.size, startedAt }),
            stageLabel: offset >= file.size ? 'Finalizing server verification...' : 'Uploading encrypted chunks...',
          },
        })
      }
      const etag = context.etags.getApplication
      await call('completeDocumentUpload', { ...request, params, etag })
      saveReceipt(scope, null)
      working.current = null
      if (!active.signal.aborted) {
        setState({
          done: true,
          completedMeta: { fileName: file.name, durationMs: Math.round(performance.now() - startedAt) },
        })
        setFile(null)
        runtime.refresh()
      }
    } catch (error) {
      if (!active.signal.aborted) setState({ error: error.message, requestId: error.requestId })
    } finally {
      if (working.current) working.current.busy = false
    }
  }

  async function cancel() {
    const current = working.current
    if (!current?.id || current.busy || !window.confirm('Cancel this staged upload?')) return
    const active = new AbortController()
    controller.current = active
    setState({ busy: true, bytes: 0 })
    try {
      await call('cancelDocumentUpload', {
        token: runtime.token, params: { ...context.params, upload_id: current.id }, signal: active.signal,
      })
      saveReceipt(current.scope, null)
      working.current = null
      setState({ canceled: true })
    } catch (error) {
      if (!active.signal.aborted) setState({ error: error.message })
    }
  }

  return <form className="cs-edit" onSubmit={upload}>
    <fieldset className="cs-action-fields" disabled={!ready || state?.busy}>
      <div className="cs-fields">
        <div className="cs-input">
          <label id={field + '-type-lbl'} htmlFor={field + '-type'}>Document type</label>
          <AriaListbox
            id={field + '-type'}
            labelId={field + '-type-lbl'}
            value={type}
            options={types.map(item => ({ value: item, label: label(item.toLowerCase()) }))}
            placeholder="Choose document type"
            onChange={val => {
              setState(null)
              setType(val)
            }}
          />
        </div>
        <div className="cs-full">
          <DropUploadField
            id={field + '-file'}
            label="Original document"
            hint="PDF, PNG, or JPEG up to 10 MiB"
            accept={mimeTypes.join(',')}
            maxBytes={byteLimit}
            file={file}
            required
            disabled={!ready || state?.busy}
            progress={state?.busy ? (state.progress || { active: true, loaded: state.bytes || 0, total: file?.size || 1, percent: file ? Math.floor((state.bytes || 0) / file.size * 100) : 0 }) : null}
            completedMeta={state?.done ? state.completedMeta : null}
            onFileSelect={picked => { setState(null); agentProgress.reset(); setFile(picked) }}
            onClear={() => { setState(null); agentProgress.reset(); setFile(null) }}
            onCancelUpload={() => controller.current?.abort()}
          />
          {agentProgress.visible && (
            <div style={{ marginTop: 10 }}>
              <AgentProgress
                steps={uploadSteps}
                activeIndex={agentProgress.activeIndex}
                status={state?.error ? 'error' : agentProgress.status}
                completionMs={agentProgress.completionMs}
                errorMessage={state?.error || ''}
              />
            </div>
          )}
        </div>
      </div>
      <button className="cs-button cs-primary" type="submit" disabled={!file}><CloudUpload size={16} />
        {state?.error && working.current?.id ? 'Resume upload' : 'Upload file'}</button>
      {working.current?.id && <button className="cs-button" type="button" onClick={cancel}>Cancel staged upload</button>}
    </fieldset>
    {state?.error && <div role="alert" className="cs-notice cs-error">{state.error}{state.requestId && <small>Request ID {state.requestId}</small>}</div>}
    {state?.canceled && <div role="status" className="cs-notice">Staged upload canceled.</div>}
    {state?.done && <div role="status" className="cs-notice cs-success">Document received by Core. Processing status appears in document history.</div>}
  </form>
}
