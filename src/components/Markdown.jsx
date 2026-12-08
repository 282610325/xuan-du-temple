import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export default function Markdown({ children, className = '' }) {
  return (
    <div className={`md ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children || ''}</ReactMarkdown>
    </div>
  )
}

export function hexGlyph(num) {
  if (!num || num < 1 || num > 64) return ''
  return String.fromCodePoint(0x4dc0 + num - 1)
}
