const TIMESTAMP = /^(\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3}$/

export function timestampToSeconds(value) {
  const source = value.trim().replace(',', '.')
  if (!TIMESTAMP.test(source)) return Number.NaN
  const parts = source.split(':')
  let seconds = Number(parts.pop())
  let minutes = Number(parts.pop() || 0)
  const hours = Number(parts.pop() || 0)
  return hours * 3600 + minutes * 60 + seconds
}

function cleanVttBlocks(input) {
  return input
    .replace(/^\uFEFF?WEBVTT[^\n]*\n?/i, '')
    .replace(/(?:^|\n)(NOTE|STYLE|REGION)(?:[^\n]*)\n[\s\S]*?(?=\n\n|$)/gi, '\n')
    .trim()
}

export function parseSubtitles(input) {
  const source = cleanVttBlocks(input.replace(/\r\n?/g, '\n'))
  if (!source) throw new Error('The subtitle file is empty.')

  const cues = []
  const blocks = source.split(/\n{2,}/)
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim() !== '')
    const timingIndex = lines.findIndex((line) => line.includes('-->'))
    if (timingIndex < 0) continue

    const [rawStart, rawEnd] = lines[timingIndex].split('-->')
    const start = timestampToSeconds(rawStart || '')
    const end = timestampToSeconds((rawEnd || '').trim().split(/\s+/)[0] || '')
    const text = lines.slice(timingIndex + 1).join('<br />').trim()
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !text) continue
    cues.push({ id: `cue-${cues.length + 1}`, start, end, text })
  }

  if (!cues.length) {
    throw new Error('No valid timed captions were found. Check that the file is an SRT or VTT file.')
  }
  return cues
}

export function plainText(html) {
  const container = document.createElement('div')
  container.innerHTML = html
  return container.textContent || container.innerText || ''
}

export function safeSubtitleHtml(source) {
  const parsed = new DOMParser().parseFromString(source, 'text/html')
  const allowed = new Set(['RUBY', 'RT', 'RP', 'BR'])
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!allowed.has(child.tagName)) {
          child.replaceWith(...child.childNodes)
          continue
        }
        for (const attribute of [...child.attributes]) child.removeAttribute(attribute.name)
        walk(child)
      }
    }
  }
  walk(parsed.body)
  return parsed.body.innerHTML
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00'
  const total = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(total / 60)
  const secs = String(total % 60).padStart(2, '0')
  return `${mins}:${secs}`
}
