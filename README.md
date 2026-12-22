# Tenebra

Procedural WebGL sandbox built with TypeScript, React, Vite and PixiJS.

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

The production build is a self-contained HTML application. Multiplayer uses manual WebRTC invitations and requires network access to a STUN server.

## Controls

- A / D or arrows: move
- Shift: run
- Space: jump
- Q / K: dash
- Left mouse: context-sensitive attack, mining or building
- I / Tab: inventory
- 0–9: quick slots
- Escape: pause

## Rust / Bevy subsystem

The Rust directory contains a minimal Bevy v0.20.1 application that renders only a black window.

```bash
cargo run --manifest-path Rust/Cargo.toml --release
```

The root GitHub Actions workflow builds explicit Web, Android, Linux, macOS and Windows artifacts without a build matrix. Android artifacts are shared libraries; the Web artifact contains HTML, JavaScript and optimized Wasm.

## GitHub export

The in-game GitHub exporter sends source files directly to api.github.com. Tokens are used only in memory and are never included in the project or stored in localStorage.
