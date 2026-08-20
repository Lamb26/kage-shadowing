const paths = {
  play: <path d="m8 5 11 7-11 7V5Z" />,
  pause: <path d="M7 5h3v14H7V5Zm7 0h3v14h-3V5Z" />,
  back: <path d="M19 20 9 12l10-8v16ZM5 5h2v14H5V5Z" />,
  forward: <path d="m5 4 10 8L5 20V4Zm12 1h2v14h-2V5Z" />,
  replay: <path d="M4 12a8 8 0 1 0 2.34-5.66M4 4v5h5" />,
  mic: <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0M12 18v3m-4 0h8" />,
  upload: <path d="M12 16V4m0 0L8 8m4-4 4 4M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />,
  eye: <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
}

export default function Icon({ name, size = 20, stroke = 1.8 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
