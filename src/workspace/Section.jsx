import { motion } from 'framer-motion'
import { Block } from './Resources.jsx'

const EASE = [0.22, 1, 0.36, 1]
const context = { params: {}, etags: {} }

export default function Section({ section, runtime }) {
  if (section.slug === 'scholarships' && /^[a-z0-9_-]{1,64}$/.test(runtime.scheme || '')) {
    const detail = section.blocks[0].children[0]
    return <motion.div className="cs-section" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: EASE }}>
      <a href="#/scholarships">Browse all scholarships</a>
      <Block block={detail} context={{ ...context, params: { code: runtime.scheme } }} runtime={runtime} top />
    </motion.div>
  }
  return <div className="cs-section">{section.blocks.map((block, index) => (
    <motion.div
      key={`${block.id}:${index}`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: Math.min(index * 0.05, 0.25), ease: EASE }}
    >
      <Block block={block} context={context} runtime={runtime} top />
    </motion.div>
  ))}</div>
}
