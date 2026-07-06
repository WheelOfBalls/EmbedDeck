# EmbedDeck

EmbedDeck is a static React/Vite web player for pasted video embeds and direct video URLs.

## Features

- Paste iframe embed code, YouTube/Vimeo URLs, or direct video URLs.
- Local browser history for previous embeds.
- Strict iframe sandbox mode by default to block popups and top navigation where providers allow sandboxing.
- Compatibility mode for providers that reject sandboxed iframes.
- Native direct-video controls with Picture-in-Picture, Apple AirPlay attributes, and lazy Chromecast sender support.
- Responsive layouts for phone, tablet, desktop, and TV-sized browsers.

## Development

```bash
npm install
npm run dev
```

## Verification

```bash
npm run qa
```

This runs ESLint, Vitest, TypeScript, and a production Vite build.
