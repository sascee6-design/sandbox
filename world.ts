import { CHUNK, Tile, WORLD_BOTTOM } from "./types";
import type { TreeData } from "./types";

export const TILE_INFO = [
  { name: "air", solid: false, hardness: 0, drop: "" },
  { name: "grass", solid: true, hardness: 0.38, drop: "grass" },
  { name: "dirt", solid: true, hardness: 0.44, drop: "dirt" },
  { name: "stone", solid: true, hardness: 1.05, drop: "stone" },
  { name: "crystal", solid: true, hardness: 1.25, drop: "crystal" },
  { name: "snow", solid: true, hardness: 0.36, drop: "snow" },
  { name: "sand", solid: true, hardness: 0.32, drop: "sand" },
  { name: "moonstone", solid: true, hardness: 1.45, drop: "moonstone" },
  { name: "wood", solid: true, hardness: 0.62, drop: "wood" },
  { name: "leaves", solid: false, hardness: 0.18, drop: "leaves" },
  { name: "bedrock", solid: true, hardness: Infinity, drop: "" },
  { name: "copper", solid: true, hardness: 1.05, drop: "copper" },
  { name: "bronze", solid: true, hardness: 1.2, drop: "bronze" },
  { name: "iron", solid: true, hardness: 1.45, drop: "iron" },
  { name: "gold", solid: true, hardness: 1.3, drop: "gold" },
  { name: "diamond", solid: true, hardness: 1.9, drop: "diamond" },
] as const;

export const STRUCTURES = [
  { kind: "wind", x: 12 },
  { kind: "step", x: -16 },
  { kind: "warden", x: 64 },
  { kind: "oracle", x: -64 },
] as const;

export interface Chunk { cx: number; cy: number; tiles: Uint8Array; revision: number; seen: number }

export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const chunkKey = (cx: number, cy: number) => ((cx & 0xffff) << 16) | (cy & 0xffff);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);

export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495) ^ Math.imul(seed | 0, 0x6c8e9cf5);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise1(x: number, seed: number): number {
  const i = Math.floor(x);
  return lerp(hash(i, 0, seed), hash(i + 1, 0, seed), smooth(x - i));
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), tx = smooth(x - ix), ty = smooth(y - iy);
  return lerp(
    lerp(hash(ix, iy, seed), hash(ix + 1, iy, seed), tx),
    lerp(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), tx), ty,
  );
}

export function biomeAt(x: number): number { return mod(Math.floor((x + 56) / 176), 3); }

export class World {
  generation = 0;
  readonly chunks = new Map<number, Chunk>();
  readonly removedTrees = new Set<number>();
  private readonly edits = new Map<number, Map<number, Tile>>();
  private readonly heights = new Map<number, number>();
  private clock = 0;

  constructor(public seed: number) {}

  reset(seed: number): void {
    this.generation++;
    this.seed = seed | 0;
    this.chunks.clear();
    this.edits.clear();
    this.heights.clear();
    this.removedTrees.clear();
  }

  private rawHeight(x: number): number {
    return 2 + noise1(x * 0.017, this.seed) * 7.5
      + noise1(x * 0.068, this.seed + 91) * 2.8
      + Math.abs(noise1(x * 0.008, this.seed + 701) - 0.5) * 4;
  }

  surface(x: number): number {
    x = Math.floor(x);
    const cached = this.heights.get(x);
    if (cached !== undefined) return cached;
    let height = this.rawHeight(x);
    for (const structure of STRUCTURES) {
      const distance = Math.abs(x - structure.x);
      if (distance < 8) height = lerp(this.rawHeight(structure.x), height, smooth(distance / 8));
    }
    const result = Math.floor(height);
    if (this.heights.size > 8192) this.heights.clear();
    this.heights.set(x, result);
    return result;
  }

  private nearStructure(x: number, radius: number): boolean {
    return STRUCTURES.some(structure => Math.abs(structure.x - x) < radius);
  }

  private generate(x: number, y: number): Tile {
    if (y >= WORLD_BOTTOM) return Tile.Bedrock;
    const surface = this.surface(x), depth = y - surface, biome = biomeAt(x);
    if (y < surface) {
      if (y === surface - 1 && hash(x, 812, this.seed) > 0.952 && !this.nearStructure(x, 4)) return Tile.Crystal;
      return Tile.Air;
    }
    if (depth === 0) return biome === 1 ? Tile.Snow : biome === 2 ? Tile.Sand : Tile.Grass;
    if (depth < 4) return biome === 2 ? Tile.Sand : Tile.Dirt;
    if (depth > 6 && y < WORLD_BOTTOM - 2) {
      const cave = noise2(x * 0.1, y * 0.125, this.seed + 170) * 0.7 + noise2(x * 0.23, y * 0.2, this.seed + 991) * 0.3;
      const tunnel = Math.abs(noise2(x * 0.043, y * 0.07, this.seed + 81) - 0.5);
      if (cave > 0.69 || (tunnel < 0.034 && depth > 10)) return Tile.Air;
    }
    const ore = hash(x, y, this.seed + 404), metal = hash(x, y, this.seed + 1404);
    if (depth > 4 && ore > 0.979) return Tile.Crystal;
    if (depth > 30 && ore < 0.007) return Tile.Diamond;
    if (depth > 20 && ore < 0.019) return Tile.Gold;
    if (depth > 12 && ore < 0.039) return Tile.Bronze;
    if (depth > 7 && ore < 0.086) return Tile.Iron;
    if (depth > 3 && ore < 0.15) return Tile.Copper;
    if (depth > 22 && metal > 0.975) return Tile.Moonstone;
    return Tile.Stone;
  }

  getChunk(cx: number, cy: number): Chunk {
    const key = chunkKey(cx, cy);
    const cached = this.chunks.get(key);
    if (cached) { cached.seen = this.clock; return cached; }
    const tiles = new Uint8Array(CHUNK * CHUNK);
    for (let y = 0; y < CHUNK; y++) for (let x = 0; x < CHUNK; x++) tiles[y * CHUNK + x] = this.generate(cx * CHUNK + x, cy * CHUNK + y);
    const chunk: Chunk = { cx, cy, tiles, revision: 1, seen: this.clock };
    const changes = this.edits.get(key);
    changes?.forEach((tile, index) => { tiles[index] = tile; });
    this.chunks.set(key, chunk);
    return chunk;
  }

  get(x: number, y: number): Tile {
    x = Math.floor(x); y = Math.floor(y);
    if (y >= WORLD_BOTTOM + 4) return Tile.Bedrock;
    const chunk = this.getChunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    return chunk.tiles[mod(y, CHUNK) * CHUNK + mod(x, CHUNK)] as Tile;
  }

  set(x: number, y: number, tile: Tile, record = true): void {
    x = Math.floor(x); y = Math.floor(y);
    if (y >= WORLD_BOTTOM) return;
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), key = chunkKey(cx, cy);
    const index = mod(y, CHUNK) * CHUNK + mod(x, CHUNK);
    const chunk = this.getChunk(cx, cy);
    chunk.tiles[index] = tile;
    chunk.revision++;
    if (record) {
      let changes = this.edits.get(key);
      if (!changes) { changes = new Map(); this.edits.set(key, changes); }
      changes.set(index, tile);
    }
  }

  solid(x: number, y: number): boolean { return TILE_INFO[this.get(x, y)].solid; }

  ensure(x: number, y: number, rx: number, ry: number): void {
    this.clock++;
    for (let cy = Math.floor((y - ry) / CHUNK); cy <= Math.floor((y + ry) / CHUNK); cy++) {
      for (let cx = Math.floor((x - rx) / CHUNK); cx <= Math.floor((x + rx) / CHUNK); cx++) this.getChunk(cx, cy);
    }
    if (this.chunks.size > 90) this.chunks.forEach((chunk, key) => {
      if (this.chunks.size > 68 && (Math.abs(chunk.cx * CHUNK - x) > 68 || Math.abs(chunk.cy * CHUNK - y) > 68)) this.chunks.delete(key);
    });
  }

  treeAt(x: number): TreeData | null {
    if (this.removedTrees.has(x) || this.nearStructure(x, 6) || biomeAt(x) === 2) return null;
    if (hash(x, 44, this.seed) < 0.855 || hash(x - 1, 44, this.seed) > 0.855) return null;
    const biome = biomeAt(x);
    return {
      id: x, x, y: this.surface(x), height: 4.2 + hash(x, 45, this.seed) * 2.8,
      variant: Math.floor(hash(x, 46, this.seed) * 4), biome,
    };
  }

  trees(minX: number, maxX: number): TreeData[] {
    const result: TreeData[] = [];
    for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
      const tree = this.treeAt(x);
      if (tree) result.push(tree);
    }
    return result;
  }

  serializeEdits(limit = 5000): [number, number, number][] {
    const result: [number, number, number][] = [];
    this.edits.forEach((changes, key) => {
      const ux = (key >> 16) & 0xffff, uy = key & 0xffff;
      const cx = ux > 32767 ? ux - 65536 : ux, cy = uy > 32767 ? uy - 65536 : uy;
      changes.forEach((tile, index) => {
        if (result.length < limit) result.push([cx * CHUNK + index % CHUNK, cy * CHUNK + Math.floor(index / CHUNK), tile]);
      });
    });
    return result;
  }

  load(edits: [number, number, number][], removedTrees: number[]): void {
    for (const [x, y, tile] of edits) this.set(x, y, tile as Tile);
    for (const id of removedTrees) this.removedTrees.add(id);
  }
}
