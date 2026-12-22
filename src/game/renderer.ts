import { Application, Container, Graphics, Sprite, Texture } from "pixi.js";
import { CharacterRig } from "./character";
import { paintTile, TextureLibrary } from "./textures";
import { CHUNK, TILE, Tile } from "./types";
import type { Enemy, Particle, Player, Progress, Projectile, TreeData } from "./types";
import { biomeAt, chunkKey, clamp, hash, lerp, mod, STRUCTURES, World } from "./world";

export interface Camera { x: number; y: number; zoom: number; shakeX: number; shakeY: number }
export interface RenderModel {
  world: World; player: Player; remotePlayer: Player | null; enemies: Enemy[]; projectiles: Projectile[]; particles: Particle[];
  progress: Progress; camera: Camera; hour: number; time: number; dt: number; alpha: number;
  pointerX: number; pointerY: number; mining: number; canPlace: boolean;
}

interface ChunkView { sprite: Sprite; texture: Texture; canvas: HTMLCanvasElement; revision: number; used: number }
interface TreeView { root: Container; trunk: Sprite; crown: Container; leaves: Sprite[]; id: number; phase: number; used: number }

const mixColor = (a: number, b: number, t: number): number => {
  const ar = a >> 16, ag = a >> 8 & 255, ab = a & 255, br = b >> 16, bg = b >> 8 & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
};

export class PixiRenderer {
  readonly textures = new TextureLibrary();
  readonly character: CharacterRig;
  private remoteCharacter: CharacterRig | null = null;
  width = 1;
  height = 1;
  private readonly background = new Container();
  private readonly worldRoot = new Container();
  private readonly terrain = new Container();
  private readonly trees = new Container();
  private readonly structures = new Container();
  private readonly enemies = new Container();
  private readonly projectiles = new Container();
  private readonly particles = new Container();
  private readonly telegraphs = new Graphics();
  private readonly target = new Graphics();
  private readonly skies: Sprite[] = [];
  private readonly stars: Sprite[] = [];
  private readonly mountains: Sprite[] = [];
  private readonly clouds: Sprite[] = [];
  private readonly sun: Sprite;
  private readonly moon: Sprite;
  private readonly chunks = new Map<number, ChunkView>();
  private readonly treeViews = new Map<number, TreeView>();
  private readonly enemyViews = new Map<number, Sprite>();
  private readonly structureViews: Sprite[] = [];
  private readonly projectileViews: Sprite[] = [];
  private readonly particleViews: Sprite[] = [];
  private frame = 0;
  private treeClock = 0;
  private skyClock = 0;
  private windClock = 0;
  private skyX = Infinity;
  private skyY = Infinity;
  private lastTint = 0xffffff;
  private lastWorld: World | null = null;
  private lastSeed: number | null = null;
  private lastGeneration = -1;

  private constructor(readonly app: Application) {
    this.app.stage.addChild(this.background, this.worldRoot);
    for (const texture of this.textures.skies) {
      const sky = new Sprite(texture); sky.alpha = 0; this.background.addChild(sky); this.skies.push(sky);
    }
    this.skies[0].alpha = 1;
    for (let i = 0; i < 72; i++) {
      const star = new Sprite(this.textures.mote);
      star.anchor.set(.5); star.width = star.height = 1.5 + hash(i, 1, 92) * 3;
      star.alpha = 0; this.background.addChild(star); this.stars.push(star);
    }
    this.sun = new Sprite(this.textures.sun); this.moon = new Sprite(this.textures.moon);
    this.sun.anchor.set(.5); this.moon.anchor.set(.5); this.background.addChild(this.sun, this.moon);
    for (let i = 0; i < 3; i++) {
      const mountain = new Sprite(this.textures.mountains[i]); mountain.anchor.set(0, 1);
      this.background.addChild(mountain); this.mountains.push(mountain);
    }
    for (let i = 0; i < 7; i++) {
      const cloud = new Sprite(this.textures.clouds[i % 3]); cloud.anchor.set(.5);
      this.background.addChild(cloud); this.clouds.push(cloud);
    }
    this.worldRoot.addChild(this.trees, this.structures, this.terrain, this.telegraphs, this.enemies, this.projectiles, this.particles, this.target);
    this.character = new CharacterRig(this.textures.character);
    this.worldRoot.addChild(this.character.view);
    for (const structure of STRUCTURES) {
      const view = new Sprite(this.textures.structures[structure.kind]);
      view.anchor.set(.5, 1);
      const gate = structure.kind === "warden" || structure.kind === "oracle";
      view.width = gate ? 150 : 82; view.height = gate ? 183 : 112;
      this.structures.addChild(view); this.structureViews.push(view);
    }
    for (let i = 0; i < 120; i++) {
      const view = new Sprite(this.textures.orb); view.anchor.set(.5); view.visible = false;
      this.projectiles.addChild(view); this.projectileViews.push(view);
    }
    for (let i = 0; i < 300; i++) {
      const view = new Sprite(this.textures.mote); view.anchor.set(.5); view.visible = false;
      this.particles.addChild(view); this.particleViews.push(view);
    }
  }

  static async create(canvas: HTMLCanvasElement): Promise<PixiRenderer> {
    const app = new Application();
    await app.init({
      canvas, resizeTo: window, preference: "webgl", powerPreference: "high-performance",
      resolution: Math.min(window.devicePixelRatio || 1, 1.6), autoDensity: true,
      antialias: false, backgroundColor: 0x111522, clearBeforeRender: true,
    });
    app.stage.eventMode = "none";
    app.ticker.maxFPS = 60;
    return new PixiRenderer(app);
  }

  private bakeChunk(view: ChunkView, world: World, cx: number, cy: number): void {
    const resolution = 32 / TILE;
    const ctx = view.canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, view.canvas.width, view.canvas.height);
    ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
    const chunk = world.getChunk(cx, cy);
    for (let y = 0; y < CHUNK; y++) for (let x = 0; x < CHUNK; x++) {
      const tile = chunk.tiles[y * CHUNK + x] as Tile;
      if (tile !== Tile.Air) paintTile(ctx, tile, x * TILE, y * TILE, TILE, Math.floor(hash(cx * CHUNK + x, cy * CHUNK + y, 92) * 4), biomeAt(cx * CHUNK + x));
    }
    view.texture.source.update(); view.revision = chunk.revision;
  }

  private syncChunks(model: RenderModel, minCX: number, maxCX: number, minCY: number, maxCY: number): void {
    this.frame++;
    for (const view of this.chunks.values()) view.sprite.visible = false;
    for (let cy = minCY; cy <= maxCY; cy++) for (let cx = minCX; cx <= maxCX; cx++) {
      const key = chunkKey(cx, cy), chunk = model.world.getChunk(cx, cy);
      let view = this.chunks.get(key);
      if (!view) {
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = CHUNK * 32;
        const texture = Texture.from(canvas), sprite = new Sprite(texture);
        sprite.position.set(cx * CHUNK * TILE, cy * CHUNK * TILE); sprite.width = sprite.height = CHUNK * TILE;
        this.terrain.addChild(sprite);
        view = { sprite, texture, canvas, revision: 0, used: this.frame };
        this.chunks.set(key, view);
      }
      view.sprite.visible = true; view.used = this.frame;
      if (view.revision !== chunk.revision) this.bakeChunk(view, model.world, cx, cy);
      view.sprite.tint = this.lastTint;
    }
    if (this.chunks.size > 36) {
      const candidates = [...this.chunks.entries()].filter(([, view]) => !view.sprite.visible).sort((a, b) => a[1].used - b[1].used);
      while (this.chunks.size > 30 && candidates.length) {
        const [key, view] = candidates.shift()!;
        view.sprite.destroy(); view.texture.destroy(true); this.chunks.delete(key);
      }
    }
  }

  private createTree(data: TreeData): TreeView {
    const root = new Container(), crown = new Container();
    root.position.set(data.x * TILE, data.y * TILE); root.addChild(crown);
    const index = data.biome * 4 + data.variant;
    const trunk = new Sprite(this.textures.trunks[index]); trunk.anchor.set(.5, 1);
    trunk.height = data.height * TILE; trunk.width = trunk.height * .52;
    root.addChild(trunk); root.addChild(crown);
    crown.position.set(0, -data.height * TILE + 45);
    const leaves: Sprite[] = [];
    const positions = [[-42, -4], [43, -14], [0, -62]];
    for (let i = 0; i < 3; i++) {
      const leaf = new Sprite(this.textures.crowns[index * 3 + i]); leaf.anchor.set(.5);
      leaf.width = 135 + (i === 2 ? 15 : 0); leaf.height = 105;
      leaf.position.set(positions[i][0], positions[i][1]); crown.addChild(leaf); leaves.push(leaf);
    }
    this.trees.addChild(root);
    return { root, trunk, crown, leaves, id: data.id, phase: hash(data.id, 7, 88) * Math.PI * 2, used: this.frame };
  }

  private syncTrees(model: RenderModel, minX: number, maxX: number): void {
    for (const view of this.treeViews.values()) view.root.visible = false;
    const data = model.world.trees(minX, maxX);
    for (const tree of data) {
      let view = this.treeViews.get(tree.id);
      if (!view) { view = this.createTree(tree); this.treeViews.set(tree.id, view); }
      view.root.visible = true; view.used = this.frame;
      view.trunk.tint = this.lastTint;
      for (const leaf of view.leaves) leaf.tint = this.lastTint;
    }
    if (this.treeViews.size > 45) for (const [id, view] of this.treeViews) {
      if (this.treeViews.size <= 35) break;
      if (!view.root.visible) { view.root.destroy({ children: true }); this.treeViews.delete(id); }
    }
  }

  private syncStructures(model: RenderModel): void {
    for (let i = 0; i < STRUCTURES.length; i++) {
      const data = STRUCTURES[i], view = this.structureViews[i];
      view.position.set(data.x * TILE, model.world.surface(data.x) * TILE);
      view.tint = this.lastTint;
      const active = data.kind === "wind" ? model.progress.wind : data.kind === "step" ? model.progress.step : data.kind === "warden" ? model.progress.warden : model.progress.oracle;
      view.alpha = active ? .72 : .92 + Math.sin(model.time * 1.8 + i) * .06;
    }
  }

  private syncEnemies(model: RenderModel): void {
    for (const view of this.enemyViews.values()) view.visible = false;
    for (const enemy of model.enemies) {
      let view = this.enemyViews.get(enemy.id);
      if (!view) {
        view = new Sprite(this.textures.enemies[enemy.kind]); view.anchor.set(.5, 1);
        this.enemies.addChild(view); this.enemyViews.set(enemy.id, view);
      }
      view.visible = true;
      const boss = enemy.kind === "warden" || enemy.kind === "oracle";
      const size = boss ? 220 : enemy.kind === "moth" ? 118 : 96;
      const flap = enemy.kind === "moth" ? 1 + Math.sin(enemy.age * 18) * .08 : 1;
      const squash = enemy.kind === "slime" && enemy.grounded ? 1 + Math.sin(enemy.age * 5) * .045 : flap;
      view.width = size; view.height = size * (boss ? 1.08 : 1) * squash;
      view.scale.x = Math.abs(view.scale.x) * enemy.facing;
      view.position.set(lerp(enemy.oldX, enemy.x, model.alpha) * TILE, lerp(enemy.oldY, enemy.y, model.alpha) * TILE);
      view.rotation = enemy.state === "dive" ? Math.atan2(enemy.vy, enemy.vx) * .25 : 0;
      view.alpha = enemy.dead ? clamp(enemy.death / .65, 0, 1) : 1;
      view.tint = enemy.hurt > 0 ? 0xffd4df : enemy.stage === 3 ? mixColor(this.lastTint, 0xffc0d4, .25) : this.lastTint;
    }
    if (this.enemyViews.size > 30) for (const [id, view] of this.enemyViews) if (!view.visible) { view.destroy(); this.enemyViews.delete(id); }
  }

  private syncTelegraphs(model: RenderModel): void {
    const g = this.telegraphs; g.clear();
    for (const enemy of model.enemies) {
      if (enemy.state !== "telegraph" && enemy.state !== "rain") continue;
      const x = enemy.x * TILE, y = enemy.y * TILE, pulse = .65 + Math.sin(model.time * 14) * .2;
      if (enemy.attack === 1) {
        const tx = (enemy.kind === "moth" || enemy.kind === "oracle" ? enemy.targetX : enemy.x + enemy.facing * 8) * TILE;
        const ty = (enemy.kind === "moth" ? enemy.targetY : enemy.kind === "oracle" ? enemy.targetY - .8 : enemy.y - .6) * TILE;
        g.moveTo(x, y - enemy.h * TILE * .55).lineTo(tx, ty).stroke({ color: 0xefb4d2, width: 2, alpha: pulse });
        g.circle(tx, ty, 13 + pulse * 5).stroke({ color: 0xefb4d2, width: 2, alpha: pulse });
      } else if (enemy.attack === 3 || enemy.state === "rain") {
        const radius = (enemy.kind === "oracle" ? 3 + enemy.stage * .7 : 2.1) * TILE;
        g.ellipse(enemy.targetX * TILE, enemy.targetY * TILE, radius, radius * .24).fill({ color: 0xd78cb9, alpha: .07 }).stroke({ color: 0xefb4d2, width: 2, alpha: pulse });
      } else {
        g.circle(x, y - enemy.h * TILE * .55, 36 + pulse * 8).stroke({ color: 0xdab9e6, width: 2, alpha: pulse });
      }
    }
    for (const enemy of model.enemies) {
      if (enemy.kind === "warden" || enemy.kind === "oracle" || enemy.hurt <= 0 || enemy.dead) continue;
      const width = 40, x = enemy.x * TILE - width / 2, y = (enemy.y - enemy.h) * TILE - 12;
      g.rect(x, y, width, 3).fill({ color: 0x171620, alpha: .7 });
      g.rect(x, y, width * clamp(enemy.hp / enemy.maxHp, 0, 1), 3).fill({ color: 0xc8b1d4, alpha: .9 });
    }
  }

  private syncProjectiles(model: RenderModel): void {
    for (let i = 0; i < this.projectileViews.length; i++) {
      const view = this.projectileViews[i], data = model.projectiles[i];
      view.visible = data.active;
      if (!data.active) continue;
      view.texture = data.kind === "shard" ? this.textures.shard : this.textures.orb;
      view.position.set(lerp(data.oldX, data.x, model.alpha) * TILE, lerp(data.oldY, data.y, model.alpha) * TILE);
      const size = data.radius * TILE * (data.kind === "orb" || data.kind === "seed" ? 3 : 1.5);
      view.width = data.kind === "wave" ? size * 2.5 : size; view.height = data.kind === "shard" ? size * 2 : data.kind === "wave" ? size * .6 : size;
      view.rotation = data.kind === "shard" ? Math.atan2(data.vy, data.vx) - Math.PI / 2 : data.rotation;
      view.tint = data.kind === "seed" ? 0xb5d39e : 0xffffff;
    }
  }

  private syncParticles(model: RenderModel): void {
    const rings = this.target;
    for (let i = 0; i < this.particleViews.length; i++) {
      const view = this.particleViews[i], data = model.particles[i];
      if (data.active && data.kind === "ring") {
        const t = clamp(data.life / data.maxLife, 0, 1);
        rings.circle(data.x * TILE, data.y * TILE, data.size * TILE * (1 - t + .15)).stroke({ color: data.color, width: 1.5, alpha: t * .65 });
      }
      view.visible = data.active && data.kind !== "ring";
      if (!view.visible) continue;
      const t = clamp(data.life / data.maxLife, 0, 1);
      view.position.set(lerp(data.oldX, data.x, model.alpha) * TILE, lerp(data.oldY, data.y, model.alpha) * TILE);
      const size = Math.max(2, data.size * TILE * (data.kind === "dust" ? 2.2 : 1.5));
      view.width = data.kind === "leaf" ? size * 1.7 : size; view.height = data.kind === "leaf" ? size * .65 : size;
      view.rotation = data.kind === "leaf" ? data.life * 5 : 0;
      view.alpha = data.kind === "dust" ? t * .42 : Math.min(1, t * 1.5); view.tint = data.color;
    }

  }

  private syncTarget(model: RenderModel): void {
    const g = this.target;
    if (model.pointerX < -1000) return;
    const x = Math.floor(model.pointerX) * TILE, y = Math.floor(model.pointerY) * TILE;
    g.rect(x + 2, y + 2, TILE - 4, TILE - 4).stroke({ color: model.canPlace ? 0xcbd9cf : 0xe0d2e9, width: 1.2, alpha: model.mining > 0 ? .9 : .38 });
    if (model.mining > 0) {
      g.rect(x, y + TILE + 3, TILE, 3).fill({ color: 0x171620, alpha: .7 });
      g.rect(x, y + TILE + 3, TILE * clamp(model.mining, 0, 1), 3).fill({ color: 0xd9c4e8, alpha: .9 });
      for (let i = 0; i < Math.ceil(model.mining * 5); i++) {
        const angle = i * 2.3;
        g.moveTo(x + TILE / 2, y + TILE / 2).lineTo(x + TILE / 2 + Math.cos(angle) * 15, y + TILE / 2 + Math.sin(angle) * 15).stroke({ color: 0xeadcf2, width: 1, alpha: .65 });
      }
    }
  }

  private updateSky(model: RenderModel): void {
    const hours = this.textures.skyHours;
    let index = 0;
    while (index < hours.length - 2 && model.hour > hours[index + 1]) index++;
    const blend = clamp((model.hour - hours[index]) / (hours[index + 1] - hours[index]), 0, 1);
    for (const sky of this.skies) sky.alpha = 0;
    this.skies[index].alpha = 1 - blend; this.skies[index + 1].alpha = blend;
    const sunAngle = (model.hour - 6) / 24 * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle), night = clamp((.2 - sunHeight) * 1.45, 0, 1);
    this.sun.position.set(this.width * (.5 - Math.cos(sunAngle) * .45), this.height * (.76 - sunHeight * .62));
    this.moon.position.set(this.width * (.5 + Math.cos(sunAngle) * .45), this.height * (.76 + sunHeight * .62));
    this.sun.width = this.sun.height = this.moon.width = this.moon.height = Math.min(this.width, this.height) * .16;
    this.sun.alpha = clamp(sunHeight + .3, 0, .85); this.moon.alpha = night * .85;
    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      star.position.set(mod(hash(i, 2, 93) * this.width - model.camera.x * (1 + i % 3), this.width), hash(i, 3, 94) * this.height * .65);
      star.alpha = night * (.25 + (Math.sin(model.time * 1.4 + i) + 1) * .22);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const cloud = this.clouds[i];
      cloud.width = 250 + i % 3 * 60; cloud.height = 105 + i % 3 * 20;
      cloud.position.set(mod(i * 271 + model.time * (2 + i % 2) - model.camera.x * (1.2 + i * .1), this.width + 400) - 200, 65 + i % 4 * 72);
      cloud.alpha = .35 + (1 - night) * .25;
    }
    const depth = Math.max(0, model.camera.y - model.world.surface(Math.floor(model.camera.x)));
    for (let i = 0; i < this.mountains.length; i++) {
      const mountain = this.mountains[i]; mountain.visible = depth < 8;
      mountain.width = this.width * 1.35; mountain.height = this.height * (.35 + i * .05);
      mountain.position.set(-this.width * .15 - mod(model.camera.x * (1.4 + i), this.width * .08), this.height * (.79 + i * .08) - model.camera.y * (1 + i * .4));
      mountain.alpha = 1 - night * .25;
    }
    const daylight = clamp(sunHeight * .65 + .45, 0, 1);
    let tint = mixColor(0x7782aa, 0xffffff, daylight);
    if (model.hour > 16 && model.hour < 20) tint = mixColor(tint, 0xffd3bd, .16);
    if (model.hour > 5 && model.hour < 8) tint = mixColor(tint, 0xffe5d5, .12);
    if (depth > 4) tint = mixColor(tint, 0x535a70, clamp((depth - 4) / 20, 0, .72));
    this.lastTint = tint;
    this.character.setTint(mixColor(tint, 0xffffff, .28));
    this.remoteCharacter?.setTint(mixColor(tint, 0xc9b8e8, .2));
  }

  private resize(): void {
    const width = this.app.screen.width, height = this.app.screen.height;
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    for (const sky of this.skies) { sky.width = width; sky.height = height; }
  }

  render(model: RenderModel): void {
    this.resize();
    if (this.lastWorld !== model.world || this.lastSeed !== model.world.seed || this.lastGeneration !== model.world.generation) {
      for (const view of this.chunks.values()) { view.sprite.destroy(); view.texture.destroy(true); }
      for (const view of this.treeViews.values()) view.root.destroy({ children: true });
      this.chunks.clear(); this.treeViews.clear();
      this.lastWorld = model.world; this.lastSeed = model.world.seed; this.lastGeneration = model.world.generation; this.treeClock = 0;
    }
    const { camera } = model, zoom = camera.zoom;
    this.skyClock -= model.dt;
    if (this.skyClock <= 0 || Math.abs(camera.x - this.skyX) > .08 || Math.abs(camera.y - this.skyY) > .08) {
      this.updateSky(model); this.skyClock = 1 / 30; this.skyX = camera.x; this.skyY = camera.y;
    }
    this.worldRoot.scale.set(zoom);
    this.worldRoot.position.set(this.width * .5 - camera.x * TILE * zoom + camera.shakeX, this.height * .54 - camera.y * TILE * zoom + camera.shakeY);
    const rx = this.width / (TILE * zoom) * .55 + 2, ry = this.height / (TILE * zoom) * .6 + 2;
    this.syncChunks(model, Math.floor((camera.x - rx) / CHUNK), Math.floor((camera.x + rx) / CHUNK), Math.floor((camera.y - ry) / CHUNK), Math.floor((camera.y + ry) / CHUNK));
    this.treeClock -= model.dt;
    if (this.treeClock <= 0) { this.syncTrees(model, camera.x - rx - 5, camera.x + rx + 5); this.treeClock = .2; }
    this.windClock -= model.dt;
    if (this.windClock <= 0) {
      this.windClock = 1 / 60;
      for (const view of this.treeViews.values()) if (view.root.visible) {
        const wind = Math.sin(model.time * 1.25 + view.phase) * .018 + Math.sin(model.time * 2.7 + view.phase) * .005;
        view.crown.rotation = wind; view.crown.skew.x = wind * .8;
        for (let i = 0; i < view.leaves.length; i++) view.leaves[i].rotation = Math.sin(model.time * (1.6 + i * .2) + view.phase + i) * .018;
      }
    }
    this.syncStructures(model); this.syncEnemies(model); this.syncTelegraphs(model); this.syncProjectiles(model);
    this.target.clear(); this.syncParticles(model); this.syncTarget(model);
    const remote = model.remotePlayer;
    if (remote && !this.remoteCharacter) {
      this.remoteCharacter = new CharacterRig(this.textures.character);
      this.remoteCharacter.setTint(this.lastTint);
      this.worldRoot.addChildAt(this.remoteCharacter.view, this.worldRoot.getChildIndex(this.character.view));
    }
    const remoteRig = this.remoteCharacter;
    if (remoteRig) {
      remoteRig.view.visible = Boolean(remote && !remote.dead);
      if (remote && !remote.dead) {
        remoteRig.view.position.set(lerp(remote.oldX, remote.x, model.alpha) * TILE, lerp(remote.oldY, remote.y, model.alpha) * TILE);
        remoteRig.view.scale.set((TILE / 100) * remote.facing, TILE / 100);
        remoteRig.update(remote, model.dt, model.time + .7);
      }
    }
    this.character.view.position.set(lerp(model.player.oldX, model.player.x, model.alpha) * TILE, lerp(model.player.oldY, model.player.y, model.alpha) * TILE);
    const scale = TILE / 100;
    this.character.view.scale.set(scale * model.player.facing, scale);
    this.character.update(model.player, model.dt, model.time);
    this.character.view.visible = !model.player.dead;
  }

  avatarData(): string {
    const source = this.textures.character.head.source as unknown as { resource?: unknown };
    return source.resource instanceof HTMLCanvasElement ? source.resource.toDataURL("image/png") : "";
  }

  destroy(): void {
    for (const view of this.chunks.values()) view.texture.destroy(true);
    this.chunks.clear();
    this.app.destroy({ removeView: false }, { children: true, texture: false, textureSource: false });
  }
}
