import { useEffect, useRef } from 'react'
import { formatTime, plainText, safeSubtitleHtml } from '../lib/subtitles'

export default function Transcript({ cues, activeIndex, selectedIndex, isClozed, onSelect }) {
  const activeRef = useRef(null)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [activeIndex])

  return (
    <aside className="transcript-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">SCRIPT</span>
          <h2>Transcript</h2>
        </div>
        <span className="cue-count">{cues.length || '—'} lines</span>
      </div>
      <div className="transcript-scroll">
        {!cues.length ? (
          <div className="empty-transcript">Load an SRT or VTT file to build your practice script.</div>
        ) : cues.map((cue, index) => {
          const active = index === activeIndex
          const selected = index === selectedIndex
          return (
            <button
              key={cue.id}
              ref={active ? activeRef : null}
              type="button"
              className={`cue ${active ? 'is-active' : ''} ${selected ? 'is-selected' : ''} ${isClozed ? 'is-clozed' : ''}`}
              onClick={() => onSelect(index)}
              aria-label={`Jump to ${plainText(cue.text)}`}
            >
              <time>{formatTime(cue.start)}</time>
              <span lang="ja" className="cue-text" dangerouslySetInnerHTML={{ __html: safeSubtitleHtml(cue.text) }} />
            </button>
          )
        })}
      </div>
    </aside>
  )
}
