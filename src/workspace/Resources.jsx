import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRight, ChevronRight, CircleAlert, FileText, Search } from 'lucide-react'
import config from './config.json'
import { call, getValue, missingParams, resolveSchema, saveFile } from './api.js'
import { decodeValue, defaults, Fields, formSchema, label } from './Fields.jsx'
import { AriaListbox } from './ui/RadixUI.jsx'
import AgentProgress, { useAgentProgress } from './ui/AgentProgress.jsx'
import ApplicationTrack from './ApplicationTrack.jsx'
import ApplicationChat from './ui/ApplicationChat.jsx'
import DocumentViewer, { detectDocumentInfo } from './ui/DocumentViewer.jsx'
import EligibilityCheck from './EligibilityCheck.jsx'

const EMPTY = {}
const Upload = lazy(() => import('./Upload.jsx'))
const statusKeys = ['status', 'state', 'outcome', 'result', 'readAt']
const headingKeys = ['title', 'definition.title', 'applicationNumber', 'name', 'subject', 'fileName', 'fieldName',
  'schemeCode', 'label', 'code', 'category', 'kind', 'opportunity.title']

export function rowTitle(row) {
  return typeof row === 'object' && row !== null
    ? getValue(row, headingKeys.join('|')) || getValue(row, 'scheme.title|source|id') || 'Record' : label(row)
}

function statusOf(row) {
  for (const name of statusKeys) {
    if (name === 'readAt' && Object.hasOwn(row, name)) return row.readAt ? 'Read' : 'Unread'
    if (typeof row[name] === 'string') return row[name]
  }
  if (typeof row.isOpen === 'boolean') return row.isOpen ? 'Open' : 'Closed'
  if (typeof row.active === 'boolean') return row.active ? 'Active' : 'Inactive'
}

function display(value, name) {
  if (value === null || value === '') return 'None'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return new Intl.NumberFormat('en-IN').format(value)
  if (typeof value !== 'string') return String(value)
  if (/^\d{4}-\d\d-\d\d(?:T|$)/.test(value) && !Number.isNaN(new Date(value).getTime())) {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium', ...(value.includes('T') ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Kolkata',
    }).format(new Date(value))
  }
  if (statusKeys.includes(name) || ['docType', 'role'].includes(name)) return label(value)
  return value
}

export function Notice({ children, action, kind = 'empty' }) {
  return <div className={`cs-notice cs-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    {kind === 'error' && <CircleAlert size={18} />} <div>{children}</div>{action}
  </div>
}

function ErrorNotice({ error, retry, children }) {
  return <Notice kind="error" action={retry && <button className="cs-button cs-small" type="button" onClick={retry}>Retry</button>}>
    <strong>{error.message}</strong>
    {error.requestId && <small>Request ID {error.requestId}</small>}
    {children}
  </Notice>
}

function Status({ status }) {
  if (!status) return null
  const mood = /reject|revok|fail|expir|closed|inactiv/i.test(status) ? 'muted'
    : /approv|pass|accept|verifi|publish|award|complete|open|consistent/i.test(status) ? 'success' : 'attention'
  return <span className={`cs-status cs-${mood}`}>{label(status.toLowerCase())}</span>
}

function Value({ value, name, depth }) {
  if (typeof value === 'object' && value !== null && depth < 4) {
    if (Array.isArray(value)) {
      if (!value.length) return 'None'
      if (value.every(item => typeof item !== 'object' || item === null)) {
        return <ul className="cs-tags">{value.map((item, index) => <li key={index}>{display(item, name)}</li>)}</ul>
      }
      return <ul className="cs-nested-list">{value.map((item, index) => <li key={index}><Value value={item} name={name} depth={depth + 1} /></li>)}</ul>
    }
    return <Record value={value} depth={depth + 1} />
  }
  if (typeof value === 'object' && value !== null) return <pre className="cs-json">{JSON.stringify(value, null, 2)}</pre>
  if (typeof value === 'string' && /url$/i.test(name)) {
    try {
      const url = new URL(value)
      if (url.protocol === 'https:' && !url.username && !url.password) return <a href={url.href} target="_blank" rel="noreferrer">{url.hostname} <ArrowRight size={13} /></a>
    } catch { /* The value remains plain text. */ }
  }
  return display(value, name)
}

function Record({ value, depth = 0, omit = [] }) {
  if (value === null || value === undefined) return <Notice>No details have been recorded.</Notice>
  if (Array.isArray(value) || typeof value !== 'object') return <Value value={value} depth={depth} name="value" />
  const entries = Object.entries(value).filter(([key, data]) => !omit.includes(key) && data !== undefined)
  if (!entries.length) return <Notice>No details have been recorded.</Notice>
  return <dl className="cs-record">{entries.map(([name, data]) => <div key={name} className={typeof data === 'object' && data !== null || typeof data === 'string' && data.length > 130 ? 'cs-full' : undefined}>
    <dt>{label(name)}</dt><dd><Value name={name} value={data} depth={depth} /></dd>
  </div>)}</dl>
}

function isVisible(options, row) {
  if (!row) return !options.when
  if (options.hide && Object.entries(options.hide).every(([name, expected]) =>
    expected === true ? Boolean(getValue(row, name)) : getValue(row, name) === expected)) return false
  return Object.entries(options.when || {}).every(([name, expected]) =>
    [].concat(expected).includes(getValue(row, name)))
}

function childContext(context, bindings, row, opId, etag) {
  const params = { ...context.params }
  for (const [name, path] of Object.entries(bindings || {})) {
    const value = getValue(row, path)
    if (value !== undefined) params[name] = value
  }
  const etags = etag ? { ...context.etags, [opId]: etag } : context.etags
  return { ...context, params, etags, row }
}

function useRead(id, token, paramsKey, queryKey, epoch) {
  const [version, refresh] = useState(0)
  const [result, setResult] = useState(null)
  const scope = JSON.stringify([id, paramsKey, queryKey])
  const key = JSON.stringify([scope, epoch, version])
  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    call(id, { token, params: JSON.parse(paramsKey), query: JSON.parse(queryKey), signal: controller.signal })
      .then(payload => { if (!controller.signal.aborted) setResult({ scope, key, ...payload }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ scope, key, error }) })
    return () => controller.abort()
  }, [id, token, paramsKey, queryKey, scope, key])
  return {
    ...(result?.key === key || (result?.scope === scope && result.data !== undefined)
      ? result : { loading: Boolean(id) }),
    refresh: () => refresh(value => value + 1),
  }
}

function targetOperation(target, block, context) {
  if (target) return target
  for (const id of Object.keys(context.etags || {}).reverse()) {
    if (context.etags[id] && id !== block.id) return id
  }
}

async function revisionFor(block, op, context, token, signal) {
  const match = op.params.find(param => param.in === 'header' && param.name.toLowerCase() === 'if-match')
  if (!match) return undefined
  const target = targetOperation(block.revision, block, context)
  if (target === 'row') {
    const row = context.row
    if (!row?.id || !row.updatedAt) throw new Error('Refresh the record to load its current revision.')
    const bytes = new TextEncoder().encode(`${row.id}:${row.updatedAt}`)
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    return '"' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') + '"'
  }
  if (target && context.etags?.[target]) return context.etags[target]
  if (target) {
    const { etag } = await call(target, { token, params: context.params, signal })
    if (etag) return etag
  }
  if (match.required || block.revision) throw new Error('Refresh the related record to load its revision.')
  return undefined
}

function QueryForm({
  op,
  values,
  onApply,
  fixed = EMPTY,
  submitLabel = 'Apply filters',
  submitIcon = null,
  primary = false,
  disabled = false,
}) {
  const searchId = useId()
  const params = op.params.filter(param => param.in === 'query' && !['limit', 'offset'].includes(param.name)
    && !Object.hasOwn(fixed, param.name))
  const [enumValues, setEnumValues] = useState(() =>
    Object.fromEntries(params.map(p => [p.name, values[p.name] ?? '']))
  )
  if (!params.length) return null
  function submit(event) {
    event.preventDefault()
    if (disabled) return
    const form = new FormData(event.currentTarget)
    onApply({ ...Object.fromEntries(form.entries()), ...enumValues })
  }
  return <form className="cs-query" onSubmit={submit}>
    {params.map(param => {
      const field = resolveSchema(param.schema)
      const id = searchId + param.name
      const type = field.format === 'date' ? 'date' : param.name === 'search' ? 'search' : 'text'
      return <div className="cs-input" key={param.name}><label id={id + '-lbl'} htmlFor={id}>{label(param.name)}</label>
        {field.enum ? <AriaListbox
          id={id}
          labelId={id + '-lbl'}
          value={enumValues[param.name] ?? ''}
          options={[{ value: '', label: 'Any' }, ...field.enum.map(value => ({ value, label: label(value) }))]}
          onChange={val => setEnumValues(prev => ({ ...prev, [param.name]: val }))}
        /> : <input id={id} name={param.name} type={type} maxLength={field.maxLength}
          defaultValue={values[param.name] ?? ''} required={param.required} disabled={disabled} />}
      </div>
    })}
    <button className={`cs-button${primary ? ' cs-primary' : ''}`} type="submit" disabled={disabled}>
      {submitIcon ?? <Search size={16} />} {submitLabel}
    </button>
  </form>
}

function FileAction({ block, op, context, runtime, top = false }) {
  const [state, setState] = useState(null)
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => () => { if (state?.url) URL.revokeObjectURL(state.url) }, [state?.url])
  const ready = !missingParams(op, context.params).length && (!op.auth || runtime.token)
  async function getFile(query = {}) {
    controller.current?.abort()
    const active = new AbortController()
    controller.current = active
    setState({ pending: true })
    try {
      const { data, headers } = await call(block.id, { token: runtime.token, params: context.params, query, signal: active.signal })
      if (active.signal.aborted) return
      if (!(data instanceof Blob)) throw new Error('Core did not return a file.')
      const info = await detectDocumentInfo(data, {
        fallbackName: context.row?.fileName || context.row?.name || '',
        fallbackMime: context.row?.mimeType || '',
        headers,
      })
      const mime = info.mimeType
      const name = info.fileName
      if (block.preview && ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(mime)) {
        setState({ file: data, url: URL.createObjectURL(data), mime, name })
      } else {
        saveFile(data, name)
        setState({ saved: true })
      }
    } catch (error) {
      if (!active.signal.aborted) {
        if (error.status === 403 && /onboarding|verification/i.test(error.message || '')) {
          runtime.onVerificationRequired?.()
        }
        setState({ error })
      }
    }
  }
  const query = op.params.some(item => item.in === 'query')
  return <div className={block.preview ? 'cs-preview' : 'cs-file'}>
    {!ready && <Notice>{op.auth && !runtime.token ? 'Sign in to download this report.' : 'Open the related record first.'}</Notice>}
    {query ? <>
      {!top && <h3>{block.label || op.label}</h3>}
      {top && op.label && <p className="cs-help" style={{ margin: 0 }}>{op.label}</p>}
      <QueryForm
        op={op}
        values={EMPTY}
        onApply={getFile}
        primary
        disabled={!ready || state?.pending}
        submitIcon={<ArrowDownToLine size={15} />}
        submitLabel={state?.pending ? 'Preparing CSV...' : 'Download CSV'}
      />
    </> :
      <button className="cs-button cs-primary" type="button" disabled={!ready || state?.pending} onClick={() => getFile()}>
        {block.preview ? <FileText size={16} /> : <ArrowDownToLine size={16} />}
        {state?.pending ? 'Retrieving file…' : (block.label || op.label)}
      </button>}
    {state?.error && <ErrorNotice error={state.error} />}
    {state?.saved && <p role="status" className="cs-help">Download started.</p>}
    {state?.url && (
      <DocumentViewer
        blob={state.file}
        blobUrl={state.url}
        fileName={state.name}
        mimeType={state.mime}
        minHeight={300}
      />
    )}
  </div>
}

function Mutation({ block, op, context, runtime }) {
  const schema = useMemo(() => formSchema(op, block), [op, block])
  const fill = Object.fromEntries(Object.entries(block.fill || {}).map(([name, value]) =>
    [name, typeof value === 'string' && value.startsWith('@') ? context.params[value.slice(1)] : value]))
  const [values, setValues] = useState(() => defaults(schema, block.prefill ? context.row : undefined, fill))
  const [state, setState] = useState(null)
  const controller = useRef(null)
  const nonce = useRef(null)
  const previousWrite = useRef(null)
  const title = block.label || op.label
  const COMPUTE_MUTATION_STEPS = {
    requeueDocumentOcr: ['Archive prior OCR run', 'Run multi-engine OCR & Vision AI', 'Update extracted document fields'],
    sealPolicyRanking: ['Verify reviewed cohort eligibility', 'Compute rubric & quota ranking', 'Seal merit allocation report'],
    evaluateApplication: ['Inspect verified certificates', 'Run rule & eligibility checks', 'Record evaluation score'],
    runSourceCheck: ['Query credential source check', 'Validate cryptographic seal', 'Record verification outcome'],
    getCitedScholarshipGuidance: ['Index scholarship circulars', 'Synthesize policy guidance', 'Attach grounded citations'],
    checkOpportunityMatch: ['Compare student profile criteria', 'Compute eligibility fit score', 'Generate match breakdown'],
    submitApplication: ['Capture approved policy', 'Run evaluation checks', 'Submit to verification queue'],
  }
  const computeSteps = COMPUTE_MUTATION_STEPS[block.id] || []
  const isComputeAction = computeSteps.length > 0
  const computeProgress = useAgentProgress(
    isComputeAction ? computeSteps : ['Process institutional request'],
    Boolean(isComputeAction && state?.pending),
    { stepIntervalMs: 1300 },
  )
  useEffect(() => () => controller.current?.abort(), [])

  async function submit(event) {
    event.preventDefault()
    if (state?.pending || !runtime.token && op.auth) return
    const active = new AbortController()
    controller.current = active
    try {
      const body = op.body ? decodeValue(schema, { ...values, ...fill }, 'form') : undefined
      if (block.confirm && !window.confirm(`${title}?`)) return
      setState({ pending: true })
      let etag = await revisionFor(block, op, context, runtime.token, active.signal)
      if (previousWrite.current?.before === etag && previousWrite.current?.after) etag = previousWrite.current.after
      const idempotency = op.params.some(item => item.in === 'header' && item.name.toLowerCase() === 'idempotency-key')
      if (idempotency && !nonce.current) nonce.current = crypto.randomUUID()
      const { data, etag: nextRevision } = await call(block.id, { token: runtime.token, params: context.params, body,
        etag, key: nonce.current, signal: active.signal })
      if (active.signal.aborted) return
      if (etag && nextRevision) previousWrite.current = { before: etag, after: nextRevision }
      setState({ done: true, data })
      nonce.current = null
      runtime.refresh()
      if (block.navigate) window.location.hash = '/' + block.navigate
    } catch (error) {
      if (!active.signal.aborted) {
        if (error.status === 403 && /onboarding|verification/i.test(error.message || '')) {
          runtime.onVerificationRequired?.()
        }
        setState({ error })
      }
    }
  }
  const ready = (!op.auth || runtime.token) && !missingParams(op, context.params).length
  const verificationBlocked = config.role === 'student' && Boolean(runtime.token) && ['createApplication', 'submitApplication'].includes(block.id) && !runtime.onboarding?.isVerified
  return <form className="cs-edit" onSubmit={submit}>
    {!ready && <Notice>{op.auth && !runtime.token ? 'Sign in to use this action.' : 'Open the related record to use this action.'}</Notice>}
    {verificationBlocked && <Notice kind="attention">Account verification approval is required before applying for scholarships.</Notice>}
    <fieldset disabled={!ready || state?.pending || verificationBlocked} className="cs-action-fields">
      <Fields schema={schema} value={values} onChange={updated => {
        nonce.current = null
        setState(null)
        setValues(updated)
      }} hidden={Object.keys(fill)} />
      <button className="cs-button cs-primary" type="submit" disabled={Boolean(state?.done) || verificationBlocked}>
        {state?.pending ? 'Saving…' : state?.done ? 'Completed' : verificationBlocked ? 'Apply Locked (Approval Pending)' : title} <ArrowRight size={15} />
      </button>
      {state?.done && !block.navigate && <button className="cs-button" type="button" onClick={() => {
        setValues(defaults(schema, block.prefill ? context.row : undefined, fill))
        setState(null)
      }}>Start again</button>}
    </fieldset>
    {isComputeAction && computeProgress.visible && (
      <AgentProgress
        steps={computeSteps}
        activeIndex={computeProgress.activeIndex}
        status={state?.error ? 'error' : computeProgress.status}
        completionMs={computeProgress.completionMs}
        errorMessage={state?.error?.message || ''}
      />
    )}
    {state?.error && <ErrorNotice error={state.error}>{state.error.status === 412 && <p>Refresh the record and review the latest data before trying again.</p>}</ErrorNotice>}
    {state?.done && <Notice kind="success"><strong>Saved by Core.</strong></Notice>}
    {state?.done && state.data && <details className="cs-result" open={['createPartnerKey', 'createPartnerWebhookSubscription', 'getCitedScholarshipGuidance', 'checkOpportunityMatch', 'previewPassportDisclosure'].includes(block.id)}>
      <summary>Result</summary><Record value={state.data} />
    </details>}
  </form>
}

function Collapsible({ title, children, prominent = false, initiallyOpen = false }) {
  const [opened, setOpened] = useState(initiallyOpen)
  return <details className={`cs-fold${prominent ? ' cs-prominent' : ''}`} open={opened} onToggle={event => {
    if (event.target === event.currentTarget) setOpened(event.currentTarget.open)
  }}>
    <summary><span>{title}</span><ChevronRight size={17} aria-hidden="true" /></summary>
    {opened && <div className="cs-fold-body">{children}</div>}
  </details>
}

function WorkItems({ children, context, runtime, openFirst = false }) {
  return children?.filter(item => isVisible(item, context.row)).map((item, index) =>
    <Block block={item} context={context} runtime={runtime} initiallyOpen={openFirst && index === 0
      && config.operations[item.id]?.method === 'GET'} key={`${item.id}:${index}`} />)
}

function RecordRow({ row, block, context, runtime }) {
  const [opened, setOpened] = useState(false)
  const info = typeof row === 'object' && row ? row : { value: row }
  const subtitle = getValue(info, config.role === 'student'
    ? 'scheme.title|publisher|description|message|reason|deadline|updatedAt'
    : 'applicantName|publisher|description|message|reason|scheme.title|schemeCode|deadline|updatedAt')
  const nextContext = childContext(context, block.bind, info)
  const detail = block.children?.[0]
  const opensPrimary = config.operations[detail?.id]?.method === 'GET' && detail.id.startsWith('get')
  return <details className="cs-row" onToggle={event => {
    if (event.target === event.currentTarget) setOpened(event.currentTarget.open)
  }}>
    <summary>
      <span className="cs-record-name"><strong>{rowTitle(row)}</strong>{subtitle &&
        <small>{display(subtitle, '')}</small>}</span>
      <Status status={statusOf(info)} /><ChevronRight size={17} aria-hidden="true" />
    </summary>
    {opened && <div className="cs-row-body">
      {!opensPrimary && <Record value={info} omit={['documents', 'extractedFields']} />}
      <WorkItems children={block.children} context={nextContext} runtime={runtime} openFirst={opensPrimary} />
    </div>}
  </details>
}

function Rows({ rows, block, context, runtime }) {
  if (!rows.length) return <Notice>No records found.</Notice>
  return <div className="cs-records">{rows.map((row, index) =>
    <RecordRow key={getValue(row, 'versionId|id|code|applicationId|name') ?? index}
      row={row} block={block} context={context} runtime={runtime} />)}</div>
}

function Resource({ block, op, context, runtime }) {
  const [filters, setFilters] = useState(block.query || EMPTY)
  const [offsets, setOffsets] = useState([0])
  const offset = offsets.at(-1)
  const paging = op.params.some(param => param.in === 'query' && param.name === 'offset')
  const paramsKey = JSON.stringify(context.params || EMPTY)
  const queryKey = JSON.stringify({ ...filters, ...(paging ? { limit: 15, offset } : {}), ...block.fixedQuery })
  const ready = !missingParams(op, context.params).length && (!op.auth || runtime.token)
  const state = useRead(ready ? block.id : null, runtime.token, paramsKey, queryKey, runtime.epoch)
  const rows = block.items ? state.data?.[block.items] : Array.isArray(state.data) ? state.data : state.data?.results
  const next = state.data?.nextOffset
  const isList = Array.isArray(rows)
  const recordContext = childContext(context, block.bind, state.data, block.id, state.etag)
  const application = ['getApplication', 'getReviewCase'].includes(block.id)
  const omitted = block.children?.filter(item => item.virtual).map(item => item.id) || []
  if (application) {
    omitted.push('documents', 'id')
    if (config.role === 'student') omitted.push('applicantName', 'applicantEmail', 'applicantRegId', 'ruleEngineNotes')
  }
  function apply(nextFilters) {
    setOffsets([0])
    setFilters({ ...block.query, ...nextFilters })
  }
  return <div className="cs-resource">
    <QueryForm op={op} values={block.query || EMPTY} onApply={apply} fixed={block.fixedQuery} />
    {!ready ? <Notice>{op.auth && !runtime.token ? 'Sign in to view these records.' : 'Open the related record first.'}</Notice>
      : state.loading ? <Notice>Loading records…</Notice>
        : state.error ? <ErrorNotice error={state.error} retry={state.refresh} />
          : isList ? <>
            {block.items && <Record value={state.data} omit={[block.items]} />}
            <Rows rows={rows} block={block} context={recordContext} runtime={runtime} />
            {paging && (offset > 0 || next != null) && <div className="cs-pages" aria-label="Result pages">
              <button className="cs-button cs-small" type="button" disabled={!offset}
                onClick={() => setOffsets(previous => previous.slice(0, -1))}><ArrowLeft size={15} /> Previous</button>
              <span>{typeof state.data.count === 'number' ? `${offset + 1} to ${offset + rows.length} of ${state.data.count}` : `Page ${offsets.length}`}</span>
              <button className="cs-button cs-small" type="button" disabled={next == null}
                onClick={() => setOffsets(previous => [...previous, next])}>Next <ArrowRight size={15} /></button>
            </div>}
          </> : <>
            {application && state.data?.applicationNumber && <ApplicationTrack application={state.data} />}
            {application && state.data?.id && runtime.token && (
              <ApplicationChat applicationId={state.data.id} token={runtime.token} role={config.role} />
            )}
            {application && <WorkItems children={block.children} context={recordContext} runtime={runtime} />}
            <div className={block.side?.length ? 'cs-evidence' : undefined}>
              {block.side?.length > 0 && <aside aria-label="Original document">
                <WorkItems children={block.side} context={recordContext} runtime={runtime} />
              </aside>}
              <Record value={state.data} omit={omitted} />
            </div>
            {!application && <WorkItems children={block.children} context={recordContext} runtime={runtime} />}
          </>}
  </div>
}

function Virtual({ block, context, runtime }) {
  if (block.id === 'eligibilityCheck' && context.row) return <EligibilityCheck scheme={context.row} />
  const payload = block.id === 'profile' ? runtime.claims : context.row?.[block.id]
  if (Array.isArray(payload)) return <Rows rows={payload} block={block} context={context} runtime={runtime} />
  return <Record value={payload} />
}

export function Block({ block, context, runtime, top = false, initiallyOpen = false }) {
  const op = config.operations[block.id]
  const title = block.label || op?.label
  const control = block.id === 'resumableUpload' ? <Suspense fallback={<Notice>Loading upload form…</Notice>}>
    <Upload context={context} runtime={runtime} /></Suspense> :
    block.virtual ? <Virtual block={block} context={context} runtime={runtime} /> :
    op.binary ? <FileAction block={block} op={op} context={context} runtime={runtime} top={top} /> :
      op.method === 'GET' ? <Resource block={block} op={op} context={context} runtime={runtime} /> :
        <Mutation block={block} op={op} context={context} runtime={runtime} />
  if (op?.binary && !top) return control
  if (top && (op?.method === 'GET' && !op.binary || block.virtual && block.id !== 'resumableUpload')) {
    return <section className="cs-panel"><header className="cs-panel-title"><h2>{title}</h2></header>{control}</section>
  }
  return <Collapsible title={title} prominent={top} initiallyOpen={initiallyOpen}>{control}</Collapsible>
}
