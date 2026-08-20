import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './components/Icon'
import Transcript from './components/Transcript'
import { formatTime, parseSubtitles, plainText } from './lib/subtitles'

const SPEEDS = [0.5, 0.75, 1, 1.25]
const MODES = [
  { id: 'free', label: 'Free play', detail: 'Continuous playback' },
  { id: 'pause', label: 'Auto-pause', detail: 'Stops after each line' },
  { id: 'loop', label: 'Sentence loop', detail: 'Repeats current line' },
]

function getYoutubeId(value) {
  try {
    const url = new URL(value.trim())
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('/')[0]
    if (url.hostname.includes('youtube.com')) return url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).pop()
  } catch { /* invalid URL is handled by the caller */ }
  return ''
}

function loadYoutubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (window.__kageYoutubePromise) return window.__kageYoutubePromise
  window.__kageYoutubePromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
    const timer = window.setTimeout(() => reject(new Error('YouTube took too long to load. Check your connection and try again.')), 12000)
    const ready = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer)
      ready?.()
      resolve(window.YT)
    }
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.onerror = () => { window.clearTimeout(timer); reject(new Error('The YouTube player could not be loaded.')) }
      document.head.appendChild(script)
    }
  })
  return window.__kageYoutubePromise
}

export default function App() {
  const [mediaType, setMediaType] = useState(null)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [youtubeVideoId, setYoutubeVideoId] = useState('')
  const [youtubeStatus, setYoutubeStatus] = useState('')
  const [localUrl, setLocalUrl] = useState('')
  const [localName, setLocalName] = useState('')
  const [cues, setCues] = useState([])
  const [subtitleName, setSubtitleName] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [isPlaying, setIsPlaying] = useState(false)
  const [mode, setMode] = useState('free')
  const [speed, setSpeed] = useState(1)
  const [prePadding, setPrePadding] = useState(0.2)
  const [postPadding, setPostPadding] = useState(0.2)
  const [isClozed, setIsClozed] = useState(false)
  const [notice, setNotice] = useState('')
  const [isDraggingSubtitles, setIsDraggingSubtitles] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordedUrl, setRecordedUrl] = useState('')
  const [recordedDuration, setRecordedDuration] = useState(0)

  const videoRef = useRef(null)
  const ytPlayerRef = useRef(null)
  const ytMountRef = useRef(null)
  const recorderRef = useRef(null)
  const recordedChunksRef = useRef([])
  const recordingStartedAtRef = useRef(0)
  const audioRef = useRef(null)
  const endHandledRef = useRef('')
  const compareTimerRef = useRef(null)
  const localUrlRef = useRef('')
  const youtubeReadyTimerRef = useRef(null)
  const speedRef = useRef(1)

  const selectedCue = cues[selectedIndex] || cues[activeIndex] || null
  const mediaLoaded = Boolean(mediaType && (mediaType === 'youtube' ? ytPlayerRef.current : localUrl))

  const getTime = useCallback(() => {
    if (mediaType === 'local') return videoRef.current?.currentTime ?? 0
    if (mediaType === 'youtube') {
      try { return ytPlayerRef.current?.getCurrentTime?.() ?? 0 } catch { return 0 }
    }
    return 0
  }, [mediaType])

  const seek = useCallback((seconds) => {
    const target = Math.max(0, seconds)
    if (mediaType === 'local' && videoRef.current) videoRef.current.currentTime = target
    if (mediaType === 'youtube') ytPlayerRef.current?.seekTo?.(target, true)
  }, [mediaType])

  const pause = useCallback(() => {
    if (mediaType === 'local') videoRef.current?.pause()
    if (mediaType === 'youtube') ytPlayerRef.current?.pauseVideo?.()
    setIsPlaying(false)
  }, [mediaType])

  const play = useCallback(() => {
    if (!mediaLoaded) { setNotice('Load a video or audio file first.'); return }
    if (mediaType === 'local') videoRef.current?.play().catch(() => setNotice('Your browser prevented playback. Click the media panel, then try again.'))
    if (mediaType === 'youtube') ytPlayerRef.current?.playVideo?.()
    setIsPlaying(true)
  }, [mediaLoaded, mediaType])

  const togglePlayback = useCallback(() => isPlaying ? pause() : play(), [isPlaying, pause, play])

  const jumpToCue = useCallback((index, shouldPlay = false) => {
    const cue = cues[index]
    if (!cue) return
    setSelectedIndex(index)
    setActiveIndex(index)
    endHandledRef.current = ''
    seek(cue.start - prePadding)
    if (shouldPlay) play()
  }, [cues, prePadding, seek, play])

  const moveCue = useCallback((direction) => {
    if (!cues.length) { setNotice('Load subtitles to navigate by sentence.'); return }
    const fallback = direction > 0 ? 0 : cues.length - 1
    const current = selectedIndex >= 0 ? selectedIndex : activeIndex >= 0 ? activeIndex : fallback
    const next = Math.max(0, Math.min(cues.length - 1, current + direction))
    jumpToCue(next)
  }, [activeIndex, cues.length, jumpToCue, selectedIndex])

  const replay = useCallback(() => {
    const index = selectedIndex >= 0 ? selectedIndex : activeIndex
    if (index < 0) { setNotice('Choose a transcript line first.'); return }
    jumpToCue(index, true)
  }, [activeIndex, jumpToCue, selectedIndex])

  const updatePlaybackSpeed = useCallback((nextSpeed) => {
    speedRef.current = nextSpeed
    setSpeed(nextSpeed)
    if (mediaType === 'local' && videoRef.current) videoRef.current.playbackRate = nextSpeed
    if (mediaType === 'youtube') ytPlayerRef.current?.setPlaybackRate?.(nextSpeed)
  }, [mediaType])

  const handleYoutube = () => {
    const videoId = getYoutubeId(youtubeUrl)
    if (!videoId) { setYoutubeStatus('Paste a valid YouTube watch, share, or short URL.'); return }
    setYoutubeStatus('Loading YouTube player…')
    setNotice('')
    if (localUrlRef.current) { URL.revokeObjectURL(localUrlRef.current); localUrlRef.current = ''; setLocalUrl('') }
    setIsPlaying(false)
    setYoutubeVideoId(videoId)
    setMediaType('youtube')
  }

  useEffect(() => {
    if (mediaType !== 'youtube' || !youtubeVideoId || !ytMountRef.current) return undefined
    let cancelled = false
    window.clearTimeout(youtubeReadyTimerRef.current)

    const createPlayer = async () => {
      try {
        const YT = await loadYoutubeApi()
        if (cancelled || !ytMountRef.current) return
        ytPlayerRef.current?.destroy?.()
        ytPlayerRef.current = new YT.Player(ytMountRef.current, {
          videoId: youtubeVideoId,
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 1, cc_lang_pref: 'ja' },
          events: {
            onReady: (event) => {
              window.clearTimeout(youtubeReadyTimerRef.current)
              event.target.setPlaybackRate(speedRef.current)
              event.target.setOption?.('captions', 'reload', true)
              setYoutubeStatus('Ready to practice. YouTube captions are enabled when this video provides them.')
            },
            onStateChange: (event) => setIsPlaying(event.data === YT.PlayerState.PLAYING),
            onError: (event) => {
              window.clearTimeout(youtubeReadyTimerRef.current)
              const messages = {
                2: 'YouTube rejected this video ID. Check the link and try again.',
                5: 'This video cannot be played in the embedded player.',
                100: 'This YouTube video is unavailable or private.',
                101: 'The video owner has disabled playback on other websites.',
                150: 'The video owner has disabled playback on other websites.',
              }
              setYoutubeStatus(messages[event.data] || 'This video cannot be played in the embedded player. Try another video.')
            },
          },
        })
        youtubeReadyTimerRef.current = window.setTimeout(() => {
          setYoutubeStatus('YouTube did not respond. Disable any YouTube/privacy blocker for this page, then press Load again.')
        }, 15000)
      } catch (error) {
        if (!cancelled) setYoutubeStatus(error.message)
      }
    }

    createPlayer()
    return () => {
      cancelled = true
      window.clearTimeout(youtubeReadyTimerRef.current)
    }
  }, [mediaType, youtubeVideoId])

  const handleLocalFile = (file) => {
    if (!file) return
    if (!/\.(mp4|webm|mp3|m4a|ogg)$/i.test(file.name) && !file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
      setNotice('Choose an MP4, WebM, MP3, M4A, or OGG media file.'); return
    }
    if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current)
    const url = URL.createObjectURL(file)
    localUrlRef.current = url
    ytPlayerRef.current?.destroy?.()
    ytPlayerRef.current = null
    setLocalUrl(url)
    setLocalName(file.name)
    setMediaType('local')
    setYoutubeStatus('')
    setIsPlaying(false)
    setNotice(`Loaded ${file.name}`)
  }

  const readSubtitleFile = async (file) => {
    if (!file) return
    if (!/\.(srt|vtt)$/i.test(file.name)) { setNotice('Choose a .srt or .vtt subtitle file.'); return }
    try {
      const parsed = parseSubtitles(await file.text())
      setCues(parsed)
      setSubtitleName(file.name)
      setActiveIndex(-1)
      setSelectedIndex(0)
      setNotice(`${parsed.length} subtitle lines loaded.`)
    } catch (error) { setNotice(error.message) }
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!mediaType || !cues.length) return
      const time = getTime()
      const found = cues.findIndex((cue) => time >= cue.start && time < cue.end)
      if (found >= 0 && found !== activeIndex) {
        setActiveIndex(found)
        if (selectedIndex < 0) setSelectedIndex(found)
        endHandledRef.current = ''
      }
      const controllingIndex = selectedIndex >= 0 ? selectedIndex : found
      const controllingCue = cues[controllingIndex]
      if (!isPlaying || !controllingCue || mode === 'free') return
      const boundary = controllingCue.end + postPadding
      if (time >= boundary && endHandledRef.current !== controllingCue.id) {
        endHandledRef.current = controllingCue.id
        if (mode === 'pause') pause()
        if (mode === 'loop') { seek(controllingCue.start - prePadding); play() }
      }
    }, 120)
    return () => window.clearInterval(timer)
  }, [activeIndex, cues, getTime, isPlaying, mediaType, mode, pause, play, postPadding, prePadding, seek, selectedIndex])

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable) return
      const key = event.key.toLowerCase()
      if (event.code === 'Space') { event.preventDefault(); togglePlayback() }
      if (key === 'arrowleft' || key === 'a') { event.preventDefault(); moveCue(-1) }
      if (key === 'arrowright' || key === 'd') { event.preventDefault(); moveCue(1) }
      if (key === 'r') { event.preventDefault(); replay() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [moveCue, replay, togglePlayback])

  useEffect(() => () => {
    if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current)
    if (recordedUrl) URL.revokeObjectURL(recordedUrl)
    window.clearTimeout(compareTimerRef.current)
  }, [recordedUrl])

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setNotice('Recording is not available in this browser. Try a current version of Chrome, Edge, Firefox, or Safari.'); return }
    try {
      pause()
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const supportedType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, supportedType ? { mimeType: supportedType } : undefined)
      recordedChunksRef.current = []
      recordingStartedAtRef.current = performance.now()
      recorder.ondataavailable = (event) => { if (event.data.size) recordedChunksRef.current.push(event.data) }
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        if (recordedUrl) URL.revokeObjectURL(recordedUrl)
        setRecordedUrl(URL.createObjectURL(blob))
        setRecordedDuration((performance.now() - recordingStartedAtRef.current) / 1000)
        stream.getTracks().forEach((track) => track.stop())
        setRecording(false)
        setNotice('Recording saved for comparison.')
      }
      recorder.start()
      recorderRef.current = recorder
      setRecording(true)
      setNotice('Recording… speak the active sentence, then press Stop.')
    } catch (error) {
      setNotice(error.name === 'NotAllowedError' ? 'Microphone permission was denied. Enable it in your browser settings and try again.' : 'Could not start the microphone. Check that no other app is using it.')
    }
  }

  const stopRecording = () => recorderRef.current?.state === 'recording' && recorderRef.current.stop()

  const compareRecording = () => {
    if (!recordedUrl) return
    const cue = selectedCue
    if (!cue) { setNotice('Select a transcript line to compare it.'); return }
    audioRef.current?.pause()
    seek(cue.start - prePadding)
    play()
    window.clearTimeout(compareTimerRef.current)
    const playFor = ((cue.end - cue.start) + prePadding + postPadding) / speed * 1000
    compareTimerRef.current = window.setTimeout(() => {
      pause()
      audioRef.current?.play().catch(() => setNotice('Your recording could not be played.'))
    }, playFor)
  }

  const mediaLabel = useMemo(() => mediaType === 'youtube' ? 'YouTube video' : localName || 'local media', [localName, mediaType])

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">影</span><span>Kage</span><small>shadowing studio</small></div>
        <div className="shortcuts"><kbd>Space</kbd> play <kbd>A</kbd><kbd>D</kbd> lines <kbd>R</kbd> replay</div>
      </header>

      {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss message"><Icon name="close" size={16} /></button></div>}

      <section className="workspace">
        <div className="stage-column">
          <section className="media-card">
            <div className="media-topline"><span className="live-dot" />{mediaType ? mediaLabel : 'YOUR PRACTICE ROOM'}<span>{subtitleName || 'No subtitles loaded'}</span></div>
            <div className="player-wrap">
              {!mediaType && <div className="media-empty"><div className="kanji-watermark">聞</div><h1>Listen. Repeat. Own it.</h1><p>Load a YouTube lesson or a local media file to start your practice.</p></div>}
              {mediaType === 'youtube' && <div ref={ytMountRef} className="youtube-player" />}
              {mediaType === 'local' && <video ref={videoRef} src={localUrl} controls playsInline onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onLoadedMetadata={(event) => { event.currentTarget.playbackRate = speed }} />}
            </div>
          </section>

          <section className="control-card">
            <div className="transport">
              <button className="round-button" onClick={() => moveCue(-1)} aria-label="Previous sentence"><Icon name="back" /></button>
              <button className="play-button" onClick={togglePlayback} aria-label={isPlaying ? 'Pause' : 'Play'}>{isPlaying ? <Icon name="pause" size={24} /> : <Icon name="play" size={25} />}</button>
              <button className="round-button" onClick={() => moveCue(1)} aria-label="Next sentence"><Icon name="forward" /></button>
              <button className="replay-button" onClick={replay}><Icon name="replay" size={17} /> Replay line</button>
            </div>
            <div className="control-divider" />
            <div className="control-group"><span className="control-label">SPEED</span><div className="segmented">{SPEEDS.map((value) => <button key={value} className={speed === value ? 'selected' : ''} onClick={() => updatePlaybackSpeed(value)}>{value.toFixed(2)}×</button>)}</div></div>
            <div className="control-divider" />
            <button className={`cloze-control ${isClozed ? 'enabled' : ''}`} onClick={() => setIsClozed((value) => !value)}><Icon name="eye" size={17} />{isClozed ? 'Reveal on hover' : 'Blur transcript'}</button>
          </section>

          <section className="practice-grid">
            <div className="settings-card">
              <div className="section-title"><span className="eyebrow">PLAYBACK BEHAVIOR</span><h2>Practice mode</h2></div>
              <div className="mode-list">{MODES.map((item) => <button key={item.id} className={`mode-option ${mode === item.id ? 'selected' : ''}`} onClick={() => setMode(item.id)}><span className="radio" /><span><strong>{item.label}</strong><small>{item.detail}</small></span></button>)}</div>
              <div className="padding-row"><label>Pre-roll <output>{prePadding.toFixed(1)}s</output><input type="range" min="0" max="1" step="0.1" value={prePadding} onChange={(event) => setPrePadding(Number(event.target.value))} /></label><label>Post-roll <output>{postPadding.toFixed(1)}s</output><input type="range" min="0" max="1" step="0.1" value={postPadding} onChange={(event) => setPostPadding(Number(event.target.value))} /></label></div>
            </div>

            <div className="recording-card">
              <div className="section-title"><span className="eyebrow">YOUR VOICE</span><h2>Mirror the line</h2></div>
              <p>{selectedCue ? plainText(selectedCue.text) : 'Choose a subtitle line, then record your answer.'}</p>
              <div className="record-actions"><button className={`record-button ${recording ? 'recording' : ''}`} onClick={recording ? stopRecording : startRecording}><Icon name="mic" size={18} />{recording ? 'Stop recording' : 'Record my voice'}</button>{recordedUrl && <button className="compare-button" onClick={compareRecording}>A/B compare <span>{formatTime(recordedDuration)}</span></button>}</div>
              {recordedUrl && <audio ref={audioRef} src={recordedUrl} controls className="recorded-audio" />}
            </div>
          </section>

          <section className="loaders-card">
            <div className="loader-block"><span className="eyebrow">01 / MEDIA</span><h2>Bring your lesson</h2><div className="youtube-input"><input value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && handleYoutube()} placeholder="Paste a YouTube link" aria-label="YouTube URL" /><button onClick={handleYoutube}>Load</button></div>{youtubeStatus && <small className="helper-text">{youtubeStatus}</small>}<label className="file-button"><Icon name="upload" size={16} />Choose local media<input type="file" accept="video/mp4,video/webm,audio/mpeg,audio/mp3,audio/mp4,audio/ogg" onChange={(event) => handleLocalFile(event.target.files?.[0])} /></label></div>
            <div className="loader-block subtitle-loader"><span className="eyebrow">02 / SUBTITLES</span><h2>Add your script</h2><label className={`dropzone ${isDraggingSubtitles ? 'dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDraggingSubtitles(true) }} onDragLeave={() => setIsDraggingSubtitles(false)} onDrop={(event) => { event.preventDefault(); setIsDraggingSubtitles(false); readSubtitleFile(event.dataTransfer.files?.[0]) }}><Icon name="upload" size={19} /><span>Drop <strong>SRT / VTT</strong> here or browse</span><input type="file" accept=".srt,.vtt,text/vtt" onChange={(event) => readSubtitleFile(event.target.files?.[0])} /></label></div>
          </section>
        </div>
        <Transcript cues={cues} activeIndex={activeIndex} selectedIndex={selectedIndex} isClozed={isClozed} onSelect={(index) => jumpToCue(index)} />
      </section>
    </main>
  )
}
