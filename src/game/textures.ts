import { Texture } from "pixi.js";
import { Tile } from "./types";
import type { EnemyKind } from "./types";
import { hash } from "./world";

const TAU = Math.PI * 2;
type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function makeTexture(w: number, h: number, scale: number, draw: Draw): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale); canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  draw(ctx, w, h);
  return Texture.from(canvas);
}

function gradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const result = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) result.addColorStop(at, color);
  return result;
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, rotation = 0): void {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rotation, 0, TAU); ctx.fillStyle = color; ctx.fill();
}

function stoneBase(ctx: CanvasRenderingContext2D, size: number, seed: number, dark = false): void {
  ctx.fillStyle = gradient(ctx, 0, 0, size, size, dark
    ? [[0, "#484b59"], [.38, "#363946"], [1, "#242733"]]
    : [[0, "#858894"], [.32, "#6b707d"], [.7, "#555b69"], [1, "#424856"]]);
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5; i++) {
    const x = hash(i, seed, 101) * size, y = hash(i, seed, 102) * size;
    const w = 9 + hash(i, seed, 103) * 18, h = 6 + hash(i, seed, 104) * 13;
    ctx.beginPath(); ctx.moveTo(x - w * .6, y - h * .25); ctx.lineTo(x - w * .1, y - h * .6);
    ctx.lineTo(x + w * .55, y - h * .18); ctx.lineTo(x + w * .35, y + h * .55); ctx.lineTo(x - w * .4, y + h * .35); ctx.closePath();
    ctx.fillStyle = i % 2 ? "rgba(225,228,236,.045)" : "rgba(19,23,33,.075)"; ctx.fill();
    ctx.strokeStyle = dark ? "rgba(169,174,193,.07)" : "rgba(222,225,233,.09)"; ctx.lineWidth = .6; ctx.stroke();
  }
  for (let i = 0; i < 54; i++) {
    const x = hash(i, seed, 105) * size, y = hash(i, seed, 106) * size;
    const r = .25 + hash(i, seed, 107) * 1.05;
    ellipse(ctx, x, y, r * (1 + hash(i, seed, 108)), r, i % 4 ? "rgba(18,22,31,.17)" : "rgba(238,239,244,.16)");
  }
  for (let i = 0; i < 4; i++) {
    const y = 7 + i * 11 + hash(i, seed, 109) * 3;
    ctx.strokeStyle = dark ? "rgba(181,184,203,.07)" : "rgba(221,219,226,.09)"; ctx.lineWidth = .65;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(11, y - 2, 29, y + 3, size, y - 1); ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const x = 4 + hash(i, seed, 110) * 36, y = 5 + hash(i, seed, 111) * 33;
    ctx.strokeStyle = "rgba(20,23,33,.42)"; ctx.lineWidth = .8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4, y + 3); ctx.lineTo(x + 1, y + 7); ctx.lineTo(x + 7, y + 12); ctx.stroke();
    ctx.strokeStyle = "rgba(229,229,237,.09)"; ctx.beginPath(); ctx.moveTo(x + 1, y); ctx.lineTo(x + 5, y + 3); ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,.09)"; ctx.fillRect(0, 0, size, 1);
  ctx.fillStyle = "rgba(7,9,15,.2)"; ctx.fillRect(size - 2, 0, 2, size); ctx.fillRect(0, size - 2, size, 2);
}

function metalOre(ctx: CanvasRenderingContext2D, size: number, seed: number, tile: Tile): void {
  stoneBase(ctx, size, seed, tile === Tile.Diamond || tile === Tile.Gold);
  if (tile === Tile.Diamond) {
    const gems = [[8, 38, 17, 13], [20, 42, 31, 5], [32, 39, 40, 18]];
    for (const [x0, y0, x1, y1] of gems) {
      const middle = (x0 + x1) * .5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 2, y1 + 7); ctx.lineTo(x1, y1); ctx.lineTo(x1 + 3, y1 + 8); ctx.lineTo(x1 + 1, y0); ctx.closePath();
      ctx.fillStyle = gradient(ctx, x0, y0, x1, y1, [[0, "#397581"], [.35, "#79c9d0"], [.52, "#d1efed"], [1, "#4c9ca8"]]); ctx.fill();
      ctx.strokeStyle = "rgba(213,245,241,.65)"; ctx.lineWidth = .8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(middle, y0 - 2); ctx.lineTo(x0 + 2, y1 + 7); ctx.moveTo(middle, y0 - 2); ctx.lineTo(x1 + 1, y0); ctx.stroke();
      ctx.fillStyle = "rgba(238,255,251,.58)"; ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x1 - 2, y1 + 9); ctx.lineTo(middle, y0 - 4); ctx.closePath(); ctx.fill();
    }
    return;
  }
  const palette = tile === Tile.Copper ? ["#7e4738", "#c47b54", "#e2a077"]
    : tile === Tile.Bronze ? ["#6d573b", "#b18b53", "#dbc080"]
      : tile === Tile.Iron ? ["#66717e", "#aebbc6", "#e0e4e7"] : ["#8a6429", "#d8ad43", "#f4d778"];
  for (let i = 0; i < 8; i++) {
    const x = 5 + hash(i, seed, 210) * 38, y = 6 + hash(i, seed, 211) * 36;
    const rx = (tile === Tile.Iron ? 5 : 2.5) + hash(i, seed, 212) * 4, ry = 2 + hash(i, seed, 213) * 3.5;
    ctx.save(); ctx.translate(x, y); ctx.rotate((hash(i, seed, 214) - .5) * 1.4);
    ctx.beginPath(); ctx.moveTo(-rx, -ry * .3); ctx.lineTo(-rx * .25, -ry); ctx.lineTo(rx * .75, -ry * .55); ctx.lineTo(rx, ry * .35); ctx.lineTo(rx * .1, ry); ctx.lineTo(-rx * .8, ry * .45); ctx.closePath();
    ctx.fillStyle = gradient(ctx, -rx, -ry, rx, ry, [[0, palette[2]], [.35, palette[1]], [1, palette[0]]]); ctx.fill();
    ctx.strokeStyle = "rgba(27,27,34,.38)"; ctx.lineWidth = .65; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.moveTo(-rx * .45, -ry * .45); ctx.lineTo(rx * .35, -ry * .6); ctx.stroke();
    ctx.restore();
  }
  if (tile === Tile.Copper || tile === Tile.Gold || tile === Tile.Iron) {
    ctx.strokeStyle = palette[1]; ctx.lineWidth = tile === Tile.Gold ? 1.4 : 1;
    ctx.beginPath(); ctx.moveTo(2, 34); ctx.lineTo(12, 27); ctx.lineTo(19, 29); ctx.lineTo(28, 17); ctx.lineTo(39, 14); ctx.lineTo(46, 5); ctx.stroke();
    ctx.strokeStyle = palette[2]; ctx.lineWidth = .45; ctx.stroke();
  }
  if (tile === Tile.Copper) for (let i = 0; i < 9; i++) ellipse(ctx, hash(i, seed, 220) * size, hash(i, seed, 221) * size, 1.2, .8, "rgba(80,139,120,.72)");
  if (tile === Tile.Bronze) {
    ctx.strokeStyle = "rgba(224,195,131,.34)"; ctx.lineWidth = .8;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(10 + i * 9, 36 - i % 2 * 5, 2.2, 0, TAU); ctx.stroke(); }
  }
}

export function paintTile(ctx: CanvasRenderingContext2D, tile: Tile, px: number, py: number, size: number, variant: number, biome: number): void {
  ctx.save(); ctx.translate(px, py);
  const seed = variant + tile * 19;
  if (tile === Tile.Stone) stoneBase(ctx, size, seed);
  else if (tile === Tile.Bedrock) stoneBase(ctx, size, seed, true);
  else if (tile === Tile.Copper || tile === Tile.Bronze || tile === Tile.Iron || tile === Tile.Gold || tile === Tile.Diamond) metalOre(ctx, size, seed, tile);
  else if (tile === Tile.Dirt || tile === Tile.Grass || tile === Tile.Snow) {
    const frozen = tile === Tile.Snow || biome === 1;
    ctx.fillStyle = gradient(ctx, 0, 0, size, size, frozen
      ? [[0, "#83808a"], [.36, "#696875"], [.72, "#525562"], [1, "#414652"]]
      : [[0, "#806c6b"], [.3, "#6b5a60"], [.68, "#574e58"], [1, "#42434e"]]);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 48; i++) {
      const x = hash(i, seed, 31) * size, y = 8 + hash(i, seed, 32) * (size - 8);
      const rx = .35 + hash(i, seed, 33) * 1.5, ry = .3 + hash(i, seed, 34) * .9;
      ellipse(ctx, x, y, rx, ry, i % 5 === 0 ? "rgba(229,203,190,.22)" : "rgba(30,27,36,.2)", hash(i, seed, 36) * TAU);
    }
    for (let i = 0; i < 6; i++) {
      const x = hash(i, seed, 131) * size, y = 13 + hash(i, seed, 132) * 32, r = 1.5 + hash(i, seed, 133) * 2;
      ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x - r * .2, y - r); ctx.lineTo(x + r, y - r * .3); ctx.lineTo(x + r * .5, y + r); ctx.lineTo(x - r * .6, y + r * .5); ctx.closePath();
      ctx.fillStyle = frozen ? "rgba(194,199,211,.17)" : "rgba(188,158,150,.17)"; ctx.fill();
      ctx.strokeStyle = "rgba(31,28,36,.2)"; ctx.lineWidth = .5; ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const y = 16 + i * 9 + hash(i, seed, 35) * 3;
      ctx.strokeStyle = frozen ? "rgba(199,205,219,.13)" : "rgba(215,179,165,.12)"; ctx.lineWidth = .65;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(10, y - 2, 18, y + 2, 29, y); ctx.bezierCurveTo(36, y - 2, 43, y + 1, size, y - 1); ctx.stroke();
    }
    if (tile !== Tile.Snow) for (let i = 0; i < 5; i++) {
      const x = 5 + hash(i, seed, 134) * 40, y = 9 + hash(i, seed, 135) * 14;
      ctx.strokeStyle = i % 2 ? "rgba(54,43,43,.36)" : "rgba(158,125,105,.22)"; ctx.lineWidth = .65;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 3, y + 7, x + 1, y + 14); ctx.lineTo(x - 2, y + 20); ctx.stroke();
    }
    if (tile === Tile.Grass) {
      ctx.fillStyle = gradient(ctx, 0, 0, 0, 18, biome === 2
        ? [[0, "#b0a77d"], [.35, "#89916d"], [1, "#5d715b"]]
        : [[0, "#a1b69a"], [.28, "#7f9c81"], [.62, "#5e8069"], [1, "#425f52"]]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size, 0); ctx.lineTo(size, 7);
      for (let x = size; x >= 0; x -= 3) ctx.lineTo(x, 6 + hash(x, seed, 37) * 7);
      ctx.closePath(); ctx.fill();
      for (let i = 0; i < 28; i++) {
        const x = hash(i, seed, 138) * size, y = 2 + hash(i, seed, 139) * 9;
        ellipse(ctx, x, y, 1.5 + hash(i, seed, 140) * 2.5, .8 + hash(i, seed, 141), i % 3 ? "rgba(194,208,164,.2)" : "rgba(42,79,57,.24)", hash(i, seed, 142) * TAU);
      }
      for (let x = 1; x < size; x += 2.5) {
        const height = 3 + hash(Math.floor(x * 2), seed, 38) * 8, lean = hash(Math.floor(x * 3), seed, 143) * 5 - 2.5;
        ctx.strokeStyle = x % 4 > 2 ? "rgba(192,208,165,.78)" : "rgba(66,105,74,.88)";
        ctx.lineWidth = .75 + hash(Math.floor(x), seed, 144) * .45;
        ctx.beginPath(); ctx.moveTo(x, 8); ctx.quadraticCurveTo(x + lean * .35, 3, x + lean, 8 - height); ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const x = 5 + i * 9 + hash(i, seed, 39) * 4;
        ctx.strokeStyle = "rgba(53,48,44,.45)"; ctx.lineWidth = .7;
        ctx.beginPath(); ctx.moveTo(x, 10); ctx.quadraticCurveTo(x - 2, 16, x + 2, 23); ctx.lineTo(x + (i % 2 ? 3 : -2), 27); ctx.stroke();
      }
      ctx.fillStyle = "rgba(225,234,202,.16)"; ctx.fillRect(0, 0, size, 1);
    } else if (tile === Tile.Snow) {
      ctx.fillStyle = gradient(ctx, 0, 0, 0, 17, [[0, "#f0f1f2"], [0.45, "#cbd5dc"], [1, "#94a7b5"]]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(size, 0); ctx.lineTo(size, 8);
      for (let x = size; x >= 0; x -= 6) ctx.lineTo(x, 8 + hash(x, seed, 40) * 5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.65)";
      for (let i = 0; i < 8; i++) ctx.fillRect(hash(i, seed, 41) * size, hash(i, seed, 42) * 9, 1, 1);
    }
  } else if (tile === Tile.Sand) {
    ctx.fillStyle = gradient(ctx, 0, 0, 0, size, [[0, "#b7a797"], [0.4, "#978a82"], [1, "#766f70"]]); ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(236,215,195,.24)"; ctx.lineWidth = 0.8;
    for (let i = 0; i < 6; i++) {
      const y = 5 + i * 8;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(12, y - 3, 33, y + 3, size, y); ctx.stroke();
    }
    for (let i = 0; i < 36; i++) ellipse(ctx, hash(i, seed, 50) * size, hash(i, seed, 51) * size, 0.55, 0.55, "rgba(60,53,58,.18)");
  } else if (tile === Tile.Moonstone) {
    stoneBase(ctx, size, seed, true);
    ctx.strokeStyle = "rgba(195,174,231,.58)"; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(8, 39); ctx.lineTo(17, 29); ctx.lineTo(15, 21); ctx.lineTo(29, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(17, 29); ctx.lineTo(28, 34); ctx.lineTo(39, 28); ctx.stroke();
    ctx.strokeStyle = "rgba(230,214,255,.28)"; ctx.beginPath(); ctx.arc(24, 24, 8, .2, 5.4); ctx.stroke();
  } else if (tile === Tile.Crystal) {
    stoneBase(ctx, size, seed, true);
    const shards = [[6, 42, 16, 12], [17, 44, 30, 3], [30, 43, 41, 16]];
    for (let i = 0; i < shards.length; i++) {
      const [x0, y0, x1, y1] = shards[i];
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 3, y1 + 8); ctx.lineTo(x1, y1); ctx.lineTo(x1 + 4, y1 + 10); ctx.lineTo(x1 + 2, y0); ctx.closePath();
      ctx.fillStyle = gradient(ctx, x0, y0, x1, y1, [[0, "#625d82"], [.42, "#c9bde5"], [.58, "#e2d9ef"], [1, "#81789f"]]); ctx.fill();
      ctx.strokeStyle = "rgba(239,231,255,.52)"; ctx.lineWidth = .8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x0 + 5, y0 - 2); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(x1 - 1, y1 + 4, 1, 5);
    }
  } else if (tile === Tile.Wood) {
    ctx.fillStyle = gradient(ctx, 0, 0, size, 0, [[0, "#806a6b"], [.5, "#62545a"], [1, "#473f49"]]); ctx.fillRect(0, 0, size, size);
    for (let x = 5; x < size; x += 8) {
      ctx.strokeStyle = x % 3 ? "rgba(221,187,174,.2)" : "rgba(40,32,40,.32)";
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x - 3, 13, x + 4, 29, x, size); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(37,30,38,.5)"; ctx.beginPath(); ctx.ellipse(25, 22, 5, 9, .15, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(25, 22, 2, 5, .15, 0, TAU); ctx.stroke();
  } else if (tile === Tile.Leaves) {
    for (let i = 0; i < 24; i++) {
      const x = hash(i, seed, 70) * size, y = hash(i, seed, 71) * size;
      const color = i % 3 === 0 ? "#94aa96" : i % 2 ? "#5d7b69" : "#76917c";
      ellipse(ctx, x, y, 4 + hash(i, seed, 72) * 5, 2.5 + hash(i, seed, 73) * 3, color, hash(i, seed, 74) * TAU);
    }
  }
  ctx.restore();
}

export interface CharacterTextures {
  hairBack: Texture; strand: Texture; ear: Texture; head: Texture; blink: Texture;
  torso: Texture; arm: Texture; thigh: Texture; boot: Texture; sword: Texture; shadow: Texture;
}

function makeHead(blink: boolean): Texture {
  return makeTexture(112, 108, 2, ctx => {
    const face = ctx.createRadialGradient(46, 37, 5, 55, 55, 50);
    face.addColorStop(0, "#fffaf7"); face.addColorStop(.72, "#e9e1e3"); face.addColorStop(1, "#c9c2ce");
    ctx.beginPath(); ctx.moveTo(23, 31); ctx.bezierCurveTo(16, 56, 24, 88, 49, 94); ctx.quadraticCurveTo(64, 99, 82, 86); ctx.bezierCurveTo(99, 70, 99, 38, 85, 23); ctx.quadraticCurveTo(48, 4, 23, 31); ctx.closePath();
    ctx.fillStyle = face; ctx.fill(); ctx.strokeStyle = "#3a3744"; ctx.lineWidth = 2; ctx.stroke();
    for (const [x, y] of [[43, 58], [72, 57]]) {
      ctx.save(); ctx.translate(x, y); if (blink) ctx.scale(1, .08);
      ctx.fillStyle = gradient(ctx, 0, -13, 0, 14, [[0, "#332f3d"], [.55, "#736b82"], [1, "#b7adc2"]]);
      ctx.beginPath(); ctx.ellipse(0, 0, 9, 13, 0, 0, TAU); ctx.fill();
      ellipse(ctx, 2, 3, 4, 7, "#302c39"); ellipse(ctx, -3, -5, 2.8, 3.4, "#fff"); ellipse(ctx, 4, 6, 1.4, 1.4, "#f4efff");
      ctx.restore();
      ctx.strokeStyle = "#3b3543"; ctx.lineWidth = 2.1; ctx.beginPath(); ctx.moveTo(x - 9, y - 12); ctx.quadraticCurveTo(x, y - 17, x + 9, y - 11); ctx.stroke();
    }
    ellipse(ctx, 32, 74, 7, 2.5, "rgba(181,120,145,.16)"); ellipse(ctx, 82, 73, 7, 2.5, "rgba(181,120,145,.16)");
    ctx.strokeStyle = "#796773"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(53, 80); ctx.quadraticCurveTo(57, 83, 61, 79); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18, 38); ctx.bezierCurveTo(14, 9, 44, -2, 68, 6); ctx.bezierCurveTo(96, 3, 108, 30, 94, 57); ctx.lineTo(85, 71); ctx.lineTo(82, 44); ctx.lineTo(72, 65); ctx.lineTo(66, 38); ctx.lineTo(54, 63); ctx.lineTo(47, 37); ctx.lineTo(34, 62); ctx.lineTo(30, 43); ctx.lineTo(20, 59); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 25, 5, 85, 68, [[0, "#ecebf0"], [.35, "#c6c5cf"], [.72, "#a3a3b1"], [1, "#7c7e8e"]]); ctx.fill(); ctx.strokeStyle = "#3a3845"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.52)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30, 20); ctx.quadraticCurveTo(44, 7, 59, 12); ctx.moveTo(72, 14); ctx.quadraticCurveTo(85, 18, 88, 31); ctx.stroke();
    ctx.strokeStyle = "rgba(65,60,77,.24)"; ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(27 + i * 11, 18 + i % 2 * 3); ctx.quadraticCurveTo(30 + i * 10, 34, 28 + i * 11, 48); ctx.stroke(); }
    ctx.save(); ctx.translate(19, 36); ctx.rotate(-.2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-17, -12, -20, 7, -3, 8); ctx.lineTo(1, 2); ctx.bezierCurveTo(14, 11, 19, -7, 3, -7); ctx.closePath();
    ctx.fillStyle = gradient(ctx, -15, -8, 12, 9, [[0, "#96909f"], [1, "#575361"]]); ctx.fill(); ctx.strokeStyle = "#3c3945"; ctx.lineWidth = 1.5; ctx.stroke();
    ellipse(ctx, 0, 0, 4, 4, "#4b4653"); ctx.restore();
  });
}

function createCharacterTextures(): CharacterTextures {
  const hairBack = makeTexture(132, 164, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(27, 17); ctx.bezierCurveTo(3, 46, 17, 80, 10, 118); ctx.bezierCurveTo(7, 141, 24, 151, 15, 162); ctx.bezierCurveTo(36, 156, 32, 130, 41, 115); ctx.bezierCurveTo(39, 143, 57, 153, 51, 163); ctx.bezierCurveTo(71, 151, 64, 126, 74, 112); ctx.bezierCurveTo(82, 139, 98, 150, 111, 145); ctx.bezierCurveTo(96, 121, 122, 92, 108, 63); ctx.bezierCurveTo(122, 31, 93, 3, 65, 6); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 22, 10, 108, 150, [[0, "#dedde5"], [.28, "#bdbcc8"], [.65, "#9596a6"], [1, "#696d80"]]); ctx.fill(); ctx.strokeStyle = "#3b3a48"; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const x = 22 + i * 10;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(246,244,251,.33)" : "rgba(52,52,67,.24)"; ctx.lineWidth = i % 3 === 0 ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(x, 35 + i % 2 * 6); ctx.bezierCurveTo(x - 8, 71, x + 7, 110, x - 2, 143 - i % 3 * 8); ctx.stroke();
    }
  });
  const strand = makeTexture(30, 118, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.bezierCurveTo(28, 30, 1, 72, 23, 114); ctx.bezierCurveTo(5, 108, 8, 79, 4, 59); ctx.bezierCurveTo(-2, 34, 1, 12, 8, 0); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 2, 0, 25, 110, [[0, "#d7d5df"], [.55, "#a5a5b4"], [1, "#777b8d"]]); ctx.fill(); ctx.strokeStyle = "rgba(55,54,68,.8)"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.32)"; ctx.beginPath(); ctx.moveTo(9, 10); ctx.bezierCurveTo(16, 39, 6, 66, 16, 94); ctx.stroke();
  });
  const ear = makeTexture(48, 116, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(16, 110); ctx.bezierCurveTo(1, 79, 3, 26, 17, 7); ctx.bezierCurveTo(26, -5, 42, 12, 43, 36); ctx.bezierCurveTo(46, 70, 33, 98, 29, 112); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 5, 5, 42, 110, [[0, "#eeedf1"], [.45, "#c5c4cf"], [1, "#898c9c"]]); ctx.fill(); ctx.strokeStyle = "#3c3b47"; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(21, 96); ctx.bezierCurveTo(12, 65, 14, 30, 23, 17); ctx.bezierCurveTo(32, 20, 34, 41, 31, 62); ctx.bezierCurveTo(30, 78, 26, 89, 21, 96); ctx.closePath(); ctx.fillStyle = "rgba(133,111,139,.27)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.52)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(17, 20); ctx.quadraticCurveTo(22, 6, 29, 15); ctx.stroke();
  });
  const torso = makeTexture(76, 82, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(15, 17); ctx.quadraticCurveTo(38, 4, 61, 17); ctx.lineTo(65, 65); ctx.quadraticCurveTo(38, 77, 11, 65); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 12, 10, 65, 70, [[0, "#65606d"], [.45, "#3d3a46"], [1, "#252630"]]); ctx.fill(); ctx.strokeStyle = "#2c2c36"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#26252e"; ctx.fillRect(11, 53, 54, 10); ctx.strokeStyle = "#89808f"; ctx.lineWidth = 1; ctx.strokeRect(11, 53, 54, 10);
    ctx.fillStyle = "#c6bdcc"; ctx.fillRect(34, 53, 12, 10); ctx.fillStyle = "#514a58"; ctx.fillRect(37, 56, 6, 4);
    for (let i = 0; i < 4; i++) { ellipse(ctx, 33, 24 + i * 6, 1.4, 1.4, "#ded5e2"); ellipse(ctx, 42, 24 + i * 6, 1.4, 1.4, "#ded5e2"); }
    ctx.strokeStyle = "rgba(235,225,240,.24)"; ctx.beginPath(); ctx.moveTo(20, 22); ctx.lineTo(18, 49); ctx.moveTo(56, 22); ctx.lineTo(58, 49); ctx.stroke();
    for (let i = 0; i < 10; i++) { const a = i / 9 * Math.PI; ellipse(ctx, 12 + i * 5.7, 16 + Math.sin(a) * 5, 5, 4.5, i % 2 ? "#d8d3dc" : "#eee8eb"); }
  });
  const arm = makeTexture(34, 70, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(9, 3); ctx.quadraticCurveTo(18, -1, 25, 5); ctx.lineTo(24, 44); ctx.quadraticCurveTo(16, 49, 8, 43); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 8, 0, 27, 45, [[0, "#5d5865"], [1, "#32323d"]]); ctx.fill(); ctx.strokeStyle = "#30303a"; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < 7; i++) ellipse(ctx, 8 + i * 3, 44 + Math.sin(i) * 2, 4, 4, i % 2 ? "#d6d1da" : "#eee8eb");
    ctx.beginPath(); ctx.ellipse(17, 57, 7, 10, -.15, 0, TAU); ctx.fillStyle = "#eee7e8"; ctx.fill(); ctx.strokeStyle = "#4b4651"; ctx.lineWidth = 1.4; ctx.stroke();
  });
  const thigh = makeTexture(30, 43, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(25, 0); ctx.lineTo(23, 39); ctx.quadraticCurveTo(14, 44, 6, 38); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 5, 0, 26, 40, [[0, "#625d6b"], [1, "#34343f"]]); ctx.fill(); ctx.strokeStyle = "#30303a"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(230,222,237,.2)"; ctx.beginPath(); ctx.moveTo(10, 5); ctx.lineTo(10, 34); ctx.stroke();
  });
  const boot = makeTexture(42, 66, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(30, 0); ctx.lineTo(29, 42); ctx.quadraticCurveTo(41, 45, 39, 56); ctx.quadraticCurveTo(21, 65, 5, 55); ctx.lineTo(8, 38); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 6, 0, 36, 60, [[0, "#66616f"], [.4, "#45434f"], [1, "#242630"]]); ctx.fill(); ctx.strokeStyle = "#292a34"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "#b9afc2"; ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(12, 8 + i * 6); ctx.lineTo(27, 12 + i * 6); ctx.moveTo(27, 8 + i * 6); ctx.lineTo(12, 12 + i * 6); ctx.stroke(); }
    ctx.strokeStyle = "#aaa0b2"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(6, 54); ctx.quadraticCurveTo(22, 61, 38, 54); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(11, 2, 3, 34);
  });
  const sword = makeTexture(112, 28, 2, ctx => {
    ctx.beginPath(); ctx.moveTo(4, 11); ctx.lineTo(87, 6); ctx.lineTo(108, 13); ctx.lineTo(86, 18); ctx.lineTo(4, 17); ctx.closePath();
    ctx.fillStyle = gradient(ctx, 0, 5, 0, 20, [[0, "#817a96"], [.42, "#f4efff"], [.58, "#c8bedb"], [1, "#6c6681"]]); ctx.fill(); ctx.strokeStyle = "#494258"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = "#b8aaca"; ctx.fillRect(3, 3, 6, 24); ctx.fillStyle = "#5c5268"; ctx.fillRect(0, 10, 7, 7);
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(88, 8); ctx.stroke();
  });
  const shadow = makeTexture(96, 24, 1, ctx => {
    const g = ctx.createRadialGradient(48, 12, 1, 48, 12, 45); g.addColorStop(0, "rgba(8,9,15,.35)"); g.addColorStop(1, "rgba(8,9,15,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 96, 24);
  });
  return { hairBack, strand, ear, head: makeHead(false), blink: makeHead(true), torso, arm, thigh, boot, sword, shadow };
}

function createTrunk(biome: number, variant: number): Texture {
  return makeTexture(150, 270, 1.5, (ctx, w, h) => {
    const lean = (hash(variant, biome, 200) - .5) * 28;
    ctx.beginPath(); ctx.moveTo(55, h); ctx.quadraticCurveTo(68, 188, 63 + lean, 80); ctx.lineTo(75 + lean, 9); ctx.lineTo(91 + lean, 12); ctx.quadraticCurveTo(88, 95, 92, 167); ctx.quadraticCurveTo(94, 224, 111, h); ctx.lineTo(88, h - 4); ctx.lineTo(78, h - 20); ctx.lineTo(70, h - 3); ctx.closePath();
    const colors = biome === 1 ? ["#817983", "#514e5b", "#353944"] : ["#806c6c", "#584c53", "#393640"];
    ctx.fillStyle = gradient(ctx, 45, 0, 112, 0, [[0, colors[0]], [.42, colors[1]], [1, colors[2]]]); ctx.fill(); ctx.strokeStyle = "#34323c"; ctx.lineWidth = 2; ctx.stroke();
    for (let branch = 0; branch < 6; branch++) {
      const side = branch % 2 ? 1 : -1, y = 45 + branch * 26, startX = 77 + lean * (1 - y / h);
      ctx.beginPath(); ctx.moveTo(startX, y + 35); ctx.quadraticCurveTo(startX + side * 24, y + 16, startX + side * (43 + branch * 2), y); ctx.quadraticCurveTo(startX + side * 34, y + 24, startX + 5, y + 43); ctx.closePath();
      ctx.fillStyle = colors[branch % 3]; ctx.fill(); ctx.strokeStyle = "rgba(46,40,48,.75)"; ctx.lineWidth = 1.3; ctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      const x = 64 + hash(i, variant, 211) * 30, y = 35 + hash(i, variant, 212) * 215;
      ctx.strokeStyle = i % 3 ? "rgba(31,29,38,.28)" : "rgba(225,199,190,.17)"; ctx.lineWidth = .8 + i % 2 * .5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - 4, y + 12, x + 4, y + 26, x - 1, y + 39); ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = 72 + hash(i, variant, 213) * 18, y = 80 + hash(i, variant, 214) * 120;
      ctx.strokeStyle = "rgba(35,31,39,.55)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(x, y, 5, 10, .1, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, 2, 5, .1, 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(236,215,207,.2)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(66, 245); ctx.quadraticCurveTo(75, 130, 71 + lean, 42); ctx.stroke();
    if (biome === 1) {
      ctx.strokeStyle = "rgba(224,231,238,.65)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(60, 250); ctx.quadraticCurveTo(66, 130, 65 + lean, 54); ctx.stroke();
    }
    void w;
  });
}

function createCrown(biome: number, variant: number, cluster: number): Texture {
  return makeTexture(160, 125, 1.5, (ctx, w, h) => {
    const palettes = biome === 1 ? ["#c4d0d0", "#91a7a5", "#6f8986", "#506d6c"] : ["#a6b89e", "#7f9b82", "#5e806d", "#456659"];
    const seed = variant * 13 + cluster * 47 + biome * 101;
    for (let i = 0; i < 86; i++) {
      const angle = hash(i, seed, 301) * TAU, radius = Math.sqrt(hash(i, seed, 302));
      const x = w / 2 + Math.cos(angle) * radius * 70, y = h / 2 + Math.sin(angle) * radius * 48;
      const light = Math.max(0, Math.min(3, Math.floor((1 - y / h) * 2 + hash(i, seed, 303) * 2)));
      const rx = 5 + hash(i, seed, 304) * 8, ry = 3 + hash(i, seed, 305) * 5, rotation = hash(i, seed, 306) * TAU;
      ellipse(ctx, x + 2, y + 3, rx, ry, "rgba(28,42,38,.18)", rotation);
      ellipse(ctx, x, y, rx, ry, palettes[light], rotation);
      if (i % 4 === 0) {
        ctx.strokeStyle = "rgba(231,240,219,.26)"; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(x - Math.cos(rotation) * rx * .6, y - Math.sin(rotation) * rx * .6); ctx.lineTo(x + Math.cos(rotation) * rx * .6, y + Math.sin(rotation) * rx * .6); ctx.stroke();
      }
    }
    if (biome === 1) for (let i = 0; i < 18; i++) ellipse(ctx, 15 + hash(i, seed, 307) * 130, 12 + hash(i, seed, 308) * 55, 3, 1.5, "rgba(239,244,244,.65)");
  });
}

function createEnemy(kind: EnemyKind): Texture {
  const boss = kind === "warden" || kind === "oracle";
  return makeTexture(boss ? 230 : 120, boss ? 250 : 120, 1.5, (ctx, w, h) => {
    ctx.translate(w / 2, h - 8);
    if (kind === "slime") {
      ctx.beginPath(); ctx.moveTo(-42, 0); ctx.bezierCurveTo(-48, -47, -26, -70, 0, -72); ctx.bezierCurveTo(34, -72, 50, -38, 43, 0); ctx.quadraticCurveTo(20, 9, 0, 2); ctx.quadraticCurveTo(-22, 9, -42, 0);
      ctx.fillStyle = gradient(ctx, 0, -72, 0, 0, [[0, "#b5c9bc"], [.5, "#7fa494"], [1, "#486e64"]]); ctx.fill(); ctx.strokeStyle = "#344d47"; ctx.lineWidth = 2; ctx.stroke();
      ellipse(ctx, -14, -34, 4, 7, "#263d38"); ellipse(ctx, 15, -34, 4, 7, "#263d38"); ellipse(ctx, -17, -54, 13, 5, "rgba(255,255,255,.35)", -.35);
      for (let i = 0; i < 8; i++) ellipse(ctx, -28 + i * 8, -10 - i % 2 * 6, 2, 2, "rgba(222,239,224,.22)");
    } else if (kind === "beetle") {
      for (const side of [-1, 1]) for (let leg = 0; leg < 3; leg++) { ctx.strokeStyle = "#2b2d36"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(side * (15 + leg * 9), -17); ctx.lineTo(side * (27 + leg * 9), -1); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(0, -31, 48, 33, 0, Math.PI, TAU); ctx.lineTo(48, -12); ctx.quadraticCurveTo(0, 7, -48, -12); ctx.closePath();
      ctx.fillStyle = gradient(ctx, -40, -60, 40, 0, [[0, "#8b8797"], [.42, "#51515f"], [1, "#292c37"]]); ctx.fill(); ctx.strokeStyle = "#292b35"; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = "rgba(221,210,232,.25)"; ctx.beginPath(); ctx.moveTo(0, -63); ctx.lineTo(0, -7); ctx.stroke();
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-30 + i * 12, -34 - Math.abs(2.5 - i) * 3, 4, 0, TAU); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(34, -43); ctx.lineTo(58, -57); ctx.lineTo(45, -32); ctx.fillStyle = "#b2aaba"; ctx.fill(); ellipse(ctx, 30, -35, 5, 3, "#d2b5d4");
    } else if (kind === "moth") {
      for (const side of [-1, 1]) {
        ctx.save(); ctx.scale(side, 1); ctx.beginPath(); ctx.moveTo(7, -45); ctx.bezierCurveTo(36, -89, 73, -65, 48, -30); ctx.bezierCurveTo(69, -4, 26, 9, 6, -20); ctx.closePath();
        ctx.fillStyle = gradient(ctx, 0, -60, 60, -10, [[0, "rgba(220,214,231,.92)"], [1, "rgba(112,104,139,.55)"]]); ctx.fill(); ctx.strokeStyle = "#554d65"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.strokeStyle = "rgba(76,66,94,.4)"; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(9, -40); ctx.lineTo(42 + i * 3, -65 + i * 15); ctx.stroke(); } ctx.restore();
      }
      ellipse(ctx, 0, -35, 14, 34, "#55505f"); ellipse(ctx, -5, -50, 2.5, 3, "#e0ccea"); ellipse(ctx, 5, -50, 2.5, 3, "#e0ccea");
      ctx.strokeStyle = "#a79bae"; ctx.beginPath(); ctx.moveTo(-5, -65); ctx.quadraticCurveTo(-20, -87, -25, -72); ctx.moveTo(5, -65); ctx.quadraticCurveTo(20, -87, 25, -72); ctx.stroke();
    } else if (kind === "spitter") {
      ctx.strokeStyle = "#42564a"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-8, -40, 3, -72); ctx.stroke();
      for (const side of [-1, 1]) ellipse(ctx, side * 22, -25, 23, 9, "#6f8d73", side * .4);
      ctx.beginPath(); ctx.moveTo(-48, -67); ctx.quadraticCurveTo(-30, -117, 0, -110); ctx.quadraticCurveTo(36, -117, 50, -67); ctx.quadraticCurveTo(0, -48, -48, -67);
      ctx.fillStyle = gradient(ctx, 0, -110, 0, -55, [[0, "#b39bb6"], [.55, "#806d8b"], [1, "#50475f"]]); ctx.fill(); ctx.strokeStyle = "#453d51"; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 9; i++) ellipse(ctx, -32 + i * 8, -82 - i % 3 * 8, 3, 2, "rgba(234,216,235,.25)"); ellipse(ctx, 13, -66, 7, 5, "#28232e");
    } else if (kind === "warden") {
      for (const side of [-1, 1]) { ctx.strokeStyle = "#353743"; ctx.lineWidth = 29; ctx.beginPath(); ctx.moveTo(side * 30, -72); ctx.lineTo(side * 37, -6); ctx.stroke(); ctx.strokeStyle = "#797b89"; ctx.lineWidth = 17; ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-58, -157); ctx.lineTo(-39, -50); ctx.quadraticCurveTo(0, -25, 42, -52); ctx.lineTo(58, -157); ctx.lineTo(28, -188); ctx.lineTo(-30, -188); ctx.closePath();
      ctx.fillStyle = gradient(ctx, -55, -180, 55, -35, [[0, "#a4a6b3"], [.4, "#5b5e6d"], [1, "#2d303d"]]); ctx.fill(); ctx.strokeStyle = "#292c37"; ctx.lineWidth = 3; ctx.stroke();
      for (const side of [-1, 1]) { ctx.save(); ctx.translate(side * 31, -190); ctx.rotate(side * .16); ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(side * 15, -70, side * 2, -100); ctx.quadraticCurveTo(side * 40, -58, 14, 5); ctx.closePath(); ctx.fillStyle = "#9294a2"; ctx.fill(); ctx.strokeStyle = "#30323e"; ctx.stroke(); ctx.restore(); }
      ellipse(ctx, 0, -184, 48, 46, "#686b79"); ctx.fillStyle = "#292c37"; ctx.fillRect(-41, -198, 82, 20); ctx.fillStyle = "#c4d5e7"; ctx.fillRect(-10, -190, 24, 4);
      for (const side of [-1, 1]) { ctx.strokeStyle = "#3a3d49"; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(side * 50, -145); ctx.lineTo(side * 75, -88); ctx.stroke(); ctx.strokeStyle = "#777a88"; ctx.lineWidth = 17; ctx.stroke(); }
      ctx.save(); ctx.translate(0, -117); ctx.rotate(Math.PI / 4); ctx.fillStyle = "#b7a4ce"; ctx.fillRect(-15, -15, 30, 30); ctx.strokeStyle = "#e0d3ef"; ctx.strokeRect(-10, -10, 20, 20); ctx.restore();
      for (let i = 0; i < 5; i++) { ctx.strokeStyle = "rgba(225,218,236,.2)"; ctx.beginPath(); ctx.moveTo(-40 + i * 20, -155); ctx.lineTo(-34 + i * 17, -68); ctx.stroke(); }
    } else {
      for (const side of [-1, 1]) for (let wing = 0; wing < 3; wing++) {
        ctx.save(); ctx.scale(side, 1); ctx.rotate((wing - 1) * .25); ctx.beginPath(); ctx.moveTo(12, -130); ctx.bezierCurveTo(65, -200 + wing * 15, 115, -140, 54, -80 + wing * 7); ctx.quadraticCurveTo(22, -60, 12, -105); ctx.closePath();
        ctx.fillStyle = wing % 2 ? "rgba(157,145,187,.65)" : "rgba(218,208,230,.75)"; ctx.fill(); ctx.strokeStyle = "#50465f"; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      }
      const body = ctx.createRadialGradient(-12, -160, 4, 0, -120, 70); body.addColorStop(0, "#e5dfe8"); body.addColorStop(1, "#5c5469");
      ctx.beginPath(); ctx.ellipse(0, -120, 50, 70, 0, 0, TAU); ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = "#3b3446"; ctx.lineWidth = 3; ctx.stroke();
      ellipse(ctx, 0, -130, 34, 19, "#292531"); ellipse(ctx, 7, -130, 12, 16, "#c3add8"); ellipse(ctx, 10, -136, 4, 5, "#fff5ff");
      for (let ring = 0; ring < 3; ring++) { ctx.strokeStyle = `rgba(203,185,227,${.55 - ring * .12})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -120, 75 + ring * 18, 38 + ring * 8, ring * .4, 0, TAU); ctx.stroke(); }
    }
    void h;
  });
}

function createStructure(kind: string): Texture {
  const gate = kind === "warden" || kind === "oracle";
  return makeTexture(gate ? 180 : 110, gate ? 220 : 150, 1.5, (ctx, w, h) => {
    ctx.translate(w / 2, h);
    if (gate) {
      ctx.strokeStyle = gradient(ctx, -60, -180, 60, 0, [[0, "#8c899c"], [1, "#414350"]]); ctx.lineWidth = 15;
      ctx.beginPath(); ctx.moveTo(-57, 0); ctx.lineTo(-54, -125); ctx.quadraticCurveTo(0, -205, 54, -125); ctx.lineTo(57, 0); ctx.stroke();
      ctx.strokeStyle = "rgba(213,199,235,.55)"; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, -96, 26 + i * 12, i * .4, Math.PI * 1.35 + i * .4); ctx.stroke(); }
      for (let i = 0; i < 7; i++) { const a = -2.8 + i * .46; ctx.save(); ctx.translate(Math.cos(a) * 69, -99 + Math.sin(a) * 82); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = "#b4a9c5"; ctx.fillRect(-2, -8, 4, 16); ctx.restore(); }
      const portal = ctx.createRadialGradient(0, -95, 4, 0, -95, 65); portal.addColorStop(0, "rgba(190,169,222,.18)"); portal.addColorStop(1, "rgba(90,76,119,0)"); ctx.fillStyle = portal; ctx.beginPath(); ctx.ellipse(0, -90, 44, 75, 0, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(-29, 0); ctx.lineTo(-18, -88); ctx.lineTo(0, -132); ctx.lineTo(20, -86); ctx.lineTo(29, 0); ctx.closePath();
      ctx.fillStyle = gradient(ctx, -25, -120, 25, 0, [[0, "#a09cac"], [.45, "#696a7b"], [1, "#383b49"]]); ctx.fill(); ctx.strokeStyle = "#30323e"; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = "#c6b6df"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -70, 17, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-21, -70); ctx.lineTo(21, -70); ctx.moveTo(0, -93); ctx.lineTo(0, -45); ctx.stroke();
      ctx.strokeStyle = "rgba(236,227,249,.18)"; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 6, -45); ctx.lineTo(-18 + i * 8, -10); ctx.stroke(); }
    }
    void w;
  });
}

function createSky(top: string, middle: string, bottom: string): Texture {
  return makeTexture(16, 512, 1, (ctx, w, h) => {
    ctx.fillStyle = gradient(ctx, 0, 0, 0, h, [[0, top], [.58, middle], [1, bottom]]); ctx.fillRect(0, 0, w, h);
  });
}

function createMountain(layer: number): Texture {
  return makeTexture(1024, 300, 1, (ctx, w, h) => {
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      const y = h * .63 - Math.abs(Math.sin(x * .008 + layer * 2)) * (90 - layer * 15) - Math.sin(x * .021 + layer) * 25;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h); ctx.closePath();
    ctx.fillStyle = layer === 0 ? "rgba(37,42,58,.38)" : layer === 1 ? "rgba(34,43,51,.52)" : "rgba(34,46,47,.68)"; ctx.fill();
    ctx.strokeStyle = "rgba(210,215,225,.07)"; ctx.lineWidth = 2; ctx.stroke();
  });
}

function createCloud(seed: number): Texture {
  return makeTexture(300, 130, 1, (ctx) => {
    for (let i = 0; i < 14; i++) {
      const x = 30 + hash(i, seed, 500) * 240, y = 35 + hash(i, seed, 501) * 55;
      const g = ctx.createRadialGradient(x, y, 2, x, y, 35 + hash(i, seed, 502) * 25);
      g.addColorStop(0, "rgba(226,226,235,.18)"); g.addColorStop(1, "rgba(210,215,229,0)"); ctx.fillStyle = g; ctx.fillRect(x - 65, y - 65, 130, 130);
    }
  });
}

function createOrb(): Texture {
  return makeTexture(32, 32, 1, ctx => {
    const g = ctx.createRadialGradient(13, 12, 1, 16, 16, 15); g.addColorStop(0, "rgba(255,250,255,.95)"); g.addColorStop(.28, "rgba(213,183,229,.85)"); g.addColorStop(1, "rgba(138,102,163,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
  });
}

export class TextureLibrary {
  readonly character = createCharacterTextures();
  readonly trunks: Texture[] = [];
  readonly crowns: Texture[] = [];
  readonly enemies = {} as Record<EnemyKind, Texture>;
  readonly structures = {} as Record<string, Texture>;
  readonly skies = [
    createSky("#080e22", "#202945", "#5d6076"), createSky("#10162d", "#38425e", "#8a7686"),
    createSky("#35415d", "#ba8890", "#e0af99"), createSky("#6f94b3", "#b6c6ce", "#ded7c5"),
    createSky("#72a2c4", "#b6d1db", "#e8dfc9"), createSky("#6e83a5", "#d3a28e", "#e6b891"),
    createSky("#34334f", "#a06878", "#d18c7d"), createSky("#11182e", "#343a58", "#716276"),
    createSky("#080e22", "#202945", "#5d6076"),
  ];
  readonly skyHours = [0, 4, 6, 8, 12, 16, 18, 20, 24];
  readonly mountains = [createMountain(0), createMountain(1), createMountain(2)];
  readonly clouds = [createCloud(1), createCloud(2), createCloud(3)];
  readonly orb = createOrb();
  readonly mote = makeTexture(16, 16, 1, ctx => {
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16);
  });
  readonly shard = makeTexture(24, 48, 1.5, ctx => {
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(21, 20); ctx.lineTo(12, 48); ctx.lineTo(3, 20); ctx.closePath(); ctx.fillStyle = gradient(ctx, 0, 0, 24, 48, [[0, "#eee5fa"], [.45, "#b7a4d0"], [1, "#675979"]]); ctx.fill(); ctx.strokeStyle = "rgba(245,236,255,.6)"; ctx.stroke(); ctx.beginPath(); ctx.moveTo(12, 3); ctx.lineTo(9, 37); ctx.stroke();
  });
  readonly sun = makeTexture(128, 128, 1, ctx => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, "rgba(255,244,211,1)"); g.addColorStop(.36, "rgba(255,224,178,.85)"); g.addColorStop(1, "rgba(255,199,149,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  readonly moon = makeTexture(128, 128, 1, ctx => {
    const g = ctx.createRadialGradient(60, 55, 5, 64, 64, 45); g.addColorStop(0, "#f0edf2"); g.addColorStop(.8, "#c5c5d4"); g.addColorStop(1, "rgba(170,172,196,0)"); ctx.fillStyle = g; ctx.fillRect(8, 8, 112, 112);
    ellipse(ctx, 48, 48, 9, 7, "rgba(104,105,130,.12)"); ellipse(ctx, 78, 72, 7, 9, "rgba(104,105,130,.1)");
  });

  constructor() {
    for (let biome = 0; biome < 3; biome++) for (let variant = 0; variant < 4; variant++) {
      this.trunks.push(createTrunk(biome, variant));
      for (let cluster = 0; cluster < 3; cluster++) this.crowns.push(createCrown(biome, variant, cluster));
    }
    const kinds: EnemyKind[] = ["slime", "beetle", "moth", "spitter", "warden", "oracle"];
    for (const kind of kinds) this.enemies[kind] = createEnemy(kind);
    for (const kind of ["wind", "step", "warden", "oracle"]) this.structures[kind] = createStructure(kind);
  }
}
