import type { Motion, Tile } from "./types";
export interface RemotePose {
  x: number; y: number; vx: number; vy: number; facing: -1 | 1; grounded: boolean;
  motion: Motion; previousMotion: Motion; blend: number; attack: number; land: number;
  landForce: number; hurt: number; airTime: number; invulnerable: number; dead: boolean;
}
type Packet = { t: "f"; p: RemotePose; h: number } | { t: "e"; v: [number, number, Tile] } | { t: "r"; id: number };
type Description = { sdp: RTCSessionDescription | null; seed?: number };
const encode = (value: Description): string => {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
};
const decode = (code: string): Description => {
  const binary = atob(code.trim());
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return JSON.parse(new TextDecoder().decode(bytes)) as Description;
};

export class NetworkSession {
  host = false; connected = false;
  onFrame: ((pose: RemotePose, hour: number) => void) | null = null;
  onEdit: ((edit: [number, number, Tile]) => void) | null = null;
  onTree: ((id: number) => void) | null = null;
  onOpen: (() => void) | null = null;
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  constructor(private readonly onStatus: (status: string) => void) {}
  private connection(): RTCPeerConnection {
    if (this.pc) return this.pc;
    this.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    this.pc.onconnectionstatechange = () => {
      const state = this.pc?.connectionState;
      if (state === "failed" || state === "disconnected") { this.connected = false; this.onStatus("Connection lost"); }
      if (state === "failed") this.onStatus("Connection failed — try a different network");
    };
    this.pc.ondatachannel = event => this.bind(event.channel); return this.pc;
  }
  private bind(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => { this.connected = true; this.onStatus("Connected"); this.onOpen?.(); };
    channel.onclose = () => { this.connected = false; this.onStatus("Peer disconnected"); };
    channel.onerror = () => this.onStatus("Data channel error");
    channel.onmessage = event => {
      const packet = JSON.parse(String(event.data)) as Packet;
      if (packet.t === "f") this.onFrame?.(packet.p, packet.h);
      else if (packet.t === "e") this.onEdit?.(packet.v);
      else this.onTree?.(packet.id);
    };
  }
  private async gathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === "complete") return;
    await new Promise<void>(resolve => {
      let timer = 0;
      const done = () => { window.clearTimeout(timer); pc.removeEventListener("icegatheringstatechange", check); resolve(); };
      const check = () => { if (pc.iceGatheringState === "complete") done(); };
      timer = window.setTimeout(done, 5000); pc.addEventListener("icegatheringstatechange", check);
    });
  }
  async createOffer(seed: number): Promise<string> {
    this.host = true; this.onStatus("Creating invitation…");
    const pc = this.connection(); this.bind(pc.createDataChannel("tenebra-world", { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer()); await this.gathered(pc);
    this.onStatus("Invitation ready — waiting for answer"); return encode({ sdp: pc.localDescription, seed });
  }
  async acceptOffer(code: string): Promise<{ answer: string; seed: number }> {
    this.host = false; this.onStatus("Reading invitation…");
    const offer = decode(code); if (!offer.sdp || typeof offer.seed !== "number") throw new Error("Invalid invitation code");
    const pc = this.connection(); await pc.setRemoteDescription(offer.sdp); await pc.setLocalDescription(await pc.createAnswer()); await this.gathered(pc);
    this.onStatus("Answer ready — send it to the host"); return { answer: encode({ sdp: pc.localDescription }), seed: offer.seed };
  }
  async acceptAnswer(code: string): Promise<void> {
    if (!this.host || !this.pc) throw new Error("Create an invitation first");
    const answer = decode(code); if (!answer.sdp) throw new Error("Invalid answer code");
    this.onStatus("Connecting…"); await this.pc.setRemoteDescription(answer.sdp);
  }
  sendFrame(pose: RemotePose, hour: number): void { this.send({ t: "f", p: pose, h: hour }); }
  sendEdit(x: number, y: number, tile: Tile): void { this.send({ t: "e", v: [x, y, tile] }); }
  sendTree(id: number): void { this.send({ t: "r", id }); }
  private send(packet: Packet): void { if (this.connected && this.channel?.readyState === "open") this.channel.send(JSON.stringify(packet)); }
  close(): void { this.channel?.close(); this.pc?.close(); this.channel = null; this.pc = null; this.connected = false; }
}
