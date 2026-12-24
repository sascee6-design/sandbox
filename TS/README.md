# Tenebra

Self-contained TypeScript, React, Vite and PixiJS WebGL sandbox.

```bash
npm --prefix TS ci
npm --prefix TS run dev
```

```bash
npm --prefix TS run build
npm --prefix TS start
```

The root Rust/Bevy subsystem is built with `cargo +nightly run --release`.

## Controls

- A / D or arrows: move
- Shift: run
- Space: jump
- Q / K: dash
- Left mouse: context-sensitive attack, mining or building
- E: interact
- I / Tab: inventory
- 0–9: quick slots
- V: creative flight
- Escape: pause

Multiplayer uses manual WebRTC invitations and requires a reachable STUN server. The GitHub exporter uses tokens only in memory and never stores them.
