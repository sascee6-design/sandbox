import type { Ticker } from "pixi.js";
import { AudioEngine } from "./audio";
import { NetworkSession } from "./network";
import type { RemotePose } from "./network";
import { PixiRenderer } from "./renderer";
import type { Camera, RenderModel } from "./renderer";
import { DAY_SECONDS, FIXED_STEP, ParticlePool, Tile, TILE, WORLD_BOTTOM } from "./types";
import type { Body, Enemy, EnemyKind, Hud, Inventory, Mode, ParticleKind, Player, Progress, Projectile, SaveData, TreeData } from "./types";
import { clamp, lerp, STRUCTURES, TILE_HARDNESS, World } from "./world";

const SAVE_KEY = "u64-pixi-world-v3";
const DEFAULT_LOADOUT: Tile[] = [Tile.Dirt, Tile.Grass, Tile.Stone, Tile.Wood, Tile.Leaves, Tile.Sand, Tile.Snow, Tile.Crystal, Tile.Moonstone, Tile.Air];
const PLACEABLE = new Set<Tile>([Tile.Dirt, Tile.Grass, Tile.Stone, Tile.Wood, Tile.Leaves, Tile.Sand, Tile.Snow, Tile.Crystal, Tile.Moonstone, Tile.Copper, Tile.Bronze, Tile.Iron, Tile.Gold, Tile.Diamond]);
const TILE_ITEM: Partial<Record<Tile, keyof Inventory>> = {
  [Tile.Dirt]: "dirt", [Tile.Grass]: "grass", [Tile.Stone]: "stone", [Tile.Wood]: "wood", [Tile.Leaves]: "leaves", [Tile.Sand]: "sand", [Tile.Snow]: "snow",
  [Tile.Crystal]: "crystal", [Tile.Moonstone]: "moonstone", [Tile.Copper]: "copper", [Tile.Bronze]: "bronze", [Tile.Iron]: "iron", [Tile.Gold]: "gold", [Tile.Diamond]: "diamond",
};
const TAU = Math.PI * 2;
const approach = (value: number, target: number, amount: number) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);
const modHour = (hour: number) => (hour % 24 + 24) % 24;
export type TouchControl = "left" | "right" | "run" | "jump" | "attack" | "dash" | "interact" | "place";
interface Pressed { jump: boolean; attack: boolean; dash: boolean; interact: boolean; place: boolean; fly: boolean }
interface Pointer { x: number; y: number; worldX: number; worldY: number; mine: boolean }
function playerState(): Player {
  return { x: 0, y: 8, oldX: 0, oldY: 8, vx: 0, vy: 0, w: .62, h: 1.46, facing: 1, grounded: false, coyote: 0, jumpBuffer: 0, jumps: 0, hp: 100, maxHp: 100, energy: 100, hunger: 100, invulnerable: 0, motion: "idle", previousMotion: "idle", blend: 1, phase: 0, attack: 0, attackCooldown: 0, attackId: 0, combo: 0, comboWindow: 0, dash: 0, dashCooldown: 0, dashDirection: 1, land: 0, landForce: 0, hurt: 0, airTime: 0, dead: false, flying: false };
}
function progressState(creative: boolean): Progress { return { shards: 0, xp: 0, level: 1, doubleJump: creative, dash: creative, wind: creative, step: creative, warden: false, oracle: false, stage: creative ? 6 : 0 }; }
function inventoryState(creative: boolean): Inventory {
  return { dirt: creative ? 999 : 14, grass: creative ? 999 : 0, stone: creative ? 999 : 4, wood: creative ? 999 : 6, leaves: creative ? 999 : 0, sand: creative ? 999 : 0, snow: creative ? 999 : 0, crystal: creative ? 999 : 0, moonstone: creative ? 999 : 0, copper: creative ? 999 : 0, bronze: creative ? 999 : 0, iron: creative ? 999 : 0, gold: creative ? 999 : 0, diamond: creative ? 999 : 0, berries: creative ? 999 : 3 };
}
function projectileState(): Projectile { return { active: false, kind: "orb", x: 0, y: 0, oldX: 0, oldY: 0, vx: 0, vy: 0, radius: .2, damage: 10, life: 0, gravity: 0, rotation: 0 }; }
class Random {
  constructor(public state: number) { if (!state) this.state = 0x72f31a9b; }
  next(): number { let x = this.state; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.state = x | 0; return (x >>> 0) / 4294967296; }
}

export class GameEngine {
  readonly audio = new AudioEngine(); readonly world: World;
  player = playerState(); progress = progressState(false); inventory = inventoryState(false); mode: Mode = "journey"; hour = 7.2; selected = 0;
  loadout: Tile[] = [...DEFAULT_LOADOUT]; started = false; paused = true; hasSave = false;
  private readonly enemies: Enemy[] = []; private readonly particles = new ParticlePool(); private readonly projectiles = Array.from({ length: 120 }, projectileState);
  private readonly keys = new Set<string>(); private readonly touch = { left: false, right: false, run: false, jump: false };
  private readonly pressed: Pressed = { jump: false, attack: false, dash: false, interact: false, place: false, fly: false };
  private readonly pointer: Pointer = { x: 0, y: 0, worldX: -1001, worldY: -1001, mine: false };
  private readonly camera: Camera = { x: 0, y: 5, zoom: 1, shakeX: 0, shakeY: 0 }; private random: Random;
  private accumulator = 0; private time = 0; private targetZoom = 1; private fps = 60; private hudClock = 0; private saveClock = 0; private chunkClock = 0;
  private spawnClock = 5; private ambientClock = 0; private enemyId = 1; private particleCursor = 0; private projectileCursor = 0; private trauma = 0;
  private mining = 0; private miningTree = -1; private mineX = 0; private mineY = 0; private mineSound = 0; private hungerDamageClock = 3;
  private canPlace = false; private interaction = ""; private message = ""; private messageId = 0; private messageTimer = 0;
  private boss: EnemyKind | null = null; private arenaX = 0; private network: NetworkSession | null = null; private networkSession = false; private networkClock = 0;
  private remoteTarget: Player | null = null; private remotePlayer: Player | null = null; private disposed = false;
  private readonly frameModel: RenderModel;

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly renderer: PixiRenderer, private readonly onHud: (hud: Hud) => void) {
    const save = this.readSave(); this.world = new World(save?.seed ?? GameEngine.randomSeed()); this.random = new Random(this.world.seed ^ 0x51a3);
    if (save) this.applySave(save); else this.placeAtSurface(0);
    this.camera.x = this.player.x; this.camera.y = this.player.y - 2; this.pointer.x = this.renderer.width * .65; this.pointer.y = this.renderer.height * .5;
    this.frameModel = { world: this.world, player: this.player, remotePlayer: null, enemies: this.enemies, projectiles: this.projectiles, particles: this.particles, progress: this.progress, camera: this.camera, hour: this.hour, time: 0, dt: 0, alpha: 0, pointerX: -1001, pointerY: -1001, mining: 0, canPlace: false };
    this.bind(); this.ensureChunks(); this.emitHud(); this.renderer.app.ticker.add(this.tick);
  }
  static async create(canvas: HTMLCanvasElement, onHud: (hud: Hud) => void): Promise<GameEngine> { return new GameEngine(canvas, await PixiRenderer.create(canvas), onHud); }
  private static randomSeed(): number { const data = new Uint32Array(1); crypto.getRandomValues(data); return data[0] & 0x7fffffff; }
  private readSave(): SaveData | null {
    try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null; const save = JSON.parse(raw) as SaveData; if (save.version !== 3 || !Number.isFinite(save.seed) || !save.player || !save.progress) return null; this.hasSave = true; return save; } catch { return null; }
  }
  private applySave(save: SaveData): void {
    this.mode = save.mode === "creative" ? "creative" : "journey"; this.progress = { ...progressState(this.mode === "creative"), ...save.progress };
    if (this.progress.stage === 3) this.progress.stage = 2; if (this.progress.stage === 5) this.progress.stage = 4;
    this.inventory = { ...inventoryState(this.mode === "creative"), ...save.inventory }; this.player.maxHp = 100 + (this.progress.warden ? 20 : 0) + (this.progress.level - 1) * 5;
    this.player.hp = clamp(save.player.hp || this.player.maxHp, 1, this.player.maxHp); this.player.hunger = clamp(save.player.hunger ?? 100, 0, 100); this.selected = clamp(save.selected | 0, 0, 9);
    const restored = Array.isArray(save.loadout) ? save.loadout.filter(tile => PLACEABLE.has(tile)) : [];
    this.loadout = DEFAULT_LOADOUT.map((fallback, index) => restored[index] ?? fallback); this.hour = modHour(save.hour || 7.2); this.placeAtSurface(save.player.x || 0);
    if (Number.isFinite(save.player.y)) this.player.y = save.player.y; this.syncOld(); this.world.load(Array.isArray(save.edits) ? save.edits : [], Array.isArray(save.removedTrees) ? save.removedTrees : []);
  }
  private save(): void {
    if (!this.started || this.player.dead || this.networkSession) return;
    const data: SaveData = { version: 3, seed: this.world.seed, mode: this.mode, hour: this.hour, player: { x: this.player.x, y: this.player.y, hp: this.player.hp, hunger: this.player.hunger }, inventory: { ...this.inventory }, progress: { ...this.progress }, selected: this.selected, loadout: [...this.loadout], edits: this.world.serializeEdits(), removedTrees: [...this.world.removedTrees] };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); this.hasSave = true; } catch {}
  }
  private placeAtSurface(x: number): void { this.player.x = x; this.player.y = this.world.surface(Math.floor(x)) - .0001; this.player.vx = this.player.vy = 0; this.player.grounded = true; this.syncOld(); }
  private syncOld(): void { this.player.oldX = this.player.x; this.player.oldY = this.player.y; }
  private bind(): void {
    window.addEventListener("keydown", this.keyDown); window.addEventListener("keyup", this.keyUp); window.addEventListener("blur", this.blur); document.addEventListener("visibilitychange", this.visibility);
    this.canvas.addEventListener("pointermove", this.pointerMove); this.canvas.addEventListener("pointerdown", this.pointerDown); this.canvas.addEventListener("pointerup", this.pointerUp); this.canvas.addEventListener("pointercancel", this.pointerUp);
    this.canvas.addEventListener("wheel", this.wheel, { passive: false }); this.canvas.addEventListener("contextmenu", this.contextMenu);
  }
  private keyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null; if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
    if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.code)) event.preventDefault(); this.keys.add(event.code); if (event.repeat) return;
    if (["Space", "KeyW", "ArrowUp"].includes(event.code)) this.pressed.jump = true; if (["KeyJ", "KeyF"].includes(event.code)) this.pressed.attack = true;
    if (["KeyQ", "KeyK"].includes(event.code)) this.pressed.dash = true; if (event.code === "KeyE") this.pressed.interact = true; if (event.code === "KeyC") this.pressed.place = true; if (event.code === "KeyV") this.pressed.fly = true;
    if (event.code === "Escape" && this.started && !this.player.dead) this.setPaused(!this.paused); if (/^Digit[0-9]$/.test(event.code)) this.selectSlot(Number(event.code.slice(-1)));
  };
  private keyUp = (event: KeyboardEvent): void => { this.keys.delete(event.code); };
  private blur = (): void => { this.keys.clear(); this.pointer.mine = false; if (this.started && !this.player.dead) this.setPaused(true); };
  private visibility = (): void => { if (document.hidden) { if (this.started && !this.player.dead) this.setPaused(true); else this.renderer.app.ticker.stop(); } else if (!this.started) this.renderer.app.ticker.start(); };
  private pointerMove = (event: PointerEvent): void => { const rect = this.canvas.getBoundingClientRect(); this.pointer.x = event.clientX - rect.left; this.pointer.y = event.clientY - rect.top; };
  private pointerDown = (event: PointerEvent): void => {
    this.pointerMove(event); this.canvas.focus(); this.audio.unlock(); if (!this.started || this.paused) return;
    if (event.button === 0) this.primaryAction(event.pointerType === "touch"); else if (event.button === 2) this.pressed.place = true;
    this.canvas.setPointerCapture(event.pointerId);
  };
  private pointerUp = (event: PointerEvent): void => { if (event.button === 0 || event.pointerType === "touch") { this.pointer.mine = false; this.mining = 0; this.miningTree = -1; } };
  private wheel = (event: WheelEvent): void => { event.preventDefault(); this.targetZoom = clamp(this.targetZoom * Math.exp(-event.deltaY * .0012), .55, 1.7); };
  private contextMenu = (event: MouseEvent): void => event.preventDefault();
  private axis(): number { return (this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.touch.right ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.touch.left ? 1 : 0); }
  private running(): boolean { return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.touch.run; }
  private jumpHeld(): boolean { return this.keys.has("Space") || this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touch.jump; }
  private downHeld(): boolean { return this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.keys.has("ControlLeft"); }
  private clearPressed(): void { this.pressed.jump = this.pressed.attack = this.pressed.dash = this.pressed.interact = this.pressed.place = this.pressed.fly = false; }

  private tick = (ticker: Ticker): void => {
    if (this.disposed) return; const dt = Math.min(.08, Math.max(0, ticker.deltaMS / 1000)), running = this.started && !this.paused && !this.player.dead && !document.hidden, visualDt = running || !this.started ? dt : 0;
    if (visualDt > 0) this.fps = lerp(this.fps, dt > 0 ? 1 / dt : 60, 1 - Math.exp(-3 * dt));
    if (running || !this.started) this.camera.zoom = lerp(this.camera.zoom, this.targetZoom, 1 - Math.exp(-10 * dt));
    if (running) {
      this.time += dt; this.accumulator = Math.min(this.accumulator + dt, FIXED_STEP * 6);
      while (this.accumulator >= FIXED_STEP && !this.player.dead) { this.update(FIXED_STEP); this.accumulator -= FIXED_STEP; this.clearPressed(); }
      this.audio.update(dt, true, this.hour);
    } else { this.accumulator = 0; this.clearPressed(); if (!this.started) { this.time += dt; this.updateCamera(dt, true); } }
    this.updatePointer();
    const frame = this.frameModel; frame.player = this.player; frame.progress = this.progress; frame.remotePlayer = this.remotePlayer;
    frame.hour = this.hour; frame.time = this.time; frame.dt = visualDt; frame.alpha = this.accumulator / FIXED_STEP;
    frame.pointerX = this.pointer.worldX; frame.pointerY = this.pointer.worldY; frame.mining = this.mining; frame.canPlace = this.canPlace;
    this.renderer.render(frame);
    this.hudClock -= dt; if (this.hudClock <= 0) { this.emitHud(); this.hudClock = .25; }
  };
  private update(dt: number): void {
    this.hour = modHour(this.hour + dt * 24 / DAY_SECONDS); this.messageTimer = Math.max(0, this.messageTimer - dt); if (this.messageTimer === 0) this.message = "";
    this.player.oldX = this.player.x; this.player.oldY = this.player.y; this.updatePlayer(dt); this.updateNetwork(dt); this.updatePointer(); this.updateMining(dt); this.updateInteraction();
    this.updateEnemies(dt); this.updateProjectiles(dt); this.updateParticles(dt); this.updateCamera(dt, false);
    this.chunkClock -= dt; if (this.chunkClock <= 0) { this.ensureChunks(); this.chunkClock = .5; } this.saveClock += dt; if (this.saveClock > 12) { this.save(); this.saveClock = 0; }
    if (this.mode === "journey") { this.spawnClock -= dt; if (this.spawnClock <= 0) { this.spawnEnemy(); this.spawnClock = (this.isNight() ? 1.8 : 3) + this.random.next() * 2.3; } }
    this.ambientClock -= dt;
    if (this.ambientClock <= 0) {
      if (this.isNight()) this.particle("spark", this.player.x + (this.random.next() - .5) * 18, this.player.y - 1 - this.random.next() * 5, .1, -.05, 2.4, .055, 0xb7d7aa, 0, 0);
      else this.particle("leaf", this.player.x + (this.random.next() - .5) * 20, this.player.y - 7, (this.random.next() - .5) * .5, .35, 4, .075, 0x91a78d, -.015, .08);
      this.ambientClock = this.isNight() ? .34 : .6;
    }
  }
  private ensureChunks(): void { const rx = this.renderer.width / (TILE * this.camera.zoom) * .65 + 16, ry = this.renderer.height / (TILE * this.camera.zoom) * .65 + 16; this.world.ensure(this.camera.x, this.camera.y, rx, ry); }
  private updatePointer(): void {
    const size = TILE * this.camera.zoom; this.pointer.worldX = this.camera.x + (this.pointer.x - this.renderer.width * .5 - this.camera.shakeX) / size;
    this.pointer.worldY = this.camera.y + (this.pointer.y - this.renderer.height * .54 - this.camera.shakeY) / size;
    const tx = Math.floor(this.pointer.worldX), ty = Math.floor(this.pointer.worldY); this.canPlace = this.canPlaceAt(tx, ty);
  }
  private updatePlayer(dt: number): void {
    const p = this.player, wasGrounded = p.grounded; p.invulnerable = Math.max(0, p.invulnerable - dt); p.attack = Math.max(0, p.attack - dt); p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.comboWindow = Math.max(0, p.comboWindow - dt); p.dashCooldown = Math.max(0, p.dashCooldown - dt); p.hurt = Math.max(0, p.hurt - dt); p.land = Math.max(0, p.land - dt);
    p.energy = Math.min(100, p.energy + dt * (p.grounded ? 20 : 11));
    if (this.pressed.fly && this.mode === "creative") { p.flying = !p.flying; p.vy = 0; this.notify(p.flying ? "Полёт включён" : "Полёт выключен"); }
    const axis = this.axis(); if (axis && p.dash <= 0) p.facing = axis > 0 ? 1 : -1;
    if (this.mode === "creative") p.hunger = 100; else { p.hunger = Math.max(0, p.hunger - dt * (this.running() && axis ? .18 : .055)); if (p.hunger <= 0) { this.hungerDamageClock -= dt; if (this.hungerDamageClock <= 0) { this.damagePlayer(3, 0); this.hungerDamageClock = 3; } } else this.hungerDamageClock = 3; }
    if (this.pressed.jump) p.jumpBuffer = .13; else p.jumpBuffer = Math.max(0, p.jumpBuffer - dt); p.coyote = p.grounded ? .1 : Math.max(0, p.coyote - dt);
    if (this.pressed.dash && this.progress.dash && p.dashCooldown <= 0 && p.energy >= 24) {
      p.dash = .18; p.dashCooldown = .8; p.dashDirection = p.facing; p.energy -= 24; p.invulnerable = Math.max(p.invulnerable, .22); this.audio.play("dash"); this.trauma = .25;
    } else if (this.pressed.dash && !this.progress.dash) this.notify("Рывок ещё не открыт");
    if (p.dash > 0) { p.dash -= dt; p.vx = p.dashDirection * 13; p.vy = 0; if (Math.floor(this.time * 60) % 2 === 0) this.particle("spark", p.x, p.y - .8, -p.facing, 0, .25, .09, 0xd9c8e8, 0, 2); }
    else {
      const speed = this.running() && p.energy > 2 ? 5.6 : 3.5; if (this.running() && axis) p.energy = Math.max(0, p.energy - dt * 4);
      p.vx = approach(p.vx, axis * speed, (p.grounded ? 30 : 15) * dt); if (!axis) p.vx = approach(p.vx, 0, (p.grounded ? 36 : 3) * dt);
      if (p.flying && this.mode === "creative") p.vy = ((this.jumpHeld() ? -1 : 0) + (this.downHeld() ? 1 : 0)) * 6;
      else {
        if (p.jumpBuffer > 0 && (p.grounded || p.coyote > 0)) { p.vy = -9.2; p.grounded = false; p.coyote = 0; p.jumpBuffer = 0; p.jumps = 1; this.audio.play("jump"); }
        else if (p.jumpBuffer > 0 && this.progress.doubleJump && p.jumps < 2) { p.vy = -8.4; p.jumpBuffer = 0; p.jumps = 2; this.audio.play("airJump"); this.ring(p.x, p.y - .6, .7, 0xc9b8e5); }
        if (!this.jumpHeld() && p.vy < -3) p.vy += 22 * dt; p.vy = Math.min(18, p.vy + 26 * dt);
      }
    }
    if (this.pressed.attack && p.attackCooldown <= 0) this.attack();
    const airBeforeMove = p.airTime;
    p.grounded = false; this.moveBody(p, dt); p.airTime = p.grounded ? 0 : p.airTime + dt;
    if (p.grounded) { if (!wasGrounded && p.vy === 0) { p.land = .18; p.landForce = clamp(airBeforeMove * .5, 0, 1); if (airBeforeMove > .16) { this.audio.play("land"); this.dust(p.x, p.y, 5); } } p.jumps = 0; }
    if (p.y > WORLD_BOTTOM + 5) this.damagePlayer(999, 0);
    let motion: Player["motion"] = "idle";
    if (p.hurt > 0) motion = "hurt"; else if (p.attack > 0) motion = "strike"; else if (p.dash > 0) motion = "dash"; else if (p.land > 0) motion = "land"; else if (!p.grounded) motion = p.vy < 0 ? "rise" : "fall"; else if (Math.abs(p.vx) > 4.2) motion = "run"; else if (Math.abs(p.vx) > .25) motion = "walk";
    if (motion !== p.motion) { p.previousMotion = p.motion; p.motion = motion; p.blend = 0; } else p.blend = Math.min(1, p.blend + dt * 9);
    p.phase += dt;
  }
  private moveBody(body: Body, dt: number): void {
    const oldX = body.x, nx = body.x + body.vx * dt, left = nx - body.w * .5, right = nx + body.w * .5, top = body.y - body.h + .06, bottom = body.y - .06;
    let horizontal = false;
    for (let y = Math.floor(top); y <= Math.floor(bottom); y++) if (this.world.solid(Math.floor(body.vx >= 0 ? right : left), y)) { horizontal = true; break; }
    if (!horizontal) body.x = nx; else { body.x = oldX; body.vx = 0; }
    const oldY = body.y, ny = body.y + body.vy * dt;
    if (body.vy >= 0) {
      let floor = Infinity;
      const ty = Math.floor(ny), left = Math.floor(body.x - body.w * .43), right = Math.floor(body.x + body.w * .43);
      if (oldY <= ty + .08) { if (this.world.solid(left, ty)) floor = ty; if (this.world.solid(right, ty) && ty < floor) floor = ty; }
      if (floor < Infinity) { body.y = floor - .0001; body.vy = 0; body.grounded = true; } else body.y = ny;
    } else {
      const head = ny - body.h, ty = Math.floor(head), left = Math.floor(body.x - body.w * .43), right = Math.floor(body.x + body.w * .43);
      const hit = this.world.solid(left, ty) || this.world.solid(right, ty);
      if (hit) { body.y = Math.floor(head) + 1 + body.h + .0001; body.vy = 0; } else body.y = ny;
    }
  }
  private attack(): void {
    const p = this.player; p.combo = p.comboWindow > 0 ? (p.combo + 1) % 3 : 0; p.comboWindow = .65; p.attack = .32; p.attackCooldown = p.combo === 2 ? .42 : .27; p.attackId++;
    this.audio.play("slash"); const reach = p.combo === 2 ? 2.15 : 1.75, damage = 18 + p.combo * 7 + (this.progress.level - 1) * 2;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue; const dx = enemy.x - p.x, dy = enemy.y - enemy.h * .5 - (p.y - .7);
      if (Math.abs(dx) < reach + enemy.w * .4 && Math.abs(dy) < 1.5 && (Math.sign(dx) === p.facing || Math.abs(dx) < .45)) this.hitEnemy(enemy, damage, p.facing * (3 + p.combo));
    }
  }
  private enemyUnderPointer(): boolean {
    for (const enemy of this.enemies) if (!enemy.dead && Math.abs(this.player.x - enemy.x) <= 2.3 && Math.abs(this.pointer.worldX - enemy.x) < Math.max(.65, enemy.w * .7) && this.pointer.worldY > enemy.y - enemy.h - .35 && this.pointer.worldY < enemy.y + .3) return true;
    return false;
  }
  private primaryAction(touch: boolean): void {
    this.updatePointer(); if (this.enemyUnderPointer()) { this.pressed.attack = true; return; }
    const tx = Math.floor(this.pointer.worldX), ty = Math.floor(this.pointer.worldY), tile = this.world.get(tx, ty), distance = Math.hypot(tx + .5 - this.player.x, ty + .5 - (this.player.y - .7));
    if ((tile !== Tile.Air && distance <= 5.6 && Number.isFinite(TILE_HARDNESS[tile])) || this.treeAtPointer()) { this.pointer.mine = true; this.mineX = tx; this.mineY = ty; return; }
    if (this.canPlaceAt(tx, ty)) this.pressed.place = true; else if (!touch) this.pressed.attack = true;
  }
  private treeAtPointer(): TreeData | null {
    for (let x = Math.floor(this.pointer.worldX) - 1; x <= Math.floor(this.pointer.worldX) + 1; x++) {
      const tree = this.world.treeAt(x); if (tree && Math.abs(this.pointer.worldX - tree.x) < 1.15 && this.pointer.worldY <= tree.y + .2 && this.pointer.worldY >= tree.y - tree.height - 1) return tree;
    }
    return null;
  }
  private updateMining(dt: number): void {
    this.mineSound -= dt;
    if (this.pressed.place) this.placeBlock();
    if (!this.pointer.mine) { this.mining = 0; this.miningTree = -1; return; }
    const tree = this.treeAtPointer();
    if (tree) {
      if (this.miningTree !== tree.id) { this.miningTree = tree.id; this.mining = 0; }
      this.mining += dt * .75;
      if (this.mineSound <= 0) { this.audio.play("mine"); this.mineSound = .18; }
      if (this.mining >= 1) {
        this.world.removedTrees.add(tree.id); this.network?.sendTree(tree.id); if (this.mode !== "creative") { this.inventory.wood += 5; this.inventory.leaves += 3; if (this.random.next() > .45) this.inventory.berries++; }
        this.addXp(12); this.dust(tree.x, tree.y - 1, 12); this.mining = 0; this.miningTree = -1; this.pointer.mine = false; this.notify("Древесина получена");
      }
      return;
    }
    const tx = Math.floor(this.pointer.worldX), ty = Math.floor(this.pointer.worldY), tile = this.world.get(tx, ty), distance = Math.hypot(tx + .5 - this.player.x, ty + .5 - (this.player.y - .7));
    if (tile === Tile.Air || distance > 5.6 || !Number.isFinite(TILE_HARDNESS[tile])) { this.mining = 0; this.pointer.mine = false; return; }
    if (tx !== this.mineX || ty !== this.mineY) { this.mineX = tx; this.mineY = ty; this.mining = 0; }
    this.mining += dt / TILE_HARDNESS[tile] * (1 + (this.progress.level - 1) * .035);
    if (this.mineSound <= 0) { this.audio.play(tile === Tile.Crystal || tile === Tile.Diamond ? "crystal" : "mine"); this.mineSound = .15; }
    if (this.mining >= 1) {
      this.world.set(tx, ty, Tile.Air); this.network?.sendEdit(tx, ty, Tile.Air); const item = TILE_ITEM[tile]; if (item && this.mode !== "creative") this.inventory[item]++;
      this.addXp(Math.ceil(TILE_HARDNESS[tile] * 4)); this.dust(tx + .5, ty + .5, 7); this.mining = 0; this.pointer.mine = false;
    }
  }
  private canPlaceAt(tx: number, ty: number): boolean {
    const tile = this.loadout[this.selected]; if (!PLACEABLE.has(tile) || this.world.get(tx, ty) !== Tile.Air || ty < 0 || ty >= WORLD_BOTTOM) return false;
    if (this.mode !== "creative" && this.inventory[TILE_ITEM[tile]!] <= 0) return false;
    if (Math.hypot(tx + .5 - this.player.x, ty + .5 - (this.player.y - .7)) > 5.6) return false;
    if (tx + 1 > this.player.x - this.player.w / 2 && tx < this.player.x + this.player.w / 2 && ty + 1 > this.player.y - this.player.h && ty < this.player.y) return false;
    return this.world.get(tx - 1, ty) !== Tile.Air || this.world.get(tx + 1, ty) !== Tile.Air || this.world.get(tx, ty - 1) !== Tile.Air || this.world.get(tx, ty + 1) !== Tile.Air;
  }
  private placeBlock(): void {
    const tx = Math.floor(this.pointer.worldX), ty = Math.floor(this.pointer.worldY), tile = this.loadout[this.selected]; if (!this.canPlaceAt(tx, ty)) return;
    this.world.set(tx, ty, tile); this.network?.sendEdit(tx, ty, tile); if (this.mode !== "creative") this.inventory[TILE_ITEM[tile]!]--; this.audio.play("mine"); this.dust(tx + .5, ty + .5, 4);
  }
  private updateInteraction(): void {
    this.interaction = "";
    for (const structure of STRUCTURES) {
      if (Math.abs(this.player.x - structure.x) > 2.1 || Math.abs(this.player.y - this.world.surface(structure.x)) > 3) continue;
      this.interaction = structure.kind;
      if (!this.pressed.interact) continue;
      if (structure.kind === "wind" && !this.progress.wind) { this.progress.wind = true; this.progress.doubleJump = true; this.progress.stage = Math.max(this.progress.stage, 2); this.notify("Ветер принят · двойной прыжок"); this.audio.play("unlock"); this.save(); }
      else if (structure.kind === "step" && !this.progress.step) { this.progress.step = true; this.progress.dash = true; this.progress.stage = Math.max(this.progress.stage, 2); this.notify("Шаг принят · рывок"); this.audio.play("unlock"); this.save(); }
      else if ((structure.kind === "warden" && !this.progress.warden) || (structure.kind === "oracle" && !this.progress.oracle)) {
        if (this.boss) this.notify("Арена уже пробуждена"); else this.spawnBoss(structure.kind);
      } else this.notify("Алтарь молчит");
    }
  }
  private checkShards(): void {
    if (this.progress.shards >= 2 && !this.progress.dash) { this.progress.dash = true; this.progress.stage = Math.max(this.progress.stage, 1); this.notify("Осколки открыли рывок · Q"); this.audio.play("unlock"); }
    if (this.progress.shards >= 5 && !this.progress.doubleJump) { this.progress.doubleJump = true; this.progress.stage = Math.max(this.progress.stage, 2); this.notify("Осколки открыли двойной прыжок"); this.audio.play("unlock"); }
  }
  private spawnEnemy(kind?: EnemyKind, x?: number, y?: number): Enemy | null {
    if (!kind) { let alive = 0; for (const enemy of this.enemies) alive += enemy.dead ? 0 : 1; if (alive >= 14) return null; }
    const side = this.random.next() > .5 ? 1 : -1, depth = this.player.y - this.world.surface(Math.floor(this.player.x)), roll = this.random.next();
    kind ??= depth > 6 && roll < .25 ? "moth" : roll < .35 ? "slime" : roll < .62 ? "beetle" : roll < .82 ? "spitter" : "moth";
    x ??= this.player.x + side * (11 + this.random.next() * 9); y ??= this.world.surface(Math.floor(x)) - .01;
    const stats: Record<EnemyKind, [number, number, number, number, number]> = { slime: [34, .85, .72, 12, 15], beetle: [62, 1.15, .8, 22, 24], moth: [38, .8, .9, 20, 22], spitter: [48, .9, 1.2, 24, 26], warden: [520, 2.4, 3.8, 180, 1], oracle: [460, 2.2, 3.4, 220, 1] };
    const [hp, w, h, reward, stage] = stats[kind], scale = kind === "warden" || kind === "oracle" ? 1 + (this.progress.level - 1) * .04 : 1 + (this.progress.level - 1) * .08;
    const enemy: Enemy = { id: this.enemyId++, kind, state: kind === "slime" || kind === "beetle" ? "patrol" : "idle", x, y, oldX: x, oldY: y, vx: 0, vy: 0, w, h, hp: hp * scale, maxHp: hp * scale, facing: side > 0 ? -1 : 1, grounded: false, timer: 0, cooldown: .6 + this.random.next(), age: 0, hurt: 0, lastAttack: -1, attack: 0, stage, targetX: this.player.x, targetY: this.player.y, homeY: y - 2.5, dead: false, death: 0, reward };
    this.enemies.push(enemy); return enemy;
  }
  private spawnBoss(kind: "warden" | "oracle"): void {
    this.arenaX = kind === "warden" ? 64 : -64; this.boss = kind; this.progress.stage = kind === "warden" ? 3 : 5;
    const boss = this.spawnEnemy(kind, this.arenaX + (kind === "warden" ? 4 : -4), this.world.surface(this.arenaX) - (kind === "oracle" ? 2.5 : .01));
    if (boss) { boss.homeY = boss.y; boss.cooldown = 1.2; } this.notify(kind === "warden" ? "Лунный страж пробудился" : "Слепой оракул пробудился"); this.audio.play("boss"); this.trauma = .8;
  }
  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i]; enemy.oldX = enemy.x; enemy.oldY = enemy.y; enemy.age += dt; enemy.hurt = Math.max(0, enemy.hurt - dt);
      if (enemy.dead) { enemy.death -= dt; enemy.y += dt * .5; if (enemy.death <= 0) this.enemies.splice(i, 1); continue; }
      if (enemy.kind === "slime") this.updateSlime(enemy, dt); else if (enemy.kind === "beetle") this.updateBeetle(enemy, dt); else if (enemy.kind === "moth") this.updateMoth(enemy, dt); else if (enemy.kind === "spitter") this.updateSpitter(enemy, dt); else if (enemy.kind === "warden") this.updateWarden(enemy, dt); else this.updateOracle(enemy, dt);
      if (Math.abs(enemy.x - this.player.x) < (enemy.w + this.player.w) * .45 && Math.abs(enemy.y - enemy.h * .5 - (this.player.y - this.player.h * .5)) < (enemy.h + this.player.h) * .42) this.damagePlayer(enemy.kind === "warden" || enemy.kind === "oracle" ? 18 : enemy.kind === "beetle" ? 13 : 9, Math.sign(this.player.x - enemy.x) || 1);
      if (!this.boss && Math.abs(enemy.x - this.player.x) > 55) this.enemies.splice(i, 1);
    }
  }
  private updateSlime(enemy: Enemy, dt: number): void {
    const dx = this.player.x - enemy.x; enemy.facing = dx >= 0 ? 1 : -1; enemy.cooldown -= dt; enemy.vy = Math.min(18, enemy.vy + 26 * dt);
    if (enemy.grounded) { enemy.vx = approach(enemy.vx, 0, 14 * dt); if (enemy.cooldown <= 0 && Math.abs(dx) < 10) { enemy.vx = enemy.facing * (2.4 + this.random.next()); enemy.vy = -6.4; enemy.cooldown = 1.1 + this.random.next() * .7; } }
    this.moveBody(enemy, dt);
  }
  private updateBeetle(enemy: Enemy, dt: number): void {
    const dx = this.player.x - enemy.x; enemy.vy = Math.min(18, enemy.vy + 26 * dt); enemy.cooldown -= dt;
    if (enemy.state === "telegraph") { enemy.timer -= dt; enemy.vx = approach(enemy.vx, 0, 25 * dt); if (enemy.timer <= 0) { enemy.state = "charge"; enemy.timer = .65; enemy.vx = enemy.facing * 9; } }
    else if (enemy.state === "charge") { enemy.timer -= dt; enemy.vx = enemy.facing * 9; if (enemy.timer <= 0) { enemy.state = "patrol"; enemy.cooldown = 1.5; } }
    else { enemy.facing = dx >= 0 ? 1 : -1; enemy.vx = approach(enemy.vx, Math.abs(dx) < 10 ? enemy.facing * 1.4 : 0, 8 * dt); if (Math.abs(dx) < 7 && enemy.cooldown <= 0) { enemy.state = "telegraph"; enemy.attack = 1; enemy.timer = .65; } }
    this.moveBody(enemy, dt); if (enemy.state === "charge" && enemy.vx === 0) { enemy.state = "patrol"; enemy.cooldown = 1.4; this.dust(enemy.x, enemy.y, 7); }
  }
  private updateMoth(enemy: Enemy, dt: number): void {
    const dx = this.player.x - enemy.x; enemy.facing = dx >= 0 ? 1 : -1; enemy.cooldown -= dt;
    if (enemy.state === "telegraph") { enemy.timer -= dt; enemy.vx *= Math.exp(-6 * dt); enemy.vy *= Math.exp(-6 * dt); if (enemy.timer <= 0) { const tx = enemy.targetX - enemy.x, ty = enemy.targetY - enemy.y, length = Math.hypot(tx, ty) || 1; enemy.vx = tx / length * 9; enemy.vy = ty / length * 9; enemy.state = "dive"; enemy.timer = .65; } }
    else if (enemy.state === "dive") { enemy.timer -= dt; if (enemy.timer <= 0) { enemy.state = "idle"; enemy.cooldown = 1.8; } }
    else { const targetY = this.player.y - 3 + Math.sin(enemy.age * 2.4 + enemy.id) * 1.2; enemy.vx = approach(enemy.vx, clamp(dx, -5, 5) * .65, 5 * dt); enemy.vy = approach(enemy.vy, clamp(targetY - enemy.y, -3, 3) * 1.2, 6 * dt); if (Math.abs(dx) < 8 && enemy.cooldown <= 0) { enemy.state = "telegraph"; enemy.attack = 1; enemy.timer = .48; enemy.targetX = this.player.x; enemy.targetY = this.player.y - .8; } }
    enemy.x += enemy.vx * dt; enemy.y += enemy.vy * dt; if (this.world.solid(Math.floor(enemy.x), Math.floor(enemy.y - .3))) { enemy.y -= 1.5 * dt; enemy.vy = -Math.abs(enemy.vy) - 1; }
  }
  private updateSpitter(enemy: Enemy, dt: number): void {
    const dx = this.player.x - enemy.x; enemy.facing = dx >= 0 ? 1 : -1; enemy.cooldown -= dt; enemy.vy = Math.min(18, enemy.vy + 26 * dt);
    if (enemy.state === "telegraph") { enemy.vx = approach(enemy.vx, 0, 20 * dt); enemy.timer -= dt; if (enemy.timer <= 0) { const flight = clamp(Math.abs(dx) / 5, .6, 1.5); this.projectile("seed", enemy.x + enemy.facing * .45, enemy.y - .9, dx / flight, -6.8, .18, 12, 4, 11); enemy.state = "idle"; enemy.cooldown = 2.2; } }
    else { const direction = Math.abs(dx) < 4 ? -enemy.facing : Math.abs(dx) > 8 ? enemy.facing : 0; enemy.vx = approach(enemy.vx, direction * 1.7, 10 * dt); if (Math.abs(dx) < 12 && enemy.cooldown <= 0) { enemy.state = "telegraph"; enemy.attack = 2; enemy.timer = .7; } }
    this.moveBody(enemy, dt);
  }
  private bossStage(enemy: Enemy): void {
    const stage = enemy.hp / enemy.maxHp <= .33 ? 3 : enemy.hp / enemy.maxHp <= .66 ? 2 : 1;
    if (stage !== enemy.stage) { enemy.stage = stage; enemy.cooldown = .8; enemy.state = "idle"; this.trauma = .75; this.ring(enemy.x, enemy.y - enemy.h / 2, 2.4, stage === 3 ? 0xe2a3c3 : 0xc7b4e6); this.notify(`Фаза ${stage}`); this.audio.play("boss"); for (const projectile of this.projectiles) projectile.active = false; }
  }
  private updateWarden(enemy: Enemy, dt: number): void {
    this.bossStage(enemy); const dx = this.player.x - enemy.x; if (enemy.state !== "charge") enemy.facing = dx >= 0 ? 1 : -1;
    const wasGrounded = enemy.grounded; enemy.vy = Math.min(20, enemy.vy + 28 * dt);
    if (enemy.state === "idle" || enemy.state === "patrol") { enemy.cooldown -= dt; enemy.vx = approach(enemy.vx, Math.abs(dx) > 3 ? enemy.facing * (1.1 + enemy.stage * .25) : 0, 8 * dt); if (enemy.cooldown <= 0) { const roll = this.random.next(); enemy.attack = roll < .34 ? 1 : roll < .68 ? 2 : 3; enemy.state = "telegraph"; enemy.timer = .82 - enemy.stage * .1; enemy.targetX = this.player.x; enemy.targetY = this.player.y; enemy.vx = 0; } }
    else if (enemy.state === "telegraph") { enemy.timer -= dt; enemy.vx = approach(enemy.vx, 0, 30 * dt); if (enemy.timer <= 0) { if (enemy.attack === 1) { enemy.state = "charge"; enemy.timer = .68 + enemy.stage * .08; enemy.vx = enemy.facing * (8.5 + enemy.stage); } else if (enemy.attack === 2) { const count = 3 + enemy.stage * 2; for (let i = 0; i < count; i++) { const angle = -Math.PI / 2 + (i - (count - 1) / 2) * .18 + enemy.facing * .35; this.projectile("orb", enemy.x, enemy.y - 1.7, Math.cos(angle) * (4.5 + enemy.stage), Math.sin(angle) * (4.5 + enemy.stage), .23, 13, 3.2, 2.5); } enemy.state = "idle"; enemy.cooldown = 1.15 - enemy.stage * .12; } else { enemy.state = "slam"; enemy.vy = -10; enemy.vx = clamp(enemy.targetX - enemy.x, -4, 4) * .8; enemy.grounded = false; } } }
    else if (enemy.state === "charge") { enemy.timer -= dt; enemy.vx = enemy.facing * (8.5 + enemy.stage); if (enemy.timer <= 0) { enemy.state = "idle"; enemy.cooldown = .8; } }
    this.moveBody(enemy, dt);
    if (enemy.state === "slam" && !wasGrounded && enemy.grounded) { this.projectile("wave", enemy.x - .5, enemy.y, -6 - enemy.stage, 0, .5, 18, 1.5, 0); this.projectile("wave", enemy.x + .5, enemy.y, 6 + enemy.stage, 0, .5, 18, 1.5, 0); if (Math.abs(this.player.x - enemy.x) < 2.7 && Math.abs(this.player.y - enemy.y) < 2) this.damagePlayer(20 + enemy.stage * 2, Math.sign(this.player.x - enemy.x) || 1); this.dust(enemy.x, enemy.y, 24); this.ring(enemy.x, enemy.y, 2.6, 0xd3b5dc); this.trauma = .9; enemy.state = "idle"; enemy.cooldown = 1.2 - enemy.stage * .15; }
    enemy.x = clamp(enemy.x, this.arenaX - 11.5, this.arenaX + 11.5);
  }
  private updateOracle(enemy: Enemy, dt: number): void {
    this.bossStage(enemy); const dx = this.player.x - enemy.x; enemy.facing = dx >= 0 ? 1 : -1;
    if (enemy.state === "idle") { enemy.cooldown -= dt; const targetX = clamp(this.player.x - enemy.facing * 2, this.arenaX - 9, this.arenaX + 9), targetY = enemy.homeY + Math.sin(enemy.age * 1.4) * 1.2; enemy.vx = approach(enemy.vx, clamp(targetX - enemy.x, -4, 4), 4 * dt); enemy.vy = approach(enemy.vy, clamp(targetY - enemy.y, -3, 3) * 1.4, 5 * dt); if (enemy.cooldown <= 0) { const roll = this.random.next(); enemy.attack = roll < .32 ? 1 : roll < .66 ? 2 : 3; enemy.state = "telegraph"; enemy.timer = .82 - enemy.stage * .1; enemy.targetX = this.player.x; enemy.targetY = this.player.y; } }
    else if (enemy.state === "telegraph") { enemy.timer -= dt; enemy.vx *= Math.exp(-5 * dt); enemy.vy *= Math.exp(-5 * dt); if (enemy.timer <= 0) { if (enemy.attack === 1) { const tx = enemy.targetX - enemy.x, ty = enemy.targetY - .8 - enemy.y, length = Math.hypot(tx, ty) || 1; enemy.vx = tx / length * (10 + enemy.stage); enemy.vy = ty / length * (10 + enemy.stage); enemy.state = "dive"; enemy.timer = .72; } else if (enemy.attack === 2) { const count = 8 + enemy.stage * 4; for (let i = 0; i < count; i++) { const angle = i * TAU / count + enemy.age * .2, speed = 3.8 + enemy.stage * .6; this.projectile("orb", enemy.x, enemy.y - .8, Math.cos(angle) * speed, Math.sin(angle) * speed, .21, 12, 4, 0); } enemy.state = "idle"; enemy.cooldown = 1.2 - enemy.stage * .15; } else { enemy.state = "rain"; enemy.timer = 1.35 + enemy.stage * .25; enemy.cooldown = 0; } } }
    else if (enemy.state === "dive") { enemy.timer -= dt; if (enemy.timer <= 0 || this.world.solid(Math.floor(enemy.x), Math.floor(enemy.y))) { enemy.state = "idle"; enemy.cooldown = .8; enemy.vx *= -.25; enemy.vy = -2; } }
    else if (enemy.state === "rain") { enemy.timer -= dt; enemy.cooldown -= dt; enemy.vx *= Math.exp(-4 * dt); enemy.vy *= Math.exp(-4 * dt); if (enemy.cooldown <= 0) { const x = clamp(enemy.targetX + (this.random.next() - .5) * (5 + enemy.stage * 2), this.arenaX - 12, this.arenaX + 12); this.projectile("shard", x, enemy.homeY - 4, 0, 2.5, .2, 15, 3.5, 9); enemy.cooldown = .2 - enemy.stage * .025; } if (enemy.timer <= 0) { enemy.state = "idle"; enemy.cooldown = 1; } }
    enemy.x += enemy.vx * dt; enemy.y += enemy.vy * dt; enemy.x = clamp(enemy.x, this.arenaX - 11, this.arenaX + 11); const floor = this.world.surface(Math.floor(enemy.x)) - 1; if (enemy.y > floor) { enemy.y = floor; enemy.vy = -2; }
  }
  private hitEnemy(enemy: Enemy, damage: number, knockback: number): void {
    if (enemy.dead || enemy.lastAttack === this.player.attackId) return; enemy.lastAttack = this.player.attackId; enemy.hp -= damage; enemy.hurt = .16; enemy.vx += knockback; enemy.vy = Math.min(enemy.vy, -2);
    this.audio.play("hit"); this.trauma = Math.min(.5, this.trauma + .16); for (let i = 0; i < 5; i++) this.particle("spark", enemy.x, enemy.y - enemy.h * .5, (this.random.next() - .5) * 3, -this.random.next() * 2, .4, .06, 0xe4cde9, 2, 1);
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }
  private killEnemy(enemy: Enemy): void {
    enemy.dead = true; enemy.death = .65; enemy.vy = -2; this.addXp(enemy.reward); const boss = enemy.kind === "warden" || enemy.kind === "oracle", shards = boss ? 12 : enemy.kind === "moth" || enemy.kind === "spitter" || this.random.next() < .6 ? 1 : 0;
    this.progress.shards += shards; this.checkShards(); this.audio.play(boss ? "unlock" : "crystal");
    for (let i = 0; i < (boss ? 36 : 15); i++) { const a = this.random.next() * TAU, speed = 1 + this.random.next() * 4; this.particle("spark", enemy.x, enemy.y - enemy.h / 2, Math.cos(a) * speed, Math.sin(a) * speed, .8, .07, 0xdbc6ed, 2, 1.5); }
    if (enemy.kind === "warden") { this.progress.warden = true; this.progress.stage = 4; this.boss = null; this.player.maxHp += 20; this.player.hp = this.player.maxHp; this.notify("Врата очищены"); this.save(); }
    else if (enemy.kind === "oracle") { this.progress.oracle = true; this.progress.stage = 6; this.boss = null; this.notify("Архив очищен"); this.save(); }
  }
  private addXp(amount: number): void {
    this.progress.xp += amount; let needed = this.progress.level * 100;
    while (this.progress.xp >= needed) { this.progress.xp -= needed; this.progress.level++; this.player.maxHp += 5; this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30); this.audio.play("unlock"); this.notify(`Уровень ${this.progress.level}`); needed = this.progress.level * 100; }
  }
  private damagePlayer(amount: number, direction: number): void {
    const p = this.player; if (p.invulnerable > 0 || p.dead || this.mode === "creative") return;
    p.hp = Math.max(0, p.hp - amount); p.invulnerable = .85; p.hurt = .28; p.vx = direction * 5; p.vy = -5; this.trauma = .65; this.audio.play("hurt");
    if (p.hp <= 0) { p.dead = true; this.audio.play("death"); this.emitHud(); this.renderer.app.ticker.stop(); }
  }
  private projectile(kind: Projectile["kind"], x: number, y: number, vx: number, vy: number, radius: number, damage: number, life: number, gravity: number): void {
    let shot: Projectile | undefined;
    for (let n = 0; n < this.projectiles.length; n++) { const index = (this.projectileCursor + n) % this.projectiles.length; if (!this.projectiles[index].active) { shot = this.projectiles[index]; this.projectileCursor = (index + 1) % this.projectiles.length; break; } }
    if (shot) Object.assign(shot, { active: true, kind, x, y, oldX: x, oldY: y, vx, vy, radius, damage, life, gravity, rotation: 0 });
  }
  private groundY(x: number): number { for (let y = Math.max(0, Math.floor(this.player.y - 4)); y < WORLD_BOTTOM; y++) if (this.world.solid(x, y)) return y; return this.world.surface(x); }
  private updateProjectiles(dt: number): void {
    for (const shot of this.projectiles) {
      if (!shot.active) continue; shot.oldX = shot.x; shot.oldY = shot.y; shot.life -= dt; if (shot.life <= 0) { shot.active = false; continue; }
      shot.vy += shot.gravity * dt; shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.rotation += dt * 3;
      if (shot.kind === "wave") shot.y = this.groundY(Math.floor(shot.x)); else if (this.world.solid(Math.floor(shot.x), Math.floor(shot.y))) { shot.active = false; this.dust(shot.x, shot.y, 4); continue; }
      if (this.player.invulnerable <= 0) { const dx = shot.x - this.player.x, dy = shot.y - (this.player.y - this.player.h / 2); if (Math.abs(dx) < shot.radius + this.player.w * .45 && Math.abs(dy) < shot.radius + this.player.h * .45) { this.damagePlayer(shot.damage, Math.sign(shot.vx) || 1); shot.active = false; } }
    }
  }
  private particle(kind: ParticleKind, x: number, y: number, vx: number, vy: number, life: number, size: number, color: number, gravity: number, drag: number): void {
    const pool = this.particles, capacity = ParticlePool.capacity;
    for (let n = 0; n < capacity; n++) {
      const index = (this.particleCursor + n) % capacity;
      if (pool.active[index] !== 0) continue;
      pool.active[index] = 1; pool.kind[index] = kind === "dust" ? 0 : kind === "spark" ? 1 : kind === "leaf" ? 2 : 3;
      pool.x[index] = pool.oldX[index] = x; pool.y[index] = pool.oldY[index] = y; pool.vx[index] = vx; pool.vy[index] = vy;
      pool.life[index] = pool.maxLife[index] = life; pool.size[index] = size; pool.color[index] = color; pool.gravity[index] = gravity; pool.drag[index] = drag;
      this.particleCursor = (index + 1) % capacity; break;
    }
  }
  private updateParticles(dt: number): void {
    const pool = this.particles;
    for (let i = 0; i < ParticlePool.capacity; i++) {
      if (pool.active[i] === 0) continue;
      pool.oldX[i] = pool.x[i]; pool.oldY[i] = pool.y[i]; pool.life[i] -= dt;
      if (pool.life[i] <= 0) { pool.active[i] = 0; continue; }
      pool.vy[i] += pool.gravity[i] * dt; const drag = Math.exp(-pool.drag[i] * dt);
      pool.vx[i] *= drag; pool.vy[i] *= drag; pool.x[i] += pool.vx[i] * dt; pool.y[i] += pool.vy[i] * dt;
      if (pool.kind[i] === 2) pool.vx[i] += Math.sin(this.time * 2 + pool.y[i]) * .02;
    }
  }
  private ring(x: number, y: number, size: number, color: number): void { this.particle("ring", x, y, 0, 0, .45, size, color, 0, 0); }
  private dust(x: number, y: number, count: number): void { for (let i = 0; i < count; i++) this.particle("dust", x + (this.random.next() - .5) * .65, y - .05, (this.random.next() - .5) * 2.2, -.3 - this.random.next(), .5, .1, 0xb1a8ae, 1.4, 2.8); }
  private updateCamera(dt: number, menu: boolean): void {
    const targetX = menu ? Math.sin(this.time * .06) * 2 : this.player.x + this.player.vx * .16, targetY = menu ? this.player.y - 2.3 : this.player.y - 1.8 + this.player.vy * .025, blend = 1 - Math.exp(-dt * (menu ? 1 : 6));
    this.camera.x = lerp(this.camera.x, targetX, blend); this.camera.y = lerp(this.camera.y, targetY, blend); this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const power = this.trauma * this.trauma * 11; this.camera.shakeX = Math.sin(this.time * 113) * power; this.camera.shakeY = Math.cos(this.time * 137) * power;
  }
  private updateNetwork(dt: number): void {
    const target = this.remoteTarget;
    if (target) {
      if (!this.remotePlayer) { this.remotePlayer = playerState(); this.remotePlayer.x = this.remotePlayer.oldX = target.x; this.remotePlayer.y = this.remotePlayer.oldY = target.y; }
      const remote = this.remotePlayer, blend = 1 - Math.exp(-18 * dt); remote.oldX = remote.x; remote.oldY = remote.y; remote.x = lerp(remote.x, target.x, blend); remote.y = lerp(remote.y, target.y, blend);
      remote.vx = target.vx; remote.vy = target.vy; remote.facing = target.facing; remote.grounded = target.grounded; remote.motion = target.motion; remote.previousMotion = target.previousMotion; remote.blend = target.blend; remote.attack = target.attack; remote.land = target.land; remote.landForce = target.landForce; remote.hurt = target.hurt; remote.airTime = target.airTime; remote.invulnerable = target.invulnerable; remote.dead = target.dead;
    }
    if (!this.network?.connected) return; this.networkClock -= dt; if (this.networkClock > 0) return;
    const p = this.player, pose: RemotePose = { x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, motion: p.motion, previousMotion: p.previousMotion, blend: p.blend, attack: p.attack, land: p.land, landForce: p.landForce, hurt: p.hurt, airTime: p.airTime, invulnerable: p.invulnerable, dead: p.dead };
    this.network.sendFrame(pose, this.hour); this.networkClock = .05;
  }
  private isNight(): boolean { return this.hour < 5.5 || this.hour >= 20; }
  private notify(text: string): void { this.message = text; this.messageTimer = 2.6; this.messageId++; this.emitHud(); }
  private emitHud(): void {
    const boss = this.enemies.find(enemy => !enemy.dead && (enemy.kind === "warden" || enemy.kind === "oracle"));
    this.onHud({ hp: this.player.hp, maxHp: this.player.maxHp, energy: this.player.energy, hunger: this.player.hunger, shards: this.progress.shards, level: this.progress.level, xp: this.progress.xp, inventory: { ...this.inventory }, selected: this.selected, loadout: [...this.loadout], fps: this.fps, paused: this.paused, dead: this.player.dead, mode: this.mode, sound: this.audio.enabled, message: this.message, messageId: this.messageId, interaction: Boolean(this.interaction), bossName: boss?.kind === "warden" ? "Лунный страж" : boss?.kind === "oracle" ? "Слепой оракул" : "", bossHp: boss?.hp ?? 0, bossMaxHp: boss?.maxHp ?? 0, bossStage: boss?.stage ?? 0, hasSave: this.hasSave, flying: this.player.flying });
  }

  beginNetwork(session: NetworkSession, seed?: number): void {
    this.save(); this.network?.close();
    if (seed !== undefined) { this.world.reset(seed | 0); this.random = new Random((seed | 0) ^ 0x51a3); this.player = playerState(); this.progress = progressState(false); this.inventory = inventoryState(false); this.loadout = [...DEFAULT_LOADOUT]; this.selected = 0; this.enemies.length = 0; this.hour = 7.2; this.placeAtSurface(0); this.camera.x = 0; this.camera.y = this.player.y - 2; }
    this.networkSession = true; this.network = session; this.remoteTarget = null; this.remotePlayer = null;
    session.onFrame = (pose, hour) => { if (!this.remoteTarget) this.remoteTarget = playerState(); Object.assign(this.remoteTarget, pose); if (!session.host) this.hour = modHour(hour); };
    session.onEdit = edit => this.world.set(edit[0], edit[1], edit[2]); session.onTree = id => this.world.removedTrees.add(id); this.ensureChunks(); this.start();
  }
  start(): void { this.started = true; this.paused = false; this.renderer.app.ticker.maxFPS = 120; this.renderer.app.ticker.start(); this.audio.setPaused(false); this.audio.unlock(); this.emitHud(); }
  setPaused(paused: boolean): void {
    if (!this.started || this.player.dead) return; this.paused = paused; this.audio.setPaused(paused);
    if (paused) { this.save(); this.renderer.app.ticker.stop(); } else { this.renderer.app.ticker.maxFPS = 120; this.renderer.app.ticker.start(); } this.emitHud();
  }
  newWorld(seed: number, mode: Mode): void {
    this.network?.close(); this.network = null; this.networkSession = false; this.remoteTarget = null; this.remotePlayer = null;
    this.world.reset(seed | 0); this.random = new Random((seed | 0) ^ 0x51a3); this.mode = mode; this.player = playerState(); this.progress = progressState(mode === "creative"); this.inventory = inventoryState(mode === "creative"); this.loadout = [...DEFAULT_LOADOUT]; this.selected = 0;
    this.enemies.length = 0; for (const shot of this.projectiles) shot.active = false; this.particles.clear();
    this.boss = null; this.mining = 0; this.hour = 7.2; this.placeAtSurface(0); this.camera.x = 0; this.camera.y = this.player.y - 2; this.started = true; this.paused = false; this.hasSave = false; this.saveClock = 0; this.spawnClock = 5;
    this.renderer.app.ticker.maxFPS = 120; this.renderer.app.ticker.start(); try { localStorage.removeItem(SAVE_KEY); } catch {}
    this.ensureChunks(); this.audio.setPaused(false); this.audio.unlock(); this.save(); this.emitHud();
  }
  teleport(): void { if (this.boss) { this.notify("Арена запечатана"); return; } this.placeAtSurface(this.progress.wind ? 12 : 0); this.camera.x = this.player.x; this.camera.y = this.player.y - 2; this.ring(this.player.x, this.player.y - 1, 2, 0xd4c9ec); }
  respawn(): void {
    const x = this.progress.wind ? 12 : 0; this.player = playerState(); this.player.maxHp = 100 + (this.progress.warden ? 20 : 0) + (this.progress.level - 1) * 5; this.player.hp = this.player.maxHp; this.placeAtSurface(x);
    this.enemies.length = 0; for (const shot of this.projectiles) shot.active = false; this.boss = null; if (this.progress.stage === 3) this.progress.stage = 2; if (this.progress.stage === 5) this.progress.stage = 4;
    this.paused = false; this.camera.x = x; this.camera.y = this.player.y - 2; this.progress.shards = Math.max(0, this.progress.shards - 2); this.renderer.app.ticker.maxFPS = 120; this.renderer.app.ticker.start(); this.audio.setPaused(false); this.save(); this.emitHud();
  }
  selectSlot(index: number): void { this.selected = clamp(index, 0, 9); this.emitHud(); }
  equip(tile: Tile): void { if (!PLACEABLE.has(tile)) return; this.loadout[this.selected] = tile; this.save(); this.emitHud(); }
  eat(): void { if (this.inventory.berries <= 0 || this.player.hunger >= 99.5) return; this.inventory.berries--; this.player.hunger = Math.min(100, this.player.hunger + 35); this.hungerDamageClock = 3; this.audio.play("mine"); this.save(); this.emitHud(); }
  avatarData(): string { return this.renderer.avatarData(); }
  setZoom(value: number): void { this.targetZoom = clamp(value, .55, 1.7); }
  zoomBy(delta: number): void { this.setZoom(this.targetZoom + delta); }
  setTouch(control: TouchControl, active: boolean): void {
    if (control === "left") this.touch.left = active; else if (control === "right") this.touch.right = active; else if (control === "run") this.touch.run = active;
    else if (control === "jump") { this.touch.jump = active; if (active) this.pressed.jump = true; } else if (control === "attack" && active) this.pressed.attack = true;
    else if (control === "dash" && active) this.pressed.dash = true; else if (control === "interact" && active) this.pressed.interact = true; else if (control === "place" && active) this.pressed.place = true;
  }
  toggleSound(): void { this.audio.toggle(); this.emitHud(); }
  destroy(): void {
    this.disposed = true; this.network?.close(); this.save(); this.renderer.app.ticker.remove(this.tick); this.renderer.destroy();
    window.removeEventListener("keydown", this.keyDown); window.removeEventListener("keyup", this.keyUp); window.removeEventListener("blur", this.blur); document.removeEventListener("visibilitychange", this.visibility);
    this.canvas.removeEventListener("pointermove", this.pointerMove); this.canvas.removeEventListener("pointerdown", this.pointerDown); this.canvas.removeEventListener("pointerup", this.pointerUp); this.canvas.removeEventListener("pointercancel", this.pointerUp); this.canvas.removeEventListener("wheel", this.wheel); this.canvas.removeEventListener("contextmenu", this.contextMenu);
  }
}
