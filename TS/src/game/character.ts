import { Container, Sprite } from "pixi.js";
import type { Texture } from "pixi.js";
import type { CharacterTextures } from "./textures";
import type { Motion, Player } from "./types";
import { clamp, lerp } from "./world";

interface LegPose { x: number; y: number; bend: number; boot: number }
const ease = (t: number) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
function sprite(texture: Texture, parent: Container, width: number, height: number, ax = .5, ay = .5): Sprite {
  const part = new Sprite(texture); part.anchor.set(ax, ay); part.width = width; part.height = height; parent.addChild(part); return part;
}
export class CharacterRig {
  readonly view = new Container();
  private readonly root = new Container(); private readonly back = new Container(); private readonly body = new Container(); private readonly front = new Container();
  private readonly sprites: Sprite[] = []; private readonly hairBack: Sprite; private readonly strands: Sprite[] = []; private readonly ears: Sprite[] = [];
  private readonly head: Sprite; private readonly torso: Sprite; private readonly arms: Sprite[] = []; private readonly thighs: Sprite[] = []; private readonly boots: Sprite[] = [];
  private readonly sword: Sprite; private readonly shadow: Sprite;
  private readonly poseA: LegPose = { x: 0, y: 0, bend: 1, boot: 0 }; private readonly poseB: LegPose = { x: 0, y: 0, bend: 1, boot: 0 };
  private readonly springOut = new Float64Array(2);
  private phase = 0; private ear = 0; private earVelocity = 0; private hair = 0; private hairVelocity = 0;
  private lean = 0; private leanVelocity = 0; private headTilt = 0; private headVelocity = 0; private lastTint = 0xffffff;
  constructor(private readonly textures: CharacterTextures) {
    this.view.addChild(this.back, this.root, this.front); this.root.addChild(this.body);
    this.shadow = sprite(textures.shadow, this.view, 84, 20); this.shadow.position.set(0, 3);
    this.hairBack = sprite(textures.hairBack, this.back, 116, 130, .5, 0); this.hairBack.position.set(0, -139);
    for (let i = 0; i < 3; i++) { const strand = sprite(textures.strand, this.back, 15, 63, .5, 0); strand.position.set(-37 + i * 36, -116 + i % 2 * 7); this.strands.push(strand); }
    for (let i = 0; i < 2; i++) { const ear = sprite(textures.ear, this.back, 30, 69, .5, 1); ear.position.set(i === 0 ? -16 : 15, -124); this.ears.push(ear); }
    for (let i = 0; i < 2; i++) { const thigh = sprite(textures.thigh, this.body, 10, 19, .5, 0), boot = sprite(textures.boot, this.body, 17, 26, .5, 0); this.thighs.push(thigh); this.boots.push(boot); }
    const rearArm = sprite(textures.arm, this.body, 14, 43, .5, 0); rearArm.alpha = .82; this.arms.push(rearArm);
    this.torso = sprite(textures.torso, this.body, 67, 71); this.torso.position.set(0, -56);
    this.head = sprite(textures.head, this.body, 112, 108); this.head.position.set(0, -94);
    const frontArm = sprite(textures.arm, this.front, 14, 43, .5, 0); this.arms.push(frontArm);
    this.sword = sprite(textures.sword, this.front, 82, 20, 0, .5); this.sword.visible = false;
    this.view.addChildAt(this.shadow, 0); this.collectSprites(this.view);
  }
  private collectSprites(container: Container): void { for (const child of container.children) { if (child instanceof Sprite) this.sprites.push(child); else if (child instanceof Container) this.collectSprites(child); } }
  setTint(color: number): void { if (color === this.lastTint) return; this.lastTint = color; for (const part of this.sprites) if (part !== this.shadow) part.tint = color; }
  private computePose(motion: Motion, side: number, out: LegPose): void {
    const running = motion === "run", moving = running || motion === "walk", phase = this.phase + side * Math.PI;
    out.x = side === 0 ? -7 : 7; out.y = -2; out.bend = side === 0 ? 1 : -1; out.boot = 0;
    if (moving) { const stride = running ? 16 : 10, lift = running ? 10 : 5.5; out.x = Math.sin(phase) * stride; out.y = -2 - Math.max(0, Math.cos(phase)) * lift; out.bend = Math.cos(phase) > 0 ? 1 : -1; out.boot = Math.sin(phase + .65) * (running ? .25 : .14); }
    else if (motion === "rise") { out.x = side === 0 ? -11 : 12; out.y = side === 0 ? -15 : -7; out.boot = side === 0 ? -.2 : .25; }
    else if (motion === "fall") { out.x = side === 0 ? -8 : 9; out.y = side === 0 ? -2 : -9; out.boot = .12; }
    else if (motion === "dash") { out.x = side === 0 ? -17 : -7; out.y = side === 0 ? -11 : -3; out.boot = -.3; }
    else if (motion === "land") { out.x = side === 0 ? -11 : 11; out.y = -1; out.bend = side === 0 ? 1 : -1; }
  }
  private solveLeg(side: number, player: Player): void {
    this.computePose(player.previousMotion, side, this.poseA); this.computePose(player.motion, side, this.poseB);
    const t = ease(player.blend), footX = lerp(this.poseA.x, this.poseB.x, t), footY = lerp(this.poseA.y, this.poseB.y, t), hipX = side === 0 ? -8 : 8, hipY = -35, upper = 19, lower = 25;
    const dx = footX - hipX, dy = footY - 5 - hipY, raw = Math.sqrt(dx * dx + dy * dy) || 1, distance = clamp(raw, 3, upper + lower - .01), ux = dx / raw, uy = dy / raw;
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance), height = Math.sqrt(Math.max(0, upper * upper - along * along)), bend = lerp(this.poseA.bend, this.poseB.bend, t);
    const kneeX = hipX + ux * along - uy * height * bend, kneeY = hipY + uy * along + ux * height * bend, thigh = this.thighs[side], boot = this.boots[side];
    thigh.position.set(hipX, hipY); thigh.height = Math.sqrt((kneeX - hipX) * (kneeX - hipX) + (kneeY - hipY) * (kneeY - hipY)) + 2; thigh.rotation = Math.atan2(kneeY - hipY, kneeX - hipX) - Math.PI / 2;
    boot.position.set(kneeX, kneeY); boot.height = Math.sqrt((footX - kneeX) * (footX - kneeX) + (footY - 5 - kneeY) * (footY - 5 - kneeY)) + 7; boot.rotation = Math.atan2(footY - 5 - kneeY, footX - kneeX) - Math.PI / 2 + lerp(this.poseA.boot, this.poseB.boot, t) * .25;
  }
  private armAngle(motion: Motion, front: boolean): number {
    const running = motion === "run", moving = running || motion === "walk", swing = moving ? Math.sin(this.phase + (front ? 0 : Math.PI)) * (running ? .9 : .5) : 0;
    let angle = front ? -.12 + swing : .12 + swing;
    if (motion === "rise") angle = front ? -1.3 : .85; else if (motion === "fall") angle = front ? -.62 : .7; else if (motion === "dash") angle = front ? 1.35 : 1.5; else if (motion === "land") angle = front ? .42 : -.3; else if (motion === "hurt") angle = front ? -.8 : -.55;
    return angle;
  }
  private updateArm(index: number, player: Player): void {
    const front = index === 1, side = front ? 1 : -1;
    let current = this.armAngle(player.motion, front), previous = this.armAngle(player.previousMotion, front);
    if (front && player.motion === "strike") current = -2.05 + (1 - player.attack / .32) * 3.15; if (front && player.previousMotion === "strike") previous = 1.1;
    const angle = lerp(previous, current, ease(player.blend)), shoulderX = front ? 17 : -16, shoulderY = -72, length = 42, handX = shoulderX + Math.sin(angle) * length * side, handY = shoulderY + Math.cos(angle) * length, arm = this.arms[index];
    arm.position.set(shoulderX, shoulderY); arm.rotation = -angle * side;
    if (front) { this.sword.position.set(handX, handY + 8); this.sword.rotation = -angle - .12; this.sword.visible = player.motion === "strike" || player.previousMotion === "strike" && player.blend < .6; }
  }
  private spring(value: number, velocity: number, target: number, stiffness: number, damping: number, dt: number): void {
    velocity += (target - value) * stiffness * dt; velocity *= Math.exp(-damping * dt); value += velocity * dt;
    this.springOut[0] = value; this.springOut[1] = velocity;
  }
  update(player: Player, dt: number, time: number): void {
    dt = Math.min(dt, .04); const running = player.motion === "run" || player.previousMotion === "run", moving = running || player.motion === "walk" || player.previousMotion === "walk";
    this.phase += dt * (moving ? running ? 14 : 9 : 2) * Math.max(.3, Math.min(1.4, Math.abs(player.vx) / 3));
    const speed = clamp(player.vx / 8, -1, 1), air = player.grounded ? 0 : 1;
    this.spring(this.ear, this.earVelocity, -speed * .24 + Math.sin(time * 1.7) * .025, 65, 9, dt); this.ear = this.springOut[0]; this.earVelocity = this.springOut[1];
    this.spring(this.hair, this.hairVelocity, -speed * .32 + air * .08, 48, 8, dt); this.hair = this.springOut[0]; this.hairVelocity = this.springOut[1];
    this.spring(this.lean, this.leanVelocity, player.motion === "dash" ? -.3 : speed * .12, 85, 12, dt); this.lean = this.springOut[0]; this.leanVelocity = this.springOut[1];
    this.spring(this.headTilt, this.headVelocity, -this.lean * .5 + (player.motion === "hurt" ? -.15 : 0), 75, 11, dt); this.headTilt = this.springOut[0]; this.headVelocity = this.springOut[1];
    this.body.rotation = this.lean; this.head.rotation = this.headTilt; this.hairBack.rotation = this.hair;
    for (let i = 0; i < this.ears.length; i++) this.ears[i].rotation = this.ear + Math.sin(time * 2 + i) * .018;
    for (let i = 0; i < this.strands.length; i++) this.strands[i].rotation = this.hair * (1.1 + i * .12) + Math.sin(time * 2.2 + i) * .02;
    this.head.texture = time % 4.7 > 4.53 ? this.textures.blink : this.textures.head;
    this.solveLeg(0, player); this.solveLeg(1, player); this.updateArm(0, player); this.updateArm(1, player);
    this.torso.scale.y = 1 + Math.sin(time * 2.1) * (moving ? .003 : .012); this.shadow.alpha = player.grounded ? .8 : clamp(1 - player.airTime * .6, .15, .7);
    this.shadow.scale.x = player.grounded ? 1 : .75; this.view.alpha = player.invulnerable > 0 && Math.floor(time * 22) % 2 ? .55 : 1;
    if (player.motion === "land") this.body.scale.y = 1 - clamp(player.landForce, 0, 1) * .08; else this.body.scale.y = 1;
    this.root.position.y = Math.sin(this.phase * 2) * (moving ? 1.2 : 0);
  }
}
