import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, BarChart3, ChevronRight, ClipboardList, Layers3, ListChecks, RefreshCw, Settings2 } from 'lucide-react'
import { call, getValue } from './api.js'
import { label } from './Fields.jsx'
import { Notice, rowTitle } from './Resources.jsx'

const EASE = [0.22, 1, 0.36, 1]
const icons = [ClipboardList, ListChecks, Layers3, BarChart3]
const number = new Intl.NumberFormat('en-IN')

function metricConfig(metric) {
  const [id, title, source] = metric
  const query = typeof source === 'object' ? source : {}
  return { id, title, source, query, key: JSON.stringify([id, query]) }
}

function useMetrics(metrics, { token, epoch }) {
  const [state, setState] = useState({})
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    const requests = new Map()
    for (const metric of metrics) {
      const { id, key, query } = metricConfig(metric)
      if (!requests.has(key)) requests.set(key, call(id, { token, query, signal: controller.signal })
        .then(result => [key, result]).catch(error => [key, { error }]))
    }
    Promise.all(requests.values()).then(results => {
      if (!controller.signal.aborted) setState(Object.fromEntries(results))
    })
    return () => controller.abort()
  }, [metrics, token, epoch])
  return state
}

function Counts({ statuses, partial }) {
  const entries = Object.entries(statuses).filter(([, value]) => Number.isFinite(value) && value > 0)
    .sort(([, a], [, b]) => b - a)
  if (!entries.length) return <Notice>No activity to chart yet.</Notice>
  const max = Math.max(...entries.map(([, value]) => value))
  return <>
    <ul className="cs-bars">{entries.map(([key, value], index) => <li key={key}>
      <span>{label(key.toLowerCase())}</span>
      <div className="cs-track" aria-hidden="true">
        <motion.div
          className={'cs-bar cs-bar-' + (index % 4)}
          initial={{ width: 0 }}
          animate={{ width: `${value / max * 100}%` }}
          transition={{ duration: 0.55, delay: index * 0.05, ease: EASE }}
        />
      </div>
      <strong>{number.format(value)}</strong>
    </li>)}</ul>
    {partial && <p className="cs-help">Shows the current page of records.</p>}
  </>
}

export default function Overview({ config, runtime }) {
  const state = useMetrics(config.metrics, runtime)
  const results = Object.values(state).map(result => result.data).filter(Boolean)
  const summary = results.find(data => data.applicationsByStatus)?.applicationsByStatus
  const queue = results.find(data => Array.isArray(data.results))
  const statuses = summary || (queue?.results || []).reduce((counts, row) => {
    if (typeof row.status === 'string') counts[row.status] = (counts[row.status] || 0) + 1
    return counts
  }, {})
  const links = [
    ...config.queues.map(slug => config.sections.find(section => section.slug === slug)).filter(Boolean),
    { slug: 'profile', title: 'Profile and settings', lead: 'Account identity, role verification, and workspace display preferences.' },
  ]
  const failures = Object.values(state).some(result => result.error)

  return <div className="cs-overview">
    <section className="cs-metrics" aria-label="Workspace totals">
      {config.metrics.map((metric, index) => {
        const { key, title, source } = metricConfig(metric)
        const result = state[key]
        const raw = typeof source === 'string' ? result?.data?.[source] : result?.data?.count
        const Icon = icons[index % icons.length]
        return (
          <motion.article
            key={title}
            className="cs-metric"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -2 }}
            transition={{ duration: 0.34, delay: index * 0.05, ease: EASE }}
          >
            <span className="cs-metric-icon"><Icon size={19} strokeWidth={1.8} /></span>
            <p>{title}</p>
            <strong>{typeof raw === 'number' ? number.format(raw) : '—'}</strong>
            {(result?.error || !runtime.token) && <span className="cs-help">{runtime.token ? 'Unavailable' : 'Sign-in required'}</span>}
          </motion.article>
        )
      })}
    </section>

    {failures && <Notice kind="error" action={<button className="cs-button" type="button" onClick={runtime.refresh}><RefreshCw size={15} /> Refresh</button>}>
      Some totals could not be loaded. Open a workspace for details.
    </Notice>}

    <div className="cs-overview-grid">
      <motion.section
        className="cs-panel"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.1, ease: EASE }}
      >
        <header className="cs-panel-title"><div><h2>Activity by status</h2><p>{summary ? 'Institutional applications' : 'Your current queue'}</p></div><BarChart3 size={19} /></header>
        <Counts statuses={statuses} partial={!summary && queue?.nextOffset != null} />
      </motion.section>
      <motion.section
        className="cs-panel"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.16, ease: EASE }}
      >
        <header className="cs-panel-title"><h2>Workspaces</h2><Settings2 size={18} aria-hidden="true" /></header>
        <div className="cs-quick-links">{links.map(section => <a key={section.slug} href={'#/' + section.slug}>
          <span><strong>{section.title}</strong><small>{section.lead}</small></span><ArrowRight size={18} />
        </a>)}</div>
      </motion.section>
    </div>

    <motion.section
      className="cs-panel"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2, ease: EASE }}
    >
      <header className="cs-panel-title">
        <div><h2>Queue snapshot</h2><p>Recent entries from your current queue</p></div>
        <a className="cs-button cs-small" href={'#/' + config.queues[0]}>Open queue <ArrowRight size={15} /></a>
      </header>
      {!queue?.results.length ? <Notice>{runtime.token ? 'No records to display yet.' : 'Sign in to view your queue.'}</Notice>
        : <div className="cs-snapshot">{queue.results.slice(0, 5).map((row, index) => <a key={row.id ?? index} href={'#/' + config.queues[0]}>
          <span><strong>{rowTitle(row)}</strong><small>{getValue(row, 'scheme.title|publisher|applicationNumber|category') || ''}</small></span>
          {row.status && <span className="cs-pill">{label(row.status.toLowerCase())}</span>}<ChevronRight size={16} />
        </a>)}</div>}
    </motion.section>
  </div>
}
