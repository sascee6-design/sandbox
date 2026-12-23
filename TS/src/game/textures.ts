import { CanvasSource, Texture } from "pixi.js";
import { Tile } from "./types";
import type { EnemyKind } from "./types";
import { hash } from "./world";

const TAU = Math.PI * 2;
type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
function makeTexture(w: number, h: number, scale: number, draw: Draw): Texture {
  const density = scale * 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * density); canvas.height = Math.ceil(h * density);
  const ctx = canvas.getContext("2d", { alpha: true })!;
  ctx.scale(density, density); ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  draw(ctx, w, h);
  const source = new CanvasSource({ resource: canvas, width: w, height: h, resolution: density, format: "rgba8unorm-srgb", alphaMode: "premultiply-alpha-on-upload", scaleMode: "linear", mipmapFilter: "linear", maxAnisotropy: 8, autoGenerateMipmaps: true, autoGarbageCollect: false });
  return new Texture({ source, label: `procedural-${w}x${h}` });
}
function gradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const result = ctx.createLinearGradient(x0, y0, x1, y1); for (const [at, color] of stops) result.addColorStop(at, color); return result;
}
function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, rotation = 0): void {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rotation, 0, TAU); ctx.fillStyle = color; ctx.fill();
}
function stone(ctx: CanvasRenderingContext2D, size: number, seed: number, dark = false): void {
  ctx.fillStyle = gradient(ctx, 0, 0, size, size, dark ? [[0, "#494b5b"], [.45, "#343744"], [1, "#232631"]] : [[0, "#898c98"], [.35, "#6b707d"], [1, "#424855"]]);
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 58; i++) {
    const x = hash(i, seed, 11) * size, y = hash(i, seed, 12) * size, r = .3 + hash(i, seed, 13) * 1.2;
    ellipse(ctx, x, y, r * 1.5, r, i % 4 ? "rgba(18,22,31,.17)" : "rgba(238,239,244,.16)");
  }
  for (let i = 0; i < 5; i++) {
    const x = hash(i, seed, 14) * 40, y = hash(i, seed, 15) * 40;
    ctx.strokeStyle = "rgba(24,25,35,.35)"; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5, y + 3); ctx.lineTo(x + 2, y + 8); ctx.lineTo(x + 8, y + 12); ctx.stroke();
    ctx.strokeStyle = "rgba(235,232,242,.09)"; ctx.beginPath(); ctx.moveTo(x + 1, y); ctx.lineTo(x + 6, y + 3); ctx.stroke();
  }
  for (let i = 0; i < 30; i++) {
    const x = hash(i, seed, 16) * size, y = hash(i, seed, 17) * size, length = 1 + hash(i, seed, 18) * 5;
    ctx.strokeStyle = i % 3 ? "rgba(9,13,22,.13)" : "rgba(255,255,255,.12)"; ctx.lineWidth = .35;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + length, y + (hash(i, seed, 19) - .5) * 2); ctx.stroke();
  }
  const sheen = gradient(ctx, 0, 0, size, size, [[0, "rgba(255,255,255,.13)"], [.32, "rgba(255,255,255,0)"], [.72, "rgba(9,12,22,0)"], [1, "rgba(5,8,15,.22)"]]);
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(0, 0, size, 1); ctx.fillRect(0, 0, 1, size);
  ctx.fillStyle = "rgba(7,9,15,.28)"; ctx.fillRect(size - 2, 0, 2, size); ctx.fillRect(0, size - 2, size, 2);
}
function ore(ctx: CanvasRenderingContext2D, size: number, seed: number, tile: Tile): void {
  stone(ctx, size, seed, tile === Tile.Diamond || tile === Tile.Gold);
  const palette = tile === Tile.Copper ? ["#7e4738", "#c47b54", "#e2a077"] : tile === Tile.Bronze ? ["#6d573b", "#b18b53", "#dbc080"] : tile === Tile.Iron ? ["#66717e", "#aebbc6", "#e0e4e7"] : tile === Tile.Gold ? ["#8a6429", "#d8ad43", "#f4d778"] : ["#397581", "#79c9d0", "#d1efed"];
  for (let i = 0; i < 8; i++) {
    const x = 5 + hash(i, seed, 21) * 38, y = 6 + hash(i, seed, 22) * 36, rx = 2.5 + hash(i, seed, 23) * 5, ry = 2 + hash(i, seed, 24) * 4;
    ctx.save(); ctx.translate(x, y); ctx.rotate((hash(i, seed, 25) - .5) * 1.4);
    ctx.beginPath(); ctx.moveTo(-rx, -ry * .3); ctx.lineTo(-rx * .25, -ry); ctx.lineTo(rx * .75, -ry * .55); ctx.lineTo(rx, ry * .35); ctx.lineTo(rx * .1, ry); ctx.lineTo(-rx * .8, ry * .45); ctx.closePath();
    ctx.fillStyle = gradient(ctx, -rx, -ry, rx, ry, [[0, palette[2]], [.35, palette[1]], [1, palette[0]]]); ctx.fill(); ctx.strokeStyle = "rgba(27,27,34,.38)"; ctx.lineWidth = .65; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.moveTo(-rx * .4, -ry * .4); ctx.lineTo(rx * .35, -ry * .6); ctx.stroke(); ctx.restore();
  }
}

function rasterTile(ctx: CanvasRenderingContext2D, tile: Tile, px: number, py: number, size: number, variant: number, biome: number): void {
  ctx.save(); ctx.translate(px, py); const seed = variant + tile * 19;
  if (tile === Tile.Stone || tile === Tile.Bedrock) stone(ctx, size, seed, tile === Tile.Bedrock);
  else if (tile >= Tile.Copper && tile <= Tile.Diamond) ore(ctx, size, seed, tile);
  else if (tile === Tile.Dirt || tile === Tile.Grass || tile === Tile.Snow) {
    const frozen = tile === Tile.Snow || biome === 1;
    ctx.fillStyle = gradient(ctx, 0, 0, size, size, frozen ? [[0, "#85818c"], [.4, "#696875"], [1, "#414652"]] : [[0, "#806c6b"], [.35, "#66575f"], [1, "#42434e"]]); ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 48; i++) ellipse(ctx, hash(i, seed, 31) * size, 7 + hash(i, seed, 32) * 41, .4 + hash(i, seed, 33) * 1.6, .4 + hash(i, seed, 34), i % 5 ? "rgba(30,27,36,.2)" : "rgba(229,203,190,.22)");
    for (let i = 0; i < 4; i++) { const y = 16 + i * 9; ctx.strokeStyle = "rgba(215,190,180,.11)"; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(12, y - 2, 31, y + 2, size, y - 1); ctx.stroke(); }
    if (tile === Tile.Grass) {
      ctx.fillStyle = gradient(ctx, 0, 0, 0, 17, [[0, "#a6b99b"], [.35, "#7f9c81"], [1, "#425f52"]]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size, 0); ctx.lineTo(size, 7);
      for (let x = size; x >= 0; x -= 3) ctx.lineTo(x, 6 + hash(x, seed, 37) * 7); ctx.closePath(); ctx.fill();
      for (let x = 1; x < size; x += 2.5) { const height = 3 + hash(Math.floor(x * 2), seed, 38) * 8, lean = hash(Math.floor(x * 3), seed, 39) * 5 - 2.5; ctx.strokeStyle = x % 4 > 2 ? "rgba(192,208,165,.78)" : "rgba(66,105,74,.88)"; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(x, 8); ctx.quadraticCurveTo(x + lean * .35, 3, x + lean, 8 - height); ctx.stroke(); }
    } else if (tile === Tile.Snow) {
      ctx.fillStyle = gradient(ctx, 0, 0, 0, 17, [[0, "#f0f1f2"], [.45, "#cbd5dc"], [1, "#94a7b5"]]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size, 0); ctx.lineTo(size, 8); for (let x = size; x >= 0; x -= 6) ctx.lineTo(x, 8 + hash(x, seed, 40) * 5); ctx.closePath(); ctx.fill();
    }
  } else if (tile === Tile.Sand) {
    ctx.fillStyle = gradient(ctx, 0, 0, 0, size, [[0, "#b7a797"], [.4, "#978a82"], [1, "#766f70"]]); ctx.fillRect(0, 0, size, size); ctx.strokeStyle = "rgba(236,215,195,.24)"; ctx.lineWidth = .8;
    for (let i = 0; i < 6; i++) { const y = 5 + i * 8; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(12, y - 3, 33, y + 3, size, y); ctx.stroke(); }
    for (let i = 0; i < 36; i++) ellipse(ctx, hash(i, seed, 50) * size, hash(i, seed, 51) * size, .55, .55, "rgba(60,53,58,.18)");
  } else if (tile === Tile.Moonstone) {
    stone(ctx, size, seed, true); ctx.strokeStyle = "rgba(195,174,231,.65)"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(8, 39); ctx.lineTo(17, 29); ctx.lineTo(15, 21); ctx.lineTo(29, 8); ctx.moveTo(17, 29); ctx.lineTo(28, 34); ctx.lineTo(39, 28); ctx.stroke();
  } else if (tile === Tile.Crystal) {
    stone(ctx, size, seed, true); const shards = [[6, 42, 16, 12], [17, 44, 30, 3], [30, 43, 41, 16]];
    for (const [x0, y0, x1, y1] of shards) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 3, y1 + 8); ctx.lineTo(x1, y1); ctx.lineTo(x1 + 4, y1 + 10); ctx.lineTo(x1 + 2, y0); ctx.closePath(); ctx.fillStyle = gradient(ctx, x0, y0, x1, y1, [[0, "#625d82"], [.42, "#c9bde5"], [.58, "#e2d9ef"], [1, "#81789f"]]); ctx.fill(); ctx.strokeStyle = "rgba(239,231,255,.52)"; ctx.lineWidth = .8; ctx.stroke(); }
  } else if (tile === Tile.Wood) {
    ctx.fillStyle = gradient(ctx, 0, 0, size, 0, [[0, "#806a6b"], [.5, "#62545a"], [1, "#473f49"]]); ctx.fillRect(0, 0, size, size);
    for (let x = 5; x < size; x += 8) { ctx.strokeStyle = x % 3 ? "rgba(221,187,174,.2)" : "rgba(40,32,40,.32)"; ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x - 3, 13, x + 4, 29, x, size); ctx.stroke(); }
  } else if (tile === Tile.Leaves) for (let i = 0; i < 24; i++) ellipse(ctx, hash(i, seed, 70) * size, hash(i, seed, 71) * size, 4 + hash(i, seed, 72) * 5, 2.5 + hash(i, seed, 73) * 3, i % 3 === 0 ? "#94aa96" : i % 2 ? "#5d7b69" : "#76917c", hash(i, seed, 74) * TAU);
  ctx.restore();
}

const TILE_SAMPLE = 96;
const ATLAS_ROW = TILE_SAMPLE * 16;
const ATLAS_WIDTH = TILE_SAMPLE * 4;
const tileAtlases = new Map<number, HTMLCanvasElement>();
const tileSources = new Map<number, CanvasSource>();

function buildTileAtlas(biome: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = TILE_SAMPLE * 4; canvas.height = TILE_SAMPLE * 16;
  const ctx = canvas.getContext("2d", { alpha: true })!;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  for (let tile = 1; tile < 16; tile++) for (let variant = 0; variant < 4; variant++) {
    ctx.save(); ctx.translate(variant * TILE_SAMPLE, tile * TILE_SAMPLE); ctx.scale(2, 2);
    rasterTile(ctx, tile as Tile, 0, 0, 48, variant, biome); ctx.restore();
  }
  return canvas;
}

export function paintTile(ctx: CanvasRenderingContext2D, tile: Tile, px: number, py: number, size: number, variant: number, biome: number): void {
  if (tile === Tile.Air) return;
  let atlas = tileAtlases.get(biome);
  if (atlas === undefined) { atlas = buildTileAtlas(biome); tileAtlases.set(biome, atlas); }
  ctx.drawImage(atlas, (variant & 3) * TILE_SAMPLE, tile * TILE_SAMPLE, TILE_SAMPLE, TILE_SAMPLE, px, py, size, size);
}

export function uploadTileAtlas(source: CanvasSource, biome: number): void {
  let atlas = tileAtlases.get(biome);
  if (atlas === undefined) { atlas = buildTileAtlas(biome); tileAtlases.set(biome, atlas); }
  let current = tileSources.get(biome);
  if (current === undefined) {
    current = new CanvasSource({ resource: atlas, width: ATLAS_WIDTH, height: ATLAS_ROW, resolution: 1, format: "rgba8unorm-srgb", alphaMode: "premultiply-alpha-on-upload", scaleMode: "linear", mipmapFilter: "linear", maxAnisotropy: 8, autoGenerateMipmaps: true, autoGarbageCollect: false });
    tileSources.set(biome, current);
  }
  const context = source.context2D;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = "copy";
  context.imageSmoothingEnabled = false;
  context.drawImage(atlas, 0, 0);
  context.globalCompositeOperation = "source-over";
}

export interface CharacterTextures { hairBack: Texture; strand: Texture; ear: Texture; head: Texture; blink: Texture; torso: Texture; arm: Texture; thigh: Texture; boot: Texture; sword: Texture; shadow: Texture }
function makeHead(blink: boolean): Texture {
  return makeTexture(112, 108, 2, ctx => {
    const face = ctx.createRadialGradient(46, 37, 5, 55, 55, 50); face.addColorStop(0, "#fffaf7"); face.addColorStop(.72, "#e9e1e3"); face.addColorStop(1, "#c9c2ce");
    ctx.beginPath(); ctx.moveTo(23, 31); ctx.bezierCurveTo(16, 56, 24, 88, 49, 94); ctx.quadraticCurveTo(64, 99, 82, 86); ctx.bezierCurveTo(99, 70, 99, 38, 85, 23); ctx.quadraticCurveTo(48, 4, 23, 31); ctx.closePath(); ctx.fillStyle = face; ctx.fill(); ctx.strokeStyle = "#3a3744"; ctx.lineWidth = 2; ctx.stroke();
    for (const [x, y] of [[43, 58], [72, 57]]) {
      ctx.save(); ctx.translate(x, y); if (blink) ctx.scale(1, .08); ctx.fillStyle = gradient(ctx, 0, -13, 0, 14, [[0, "#332f3d"], [.55, "#736b82"], [1, "#b7adc2"]]); ctx.beginPath(); ctx.ellipse(0, 0, 9, 13, 0, 0, TAU); ctx.fill();
      ellipse(ctx, 2, 3, 4, 7, "#302c39"); ellipse(ctx, -3, -5, 2.8, 3.4, "#fff"); ellipse(ctx, 4, 6, 1.4, 1.4, "#f4efff"); ctx.restore();
      ctx.strokeStyle = "#3b3543"; ctx.lineWidth = 2.1; ctx.beginPath(); ctx.moveTo(x - 9, y - 12); ctx.quadraticCurveTo(x, y - 17, x + 9, y - 11); ctx.stroke();
    }
    ellipse(ctx, 32, 74, 7, 2.5, "rgba(181,120,145,.16)"); ellipse(ctx, 82, 73, 7, 2.5, "rgba(181,120,145,.16)"); ctx.strokeStyle = "#796773"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(53, 80); ctx.quadraticCurveTo(57, 83, 61, 79); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18, 38); ctx.bezierCurveTo(14, 9, 44, -2, 68, 6); ctx.bezierCurveTo(96, 3, 108, 30, 94, 57); ctx.lineTo(85, 71); ctx.lineTo(82, 44); ctx.lineTo(72, 65); ctx.lineTo(66, 38); ctx.lineTo(54, 63); ctx.lineTo(47, 37); ctx.lineTo(34, 62); ctx.lineTo(30, 43); ctx.lineTo(20, 59); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 25, 5, 85, 68, [[0, "#ecebf0"], [.35, "#c6c5cf"], [.72, "#a3a3b1"], [1, "#7c7e8e"]]); ctx.fill(); ctx.strokeStyle = "#3a3845"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.52)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30, 20); ctx.quadraticCurveTo(44, 7, 59, 12); ctx.moveTo(72, 14); ctx.quadraticCurveTo(85, 18, 88, 31); ctx.stroke();
  });
}
function createCharacterTextures(): CharacterTextures {
  const hairBack = makeTexture(132, 164, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(27, 17); ctx.bezierCurveTo(3, 46, 17, 80, 10, 118); ctx.bezierCurveTo(7, 141, 24, 151, 15, 162); ctx.bezierCurveTo(36, 156, 32, 130, 41, 115); ctx.bezierCurveTo(39, 143, 57, 153, 51, 163); ctx.bezierCurveTo(71, 151, 64, 126, 74, 112); ctx.bezierCurveTo(82, 139, 98, 150, 111, 145); ctx.bezierCurveTo(96, 121, 122, 92, 108, 63); ctx.bezierCurveTo(122, 31, 93, 3, 65, 6); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 22, 10, 108, 150, [[0, "#dedde5"], [.28, "#bdbcc8"], [.65, "#9596a6"], [1, "#696d80"]]); ctx.fill(); ctx.strokeStyle = "#3b3a48"; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < 9; i++) { const x = 22 + i * 10; ctx.strokeStyle = i % 3 ? "rgba(52,52,67,.24)" : "rgba(246,244,251,.33)"; ctx.beginPath(); ctx.moveTo(x, 35); ctx.bezierCurveTo(x - 8, 71, x + 7, 110, x - 2, 143); ctx.stroke(); }
  });
  const strand = makeTexture(30, 118, 2, ctx => { ctx.beginPath(); ctx.moveTo(8, 0); ctx.bezierCurveTo(28, 30, 1, 72, 23, 114); ctx.bezierCurveTo(5, 108, 8, 79, 4, 59); ctx.bezierCurveTo(-2, 34, 1, 12, 8, 0); ctx.closePath(); ctx.fillStyle = gradient(ctx, 2, 0, 25, 110, [[0, "#d7d5df"], [.55, "#a5a5b4"], [1, "#777b8d"]]); ctx.fill(); ctx.strokeStyle = "#373644"; ctx.stroke(); });
  const ear = makeTexture(48, 116, 2, ctx => { ctx.beginPath(); ctx.moveTo(16, 110); ctx.bezierCurveTo(1, 79, 3, 26, 17, 7); ctx.bezierCurveTo(26, -5, 42, 12, 43, 36); ctx.bezierCurveTo(46, 70, 33, 98, 29, 112); ctx.closePath(); ctx.fillStyle = gradient(ctx, 5, 5, 42, 110, [[0, "#eeedf1"], [.45, "#c5c4cf"], [1, "#898c9c"]]); ctx.fill(); ctx.strokeStyle = "#3c3b47"; ctx.lineWidth = 2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(21, 96); ctx.bezierCurveTo(12, 65, 14, 30, 23, 17); ctx.bezierCurveTo(32, 20, 34, 41, 31, 62); ctx.bezierCurveTo(30, 78, 26, 89, 21, 96); ctx.fillStyle = "rgba(133,111,139,.27)"; ctx.fill(); });
  const torso = makeTexture(76, 82, 2, ctx => { ctx.beginPath(); ctx.moveTo(15, 17); ctx.quadraticCurveTo(38, 4, 61, 17); ctx.lineTo(65, 65); ctx.quadraticCurveTo(38, 77, 11, 65); ctx.closePath(); ctx.fillStyle = gradient(ctx, 12, 10, 65, 70, [[0, "#65606d"], [.45, "#3d3a46"], [1, "#252630"]]); ctx.fill(); ctx.strokeStyle = "#2c2c36"; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#26252e"; ctx.fillRect(11, 53, 54, 10); ctx.fillStyle = "#c6bdcc"; ctx.fillRect(34, 53, 12, 10); for (let i = 0; i < 4; i++) { ellipse(ctx, 33, 24 + i * 6, 1.4, 1.4, "#ded5e2"); ellipse(ctx, 42, 24 + i * 6, 1.4, 1.4, "#ded5e2"); } for (let i = 0; i < 10; i++) ellipse(ctx, 12 + i * 5.7, 16 + Math.sin(i / 9 * Math.PI) * 5, 5, 4.5, i % 2 ? "#d8d3dc" : "#eee8eb"); });
  const arm = makeTexture(34, 70, 2, ctx => { ctx.beginPath(); ctx.moveTo(9, 3); ctx.quadraticCurveTo(18, -1, 25, 5); ctx.lineTo(24, 44); ctx.quadraticCurveTo(16, 49, 8, 43); ctx.closePath(); ctx.fillStyle = gradient(ctx, 8, 0, 27, 45, [[0, "#5d5865"], [1, "#32323d"]]); ctx.fill(); ctx.strokeStyle = "#30303a"; ctx.lineWidth = 2; ctx.stroke(); for (let i = 0; i < 7; i++) ellipse(ctx, 8 + i * 3, 44 + Math.sin(i) * 2, 4, 4, i % 2 ? "#d6d1da" : "#eee8eb"); ellipse(ctx, 17, 57, 7, 10, "#eee7e8", -.15); });
  const thigh = makeTexture(30, 43, 2, ctx => { ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(25, 0); ctx.lineTo(23, 39); ctx.quadraticCurveTo(14, 44, 6, 38); ctx.closePath(); ctx.fillStyle = gradient(ctx, 5, 0, 26, 40, [[0, "#625d6b"], [1, "#34343f"]]); ctx.fill(); ctx.strokeStyle = "#30303a"; ctx.lineWidth = 2; ctx.stroke(); });
  const boot = makeTexture(42, 66, 2, ctx => { ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(30, 0); ctx.lineTo(29, 42); ctx.quadraticCurveTo(41, 45, 39, 56); ctx.quadraticCurveTo(21, 65, 5, 55); ctx.lineTo(8, 38); ctx.closePath(); ctx.fillStyle = gradient(ctx, 6, 0, 36, 60, [[0, "#66616f"], [.4, "#45434f"], [1, "#242630"]]); ctx.fill(); ctx.strokeStyle = "#292a34"; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = "#b9afc2"; ctx.lineWidth = 1.2; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(12, 8 + i * 6); ctx.lineTo(27, 12 + i * 6); ctx.moveTo(27, 8 + i * 6); ctx.lineTo(12, 12 + i * 6); ctx.stroke(); } });
  const sword = makeTexture(112, 28, 2, ctx => { ctx.beginPath(); ctx.moveTo(4, 11); ctx.lineTo(87, 6); ctx.lineTo(108, 13); ctx.lineTo(86, 18); ctx.lineTo(4, 17); ctx.closePath(); ctx.fillStyle = gradient(ctx, 0, 5, 0, 20, [[0, "#817a96"], [.42, "#f4efff"], [.58, "#c8bedb"], [1, "#6c6681"]]); ctx.fill(); ctx.strokeStyle = "#494258"; ctx.stroke(); ctx.fillStyle = "#b8aaca"; ctx.fillRect(3, 3, 6, 24); });
  const shadow = makeTexture(96, 24, 1, ctx => { const g = ctx.createRadialGradient(48, 12, 1, 48, 12, 45); g.addColorStop(0, "rgba(8,9,15,.35)"); g.addColorStop(1, "rgba(8,9,15,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 96, 24); });
  return { hairBack, strand, ear, head: makeHead(false), blink: makeHead(true), torso, arm, thigh, boot, sword, shadow };
}
function createTrunk(biome: number, variant: number): Texture {
  return makeTexture(150, 270, 1.5, (ctx, _w, h) => {
    const lean = (hash(variant, biome, 200) - .5) * 28, colors = biome === 1 ? ["#817983", "#514e5b", "#353944"] : ["#806c6c", "#584c53", "#393640"];
    ctx.beginPath(); ctx.moveTo(55, h); ctx.quadraticCurveTo(68, 188, 63 + lean, 80); ctx.lineTo(75 + lean, 9); ctx.lineTo(91 + lean, 12); ctx.quadraticCurveTo(88, 95, 92, 167); ctx.quadraticCurveTo(94, 224, 111, h); ctx.lineTo(88, h - 4); ctx.lineTo(78, h - 20); ctx.lineTo(70, h - 3); ctx.closePath(); ctx.fillStyle = gradient(ctx, 45, 0, 112, 0, [[0, colors[0]], [.42, colors[1]], [1, colors[2]]]); ctx.fill(); ctx.strokeStyle = "#34323c"; ctx.lineWidth = 2; ctx.stroke();
    for (let branch = 0; branch < 6; branch++) { const side = branch % 2 ? 1 : -1, y = 45 + branch * 26, startX = 77 + lean * (1 - y / h); ctx.beginPath(); ctx.moveTo(startX, y + 35); ctx.quadraticCurveTo(startX + side * 24, y + 16, startX + side * (43 + branch * 2), y); ctx.quadraticCurveTo(startX + side * 34, y + 24, startX + 5, y + 43); ctx.closePath(); ctx.fillStyle = colors[branch % 3]; ctx.fill(); }
    for (let i = 0; i < 18; i++) { const x = 64 + hash(i, variant, 211) * 30, y = 35 + hash(i, variant, 212) * 215; ctx.strokeStyle = i % 3 ? "rgba(31,29,38,.28)" : "rgba(225,199,190,.17)"; ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - 4, y + 12, x + 4, y + 26, x - 1, y + 39); ctx.stroke(); }
  });
}
function createCrown(biome: number, variant: number, cluster: number): Texture {
  return makeTexture(160, 125, 1.5, (ctx, w, h) => {
    const palettes = biome === 1 ? ["#c4d0d0", "#91a7a5", "#6f8986", "#506d6c"] : ["#a6b89e", "#7f9b82", "#5e806d", "#456659"], seed = variant * 13 + cluster * 47 + biome * 101;
    for (let i = 0; i < 86; i++) { const angle = hash(i, seed, 301) * TAU, radius = Math.sqrt(hash(i, seed, 302)), x = w / 2 + Math.cos(angle) * radius * 70, y = h / 2 + Math.sin(angle) * radius * 48, light = Math.max(0, Math.min(3, Math.floor((1 - y / h) * 2 + hash(i, seed, 303) * 2))), rx = 5 + hash(i, seed, 304) * 8, ry = 3 + hash(i, seed, 305) * 5, rotation = hash(i, seed, 306) * TAU; ellipse(ctx, x + 2, y + 3, rx, ry, "rgba(28,42,38,.18)", rotation); ellipse(ctx, x, y, rx, ry, palettes[light], rotation); }
    if (biome === 1) for (let i = 0; i < 18; i++) ellipse(ctx, 15 + hash(i, seed, 307) * 130, 12 + hash(i, seed, 308) * 55, 3, 1.5, "rgba(239,244,244,.65)");
  });
}
function createEnemy(kind: EnemyKind): Texture {
  const boss = kind === "warden" || kind === "oracle";
  return makeTexture(boss ? 230 : 120, boss ? 250 : 120, 1.5, (ctx, w, h) => {
    ctx.translate(w / 2, h - 8);
    if (kind === "slime") {
      ctx.beginPath(); ctx.moveTo(-42, 0); ctx.bezierCurveTo(-48, -47, -26, -70, 0, -72); ctx.bezierCurveTo(34, -72, 50, -38, 43, 0); ctx.quadraticCurveTo(20, 9, 0, 2); ctx.quadraticCurveTo(-22, 9, -42, 0); ctx.fillStyle = gradient(ctx, 0, -72, 0, 0, [[0, "#b5c9bc"], [.5, "#7fa494"], [1, "#486e64"]]); ctx.fill(); ctx.strokeStyle = "#344d47"; ctx.lineWidth = 2; ctx.stroke(); ellipse(ctx, -14, -34, 4, 7, "#263d38"); ellipse(ctx, 15, -34, 4, 7, "#263d38"); ellipse(ctx, -17, -54, 13, 5, "rgba(255,255,255,.35)", -.35);
    } else if (kind === "beetle") {
      for (const side of [-1, 1]) for (let leg = 0; leg < 3; leg++) { ctx.strokeStyle = "#2b2d36"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(side * (15 + leg * 9), -17); ctx.lineTo(side * (27 + leg * 9), -1); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(0, -31, 48, 33, 0, Math.PI, TAU); ctx.lineTo(48, -12); ctx.quadraticCurveTo(0, 7, -48, -12); ctx.closePath(); ctx.fillStyle = gradient(ctx, -40, -60, 40, 0, [[0, "#8b8797"], [.42, "#51515f"], [1, "#292c37"]]); ctx.fill(); ctx.strokeStyle = "#292b35"; ctx.lineWidth = 2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(34, -43); ctx.lineTo(58, -57); ctx.lineTo(45, -32); ctx.fillStyle = "#b2aaba"; ctx.fill(); ellipse(ctx, 30, -35, 5, 3, "#d2b5d4");
    } else if (kind === "moth") {
      for (const side of [-1, 1]) { ctx.save(); ctx.scale(side, 1); ctx.beginPath(); ctx.moveTo(7, -45); ctx.bezierCurveTo(36, -89, 73, -65, 48, -30); ctx.bezierCurveTo(69, -4, 26, 9, 6, -20); ctx.closePath(); ctx.fillStyle = gradient(ctx, 0, -60, 60, -10, [[0, "rgba(220,214,231,.92)"], [1, "rgba(112,104,139,.55)"]]); ctx.fill(); ctx.strokeStyle = "#554d65"; ctx.stroke(); ctx.restore(); }
      ellipse(ctx, 0, -35, 14, 34, "#55505f"); ellipse(ctx, -5, -50, 2.5, 3, "#e0ccea"); ellipse(ctx, 5, -50, 2.5, 3, "#e0ccea");
    } else if (kind === "spitter") {
      ctx.strokeStyle = "#42564a"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-8, -40, 3, -72); ctx.stroke(); for (const side of [-1, 1]) ellipse(ctx, side * 22, -25, 23, 9, "#6f8d73", side * .4); ctx.beginPath(); ctx.moveTo(-48, -67); ctx.quadraticCurveTo(-30, -117, 0, -110); ctx.quadraticCurveTo(36, -117, 50, -67); ctx.quadraticCurveTo(0, -48, -48, -67); ctx.fillStyle = gradient(ctx, 0, -110, 0, -55, [[0, "#b39bb6"], [.55, "#806d8b"], [1, "#50475f"]]); ctx.fill(); ctx.strokeStyle = "#453d51"; ctx.stroke(); ellipse(ctx, 13, -66, 7, 5, "#28232e");
    } else if (kind === "warden") {
      for (const side of [-1, 1]) { ctx.strokeStyle = "#353743"; ctx.lineWidth = 29; ctx.beginPath(); ctx.moveTo(side * 30, -72); ctx.lineTo(side * 37, -6); ctx.stroke(); ctx.strokeStyle = "#797b89"; ctx.lineWidth = 17; ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-58, -157); ctx.lineTo(-39, -50); ctx.quadraticCurveTo(0, -25, 42, -52); ctx.lineTo(58, -157); ctx.lineTo(28, -188); ctx.lineTo(-30, -188); ctx.closePath(); ctx.fillStyle = gradient(ctx, -55, -180, 55, -35, [[0, "#a4a6b3"], [.4, "#5b5e6d"], [1, "#2d303d"]]); ctx.fill(); ctx.strokeStyle = "#292c37"; ctx.lineWidth = 3; ctx.stroke();
      for (const side of [-1, 1]) { ctx.save(); ctx.translate(side * 31, -190); ctx.rotate(side * .16); ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(side * 15, -70, side * 2, -100); ctx.quadraticCurveTo(side * 40, -58, 14, 5); ctx.closePath(); ctx.fillStyle = "#9294a2"; ctx.fill(); ctx.restore(); }
      ellipse(ctx, 0, -184, 48, 46, "#686b79"); ctx.fillStyle = "#292c37"; ctx.fillRect(-41, -198, 82, 20); ctx.fillStyle = "#c4d5e7"; ctx.fillRect(-10, -190, 24, 4); ctx.save(); ctx.translate(0, -117); ctx.rotate(Math.PI / 4); ctx.fillStyle = "#b7a4ce"; ctx.fillRect(-15, -15, 30, 30); ctx.restore();
    } else {
      for (const side of [-1, 1]) for (let wing = 0; wing < 3; wing++) { ctx.save(); ctx.scale(side, 1); ctx.rotate((wing - 1) * .25); ctx.beginPath(); ctx.moveTo(12, -130); ctx.bezierCurveTo(65, -200 + wing * 15, 115, -140, 54, -80 + wing * 7); ctx.quadraticCurveTo(22, -60, 12, -105); ctx.closePath(); ctx.fillStyle = wing % 2 ? "rgba(157,145,187,.65)" : "rgba(218,208,230,.75)"; ctx.fill(); ctx.strokeStyle = "#50465f"; ctx.stroke(); ctx.restore(); }
      const body = ctx.createRadialGradient(-12, -160, 4, 0, -120, 70); body.addColorStop(0, "#e5dfe8"); body.addColorStop(1, "#5c5469"); ctx.beginPath(); ctx.ellipse(0, -120, 50, 70, 0, 0, TAU); ctx.fillStyle = body; ctx.fill(); ellipse(ctx, 0, -130, 34, 19, "#292531"); ellipse(ctx, 7, -130, 12, 16, "#c3add8"); ellipse(ctx, 10, -136, 4, 5, "#fff5ff");
      for (let ring = 0; ring < 3; ring++) { ctx.strokeStyle = `rgba(203,185,227,${.55 - ring * .12})`; ctx.beginPath(); ctx.ellipse(0, -120, 75 + ring * 18, 38 + ring * 8, ring * .4, 0, TAU); ctx.stroke(); }
    }
  });
}
function createStructure(kind: string): Texture {
  const gate = kind === "warden" || kind === "oracle";
  return makeTexture(gate ? 180 : 110, gate ? 220 : 150, 1.5, (ctx, w, h) => {
    ctx.translate(w / 2, h);
    if (gate) { ctx.strokeStyle = gradient(ctx, -60, -180, 60, 0, [[0, "#8c899c"], [1, "#414350"]]); ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(-57, 0); ctx.lineTo(-54, -125); ctx.quadraticCurveTo(0, -205, 54, -125); ctx.lineTo(57, 0); ctx.stroke(); ctx.strokeStyle = "rgba(213,199,235,.55)"; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, -96, 26 + i * 12, i * .4, Math.PI * 1.35 + i * .4); ctx.stroke(); } }
    else { ctx.beginPath(); ctx.moveTo(-29, 0); ctx.lineTo(-18, -88); ctx.lineTo(0, -132); ctx.lineTo(20, -86); ctx.lineTo(29, 0); ctx.closePath(); ctx.fillStyle = gradient(ctx, -25, -120, 25, 0, [[0, "#a09cac"], [.45, "#696a7b"], [1, "#383b49"]]); ctx.fill(); ctx.strokeStyle = "#30323e"; ctx.stroke(); ctx.strokeStyle = "#c6b6df"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -70, 17, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-21, -70); ctx.lineTo(21, -70); ctx.moveTo(0, -93); ctx.lineTo(0, -45); ctx.stroke(); }
  });
}
function createSky(top: string, middle: string, bottom: string): Texture { return makeTexture(16, 512, 1, (ctx, w, h) => { ctx.fillStyle = gradient(ctx, 0, 0, 0, h, [[0, top], [.58, middle], [1, bottom]]); ctx.fillRect(0, 0, w, h); }); }
function createMountain(layer: number): Texture { return makeTexture(1024, 300, 1, (ctx, w, h) => { ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += 32) ctx.lineTo(x, h * .63 - Math.abs(Math.sin(x * .008 + layer * 2)) * (90 - layer * 15) - Math.sin(x * .021 + layer) * 25); ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = layer === 0 ? "rgba(37,42,58,.38)" : layer === 1 ? "rgba(34,43,51,.52)" : "rgba(34,46,47,.68)"; ctx.fill(); }); }
function createCloud(seed: number): Texture { return makeTexture(300, 130, 1, ctx => { for (let i = 0; i < 14; i++) { const x = 30 + hash(i, seed, 500) * 240, y = 35 + hash(i, seed, 501) * 55, g = ctx.createRadialGradient(x, y, 2, x, y, 35 + hash(i, seed, 502) * 25); g.addColorStop(0, "rgba(226,226,235,.18)"); g.addColorStop(1, "rgba(210,215,229,0)"); ctx.fillStyle = g; ctx.fillRect(x - 65, y - 65, 130, 130); } }); }
function createOrb(): Texture { return makeTexture(32, 32, 1, ctx => { const g = ctx.createRadialGradient(13, 12, 1, 16, 16, 15); g.addColorStop(0, "rgba(255,250,255,.95)"); g.addColorStop(.28, "rgba(213,183,229,.85)"); g.addColorStop(1, "rgba(138,102,163,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); }); }

export class TextureLibrary {
  readonly character = createCharacterTextures();
  readonly trunks: Texture[] = []; readonly crowns: Texture[] = [];
  readonly enemies = {} as Record<EnemyKind, Texture>; readonly structures = {} as Record<string, Texture>;
  readonly skies = [createSky("#080e22", "#202945", "#5d6076"), createSky("#10162d", "#38425e", "#8a7686"), createSky("#35415d", "#ba8890", "#e0af99"), createSky("#6f94b3", "#b6c6ce", "#ded7c5"), createSky("#72a2c4", "#b6d1db", "#e8dfc9"), createSky("#6e83a5", "#d3a28e", "#e6b891"), createSky("#34334f", "#a06878", "#d18c7d"), createSky("#11182e", "#343a58", "#716276"), createSky("#080e22", "#202945", "#5d6076")];
  readonly skyHours = [0, 4, 6, 8, 12, 16, 18, 20, 24];
  readonly mountains = [createMountain(0), createMountain(1), createMountain(2)]; readonly clouds = [createCloud(1), createCloud(2), createCloud(3)]; readonly orb = createOrb();
  readonly mote = makeTexture(16, 16, 1, ctx => { const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); });
  readonly shard = makeTexture(24, 48, 1.5, ctx => { ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(21, 20); ctx.lineTo(12, 48); ctx.lineTo(3, 20); ctx.closePath(); ctx.fillStyle = gradient(ctx, 0, 0, 24, 48, [[0, "#eee5fa"], [.45, "#b7a4d0"], [1, "#675979"]]); ctx.fill(); });
  readonly sun = makeTexture(128, 128, 1, ctx => { const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, "rgba(255,244,211,1)"); g.addColorStop(.36, "rgba(255,224,178,.85)"); g.addColorStop(1, "rgba(255,199,149,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); });
  readonly moon = makeTexture(128, 128, 1, ctx => { const g = ctx.createRadialGradient(60, 55, 5, 64, 64, 45); g.addColorStop(0, "#f0edf2"); g.addColorStop(.8, "#c5c5d4"); g.addColorStop(1, "rgba(170,172,196,0)"); ctx.fillStyle = g; ctx.fillRect(8, 8, 112, 112); ellipse(ctx, 48, 48, 9, 7, "rgba(104,105,130,.12)"); });
  constructor() {
    for (let biome = 0; biome < 3; biome++) for (let variant = 0; variant < 4; variant++) { this.trunks.push(createTrunk(biome, variant)); for (let cluster = 0; cluster < 3; cluster++) this.crowns.push(createCrown(biome, variant, cluster)); }
    const kinds: EnemyKind[] = ["slime", "beetle", "moth", "spitter", "warden", "oracle"]; for (const kind of kinds) this.enemies[kind] = createEnemy(kind);
    for (const kind of ["wind", "step", "warden", "oracle"]) this.structures[kind] = createStructure(kind);
  }
}
