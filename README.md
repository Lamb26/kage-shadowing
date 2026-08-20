# Kage — Japanese Shadowing Studio

A static, browser-only Japanese shadowing workspace. It runs entirely on the client: local media never leaves the device, microphone recordings stay in the current browser session, and YouTube playback uses the official IFrame Player API.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`. The output is written to `dist/`.

## Use

1. Load a public YouTube link or select a local MP4, WebM, MP3, M4A, or OGG file.
2. For YouTube videos, Kage enables YouTube’s own captions by default and prefers Japanese when it is available. To use the synchronized transcript, drop an SRT/VTT file into **Add your script**.
3. Click a transcript line to jump to it. Choose free play, auto-pause, or sentence loop as desired.
4. Use the microphone button to record yourself. **A/B compare** plays the selected source line followed by your recording.

Keyboard shortcuts: `Space` play/pause, `A` or left arrow previous line, `D` or right arrow next line, and `R` replay line.

Caption content is cleaned before display and supports the `ruby`, `rt`, `rp`, and `br` HTML tags, so subtitle files that include furigana markup retain it.

## Deploy to GitHub Pages

1. Create an empty GitHub repository and add these project files to its `main` branch.
2. In the repository’s **Settings → Pages**, set the source to **GitHub Actions**.
3. Push to `main`. The included workflow builds and publishes the site.

Because the Vite base is relative (`./`), the build works under either a user/organization Pages site or a project Pages subpath.

## Browser notes

- Recording requires HTTPS (GitHub Pages provides this) or `localhost`, plus microphone permission.
- Some YouTube videos disable embedding; the app reports this in the loader.
- YouTube limits available playback speeds on individual videos; the player will use the closest available speed when necessary.
