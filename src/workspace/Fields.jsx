import { createContext, useContext, useId } from 'react'
import { Plus, X } from 'lucide-react'
import { getValue, resolveSchema } from './api.js'
import AiDraftButton from './ui/AiDraftButton.jsx'
import DropUploadField from './ui/DropUploadField.jsx'
import { AriaListbox } from './ui/RadixUI.jsx'

export const WorkspaceTokenContext = createContext('')

const fieldNames = {
  id: 'ID', regId: 'Registration ID', applicationNumber: 'Application number', docType: 'Document type',
  doc_type: 'Document type', dpdp_consent: 'Privacy consent', rationale: 'Reason',
  declared_percentage: 'Declared marks (%)', declared_annual_income: 'Annual household income (₹)',
  min_percentage: 'Minimum academic percentage', max_annual_income: 'Maximum annual income (₹)',
  quota_seats: 'Available seats', is_active: 'Enable applications after publication',
}

export function words(value) {
  return String(value ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim()
}

export function label(name) {
  if (Object.hasOwn(fieldNames, name)) return fieldNames[name]
  const display = words(name)
  const phrase = display === display.toUpperCase() ? display.toLowerCase() : display
  return phrase.charAt(0).toUpperCase() + phrase.slice(1)
}

function normalize(spec) {
  const schema = resolveSchema(spec)
  const alternatives = schema.anyOf || schema.oneOf || []
  const variants = alternatives.map(resolveSchema).filter(item => item.type !== 'null')
  const type = Array.isArray(schema.type) ? schema.type.find(t => t !== 'null') : schema.type
  const picked = variants.find(item => ['integer', 'number'].includes(item.type)) ||
    (variants.length === 1 ? variants[0] : {})
  const inferredType = schema.enum?.length && typeof schema.enum[0]
  return {
    ...picked, ...schema, type: type || picked.type || inferredType,
    nullable: schema.type?.includes?.('null') || alternatives.some(item => item.type === 'null'),
  }
}

const isJson = field => !field.type || (field.type === 'object' && !field.properties)

export function formSchema(op, block) {
  const schema = resolveSchema(op.body)
  const omitted = new Set(block.omit || [])
  const properties = { ...schema.properties }
  for (const key of omitted) delete properties[key]
  for (const [key, field] of Object.entries(block.fields || {})) {
    properties[key] = { ...resolveSchema(properties[key]), ...field }
  }
  if (block.only) {
    for (const key of Object.keys(properties)) if (!block.only.includes(key)) delete properties[key]
  }
  return {
    ...schema, type: op.body ? schema.type || 'object' : 'object', properties,
    required: [...new Set([...(schema.required || []), ...(block.required || [])])]
      .filter(key => !omitted.has(key) && Object.hasOwn(properties, key)),
  }
}

const camel = name => name.replace(/_([a-z])/g, (_, char) => char.toUpperCase())
const aliases = {
  benefit_summary: 'benefit', is_active: 'isActive', owner_email: 'ownerEmail',
  scheme_code: 'schemeCode|code', minimum_percentage: 'minimumPercentage|minPercentage',
}

export function defaults(spec, source, fill = {}) {
  const schema = normalize(spec)
  const result = {}
  for (const [key, childSpec] of Object.entries(schema.properties || {})) {
    const child = normalize(childSpec)
    const present = Object.hasOwn(fill, key)
    const rawCurrent = present ? fill[key] : getValue(source, aliases[key] || `${key}|${camel(key)}`)
    const current = rawCurrent !== undefined ? rawCurrent : (key === 'definition' && source && !source.definition ? source : undefined)
    if (present || current !== undefined) {
      result[key] = child.type === 'object' && child.properties && current !== null
        ? defaults(child, current)
        : isJson(child) && typeof current === 'object' && current !== null
          ? JSON.stringify(current, null, 2) : current
    } else if (child.default !== undefined) result[key] = child.default
    else if ((schema.required || []).includes(key) && child.type === 'object' && child.properties) {
      result[key] = defaults(child, source)
    } else if ((schema.required || []).includes(key) && child.type === 'boolean') {
      result[key] = false
    }
  }
  return result
}

export function decodeValue(spec, value, name) {
  const schema = normalize(spec)
  if (value === undefined || value === '' || value === null) return value === null ? null : undefined
  if (schema.enum) return schema.enum.find(option => String(option) === String(value))
  if (schema.type === 'object' && schema.properties) {
    const decoded = {}
    for (const [key, field] of Object.entries(schema.properties)) {
      const item = decodeValue(field, value[key], key)
      if (item !== undefined) decoded[key] = item
      else if ((schema.required || []).includes(key)) throw new Error(`${label(key)} is required.`)
    }
    return decoded
  }
  if (schema.type === 'array') {
    const items = value.map(item => decodeValue(schema.items, item, name))
    if (items.some(item => item === undefined)) throw new Error(`Complete every ${words(name).toLowerCase()} entry.`)
    if (items.length < (schema.minItems || 0)) throw new Error(`Add at least ${schema.minItems} entries for ${label(name)}.`)
    return items
  }
  if (isJson(schema)) {
    try {
      const parsed = typeof value === 'string' ? JSON.parse(value) : value
      if (schema.type === 'object' && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) throw Error()
      return parsed
    } catch {
      throw new Error(`Enter valid JSON for ${label(name)}.`)
    }
  }
  if (schema.type === 'boolean') return Boolean(value)
  if (['number', 'integer'].includes(schema.type)) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || (schema.type === 'integer' && !Number.isSafeInteger(parsed))) {
      throw new Error(`Enter a valid number for ${label(name)}.`)
    }
    return parsed
  }
  return typeof value === 'string' ? value.trim() : value
}

function Include({ title, onChange }) {
  return <button className="cs-button cs-small" type="button" onClick={onChange}><Plus size={14} /> {title}</button>
}

export function Fields({ schema, value, onChange, hidden = [] }) {
  const fields = resolveSchema(schema)
  return <div className="cs-fields">{Object.entries(fields.properties || {}).filter(([key]) => !hidden.includes(key))
    .map(([key, spec]) => (
      <Field key={key} name={key} spec={spec} required={fields.required?.includes(key)}
        value={value?.[key]} onChange={next => onChange({ ...value, [key]: next })} />
    ))}</div>
}

function aiTaskForField(name) {
  if (/benefit/i.test(name)) return 'scheme_benefits'
  if (/description/i.test(name)) return 'scheme_description'
  if (/remark/i.test(name)) return 'review_summary'
  if (/reason/i.test(name)) return 'rejection_reason'
  if (/appeal/i.test(name)) return 'appeal_draft'
  return 'student_statement'
}

function Field({ name, spec, required, value, onChange }) {
  const htmlId = useId()
  const labelId = useId()
  const token = useContext(WorkspaceTokenContext)
  const field = normalize(spec)
  const title = field.title || label(name)
  const help = field.description
  const described = help ? { 'aria-describedby': htmlId + '-help' } : {}
  const hint = help && <small id={htmlId + '-help'}>{help}</small>
  const shared = { id: htmlId, required, ...described }

  if (field.type === 'object' && field.properties) {
    return <fieldset className="cs-composite"><legend>{title}</legend>{hint}
      {value === undefined && !required
        ? <Include title={'Add ' + title.toLowerCase()} onChange={() => onChange(defaults(field))} />
        : <Fields schema={field} value={value || {}} onChange={onChange} />}
    </fieldset>
  }

  if (field.type === 'array') {
    const items = Array.isArray(value) ? value : []
    const child = normalize(field.items)
    return <fieldset className="cs-composite"><legend>{title}</legend>{hint}
      {child.enum ? <div className="cs-choices">{child.enum.map(option => (
        <label key={option}><input type="checkbox" checked={items.includes(option)}
          onChange={event => onChange(event.target.checked ? [...items, option] : items.filter(item => item !== option))} />
          {label(option)}</label>
      ))}</div> : <>
        {items.map((item, index) => <div className="cs-array" key={index}>
          <Field name={`${name} ${index + 1}`} spec={field.items} value={item} required
            onChange={next => onChange(items.map((previous, i) => i === index ? next : previous))} />
          <button type="button" className="cs-icon-button" aria-label={`Remove ${title} ${index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}><X size={16} /></button>
        </div>)}
        {items.length < (field.maxItems ?? 200) && <Include title="Add entry" onChange={() =>
          onChange([...items, child.type === 'object' && child.properties ? defaults(child) : ''])} />}
      </>}
    </fieldset>
  }

  if (field.type === 'boolean') {
    return <div className="cs-input cs-check"><label htmlFor={htmlId}><input {...described} id={htmlId} type="checkbox"
      checked={value === true} onChange={event => onChange(event.target.checked)} /> {title}</label>{hint}</div>
  }

  const number = ['integer', 'number'].includes(field.type)
  const binary = field.format === 'binary'
  const multiline = isJson(field) || field.maxLength > 300 || ['description', 'remarks', 'reason', 'question', 'benefit_summary'].includes(name)
  const showAiDraft = multiline && !isJson(field) && Boolean(token)
  return <div className={'cs-input' + (multiline && !binary ? ' cs-full' : '')}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <label id={labelId} htmlFor={htmlId}>{title}{required ? <span className="cs-required-star" aria-hidden="true">*</span> : null}</label>
      {showAiDraft && (
        <AiDraftButton
          token={token}
          task={aiTaskForField(name)}
          label="Draft text"
          context={{ title, notes: value || '' }}
          onDraft={text => onChange(text)}
        />
      )}
    </div>
    {field.enum ? <AriaListbox
      id={htmlId}
      labelId={labelId}
      value={value ?? ''}
      options={field.enum.map(option => ({ value: option, label: label(option) }))}
      placeholder={`Select ${title.toLowerCase()}`}
      onChange={val => onChange(val)}
    /> : binary ? <DropUploadField
      id={htmlId}
      compact
      file={value instanceof File ? value : null}
      accept={name === 'file' ? 'application/pdf,image/png,image/jpeg,image/webp' : undefined}
      maxBytes={10 * 1024 * 1024}
      onFileSelect={picked => onChange(picked)}
      onClear={() => onChange(undefined)}
    />
      : multiline ? <textarea {...shared} rows={isJson(field) ? 6 : 3} value={value ?? ''}
        maxLength={field.maxLength} spellCheck={!isJson(field)} onChange={event => onChange(event.target.value)} />
        : <input {...shared} value={value ?? ''} type={number ? 'number' : field.format === 'date' ? 'date'
          : field.format === 'email' ? 'email' : ['uri', 'url'].includes(field.format) ? 'url' : 'text'}
          min={field.minimum} max={field.maximum} step={number ? field.type === 'integer' ? 1 : 'any' : undefined}
          maxLength={field.maxLength} onChange={event => onChange(event.target.value)} />}
    {hint}
    {field.nullable && value !== undefined && <label className="cs-null"><input type="checkbox" checked={value === null}
      onChange={event => onChange(event.target.checked ? null : '')} /> Clear value</label>}
  </div>
}
