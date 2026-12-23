export const TILE = 48;
export const CHUNK = 16;
export const WORLD_BOTTOM = 96;
export const FIXED_STEP = 1 / 60;
export const DAY_SECONDS = 360;

export enum Tile { Air, Grass, Dirt, Stone, Crystal, Snow, Sand, Moonstone, Wood, Leaves, Bedrock, Copper, Bronze, Iron, Gold, Diamond }
export type Mode = "journey" | "creative";
export type Motion = "idle" | "walk" | "run" | "rise" | "fall" | "land" | "dash" | "strike" | "hurt";
export type EnemyKind = "slime" | "beetle" | "moth" | "spitter" | "warden" | "oracle";
export type EnemyState = "idle" | "patrol" | "telegraph" | "charge" | "dive" | "slam" | "rain" | "dead";

export interface Player {
  x: number; y: number; oldX: number; oldY: number; vx: number; vy: number; w: number; h: number;
  facing: -1 | 1; grounded: boolean; coyote: number; jumpBuffer: number; jumps: number;
  hp: number; maxHp: number; energy: number; hunger: number; invulnerable: number;
  motion: Motion; previousMotion: Motion; blend: number; phase: number;
  attack: number; attackCooldown: number; attackId: number; combo: number; comboWindow: number;
  dash: number; dashCooldown: number; dashDirection: -1 | 1;
  land: number; landForce: number; hurt: number; airTime: number; dead: boolean; flying: boolean;
}
export interface Enemy {
  id: number; kind: EnemyKind; state: EnemyState;
  x: number; y: number; oldX: number; oldY: number; vx: number; vy: number; w: number; h: number;
  hp: number; maxHp: number; facing: -1 | 1; grounded: boolean;
  timer: number; cooldown: number; age: number; hurt: number; lastAttack: number;
  attack: number; stage: number; targetX: number; targetY: number; homeY: number;
  dead: boolean; death: number; reward: number;
}
export interface Body { x: number; y: number; vx: number; vy: number; w: number; h: number; grounded: boolean }
export interface Projectile {
  active: boolean; kind: "orb" | "shard" | "wave" | "seed";
  x: number; y: number; oldX: number; oldY: number; vx: number; vy: number;
  radius: number; damage: number; life: number; gravity: number; rotation: number;
}
export type ParticleKind = "dust" | "spark" | "leaf" | "ring";
export class ParticlePool {
  static readonly capacity = 300;
  readonly active = new Uint8Array(ParticlePool.capacity);
  readonly kind = new Uint8Array(ParticlePool.capacity);
  readonly x = new Float32Array(ParticlePool.capacity);
  readonly y = new Float32Array(ParticlePool.capacity);
  readonly oldX = new Float32Array(ParticlePool.capacity);
  readonly oldY = new Float32Array(ParticlePool.capacity);
  readonly vx = new Float32Array(ParticlePool.capacity);
  readonly vy = new Float32Array(ParticlePool.capacity);
  readonly life = new Float32Array(ParticlePool.capacity);
  readonly maxLife = new Float32Array(ParticlePool.capacity);
  readonly size = new Float32Array(ParticlePool.capacity);
  readonly gravity = new Float32Array(ParticlePool.capacity);
  readonly drag = new Float32Array(ParticlePool.capacity);
  readonly color = new Uint32Array(ParticlePool.capacity);
  clear(): void { this.active.fill(0); }
}
export interface TreeData { id: number; x: number; y: number; height: number; variant: number; biome: number }
export interface Inventory {
  dirt: number; grass: number; stone: number; wood: number; leaves: number;
  sand: number; snow: number; crystal: number; moonstone: number;
  copper: number; bronze: number; iron: number; gold: number; diamond: number; berries: number;
}
export interface Progress {
  shards: number; xp: number; level: number; doubleJump: boolean; dash: boolean; wind: boolean; step: boolean;
  warden: boolean; oracle: boolean; stage: number;
}
export interface Hud {
  hp: number; maxHp: number; energy: number; hunger: number; shards: number; level: number; xp: number;
  inventory: Inventory; selected: number; loadout: Tile[]; fps: number; paused: boolean; dead: boolean; mode: Mode; sound: boolean;
  message: string; messageId: number; interaction: boolean; bossName: string; bossHp: number; bossMaxHp: number; bossStage: number;
  hasSave: boolean; flying: boolean;
}
export interface SaveData {
  version: 3; seed: number; mode: Mode; hour: number;
  player: { x: number; y: number; hp: number; hunger: number };
  inventory: Inventory; progress: Progress; selected: number; loadout: Tile[];
  edits: [number, number, number][]; removedTrees: number[];
}
