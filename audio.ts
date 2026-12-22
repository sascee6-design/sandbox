export type SoundName = "jump" | "airJump" | "land" | "step" | "dash" | "slash" | "hit" | "hurt" | "mine" | "crystal" | "unlock" | "boss" | "death";

export class AudioEngine {
  enabled = true;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicClock = 0;
  private musicStep = 0;

  unlock(): void {
    if (!this.enabled) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = .18;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume();
  }

  toggle(): void {
    this.enabled = !this.enabled;
    if (this.enabled) this.unlock();
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.enabled ? .18 : 0, this.context.currentTime, .03);
  }

  setPaused(paused: boolean): void {
    if (this.context && this.master) this.master.gain.setTargetAtTime(paused || !this.enabled ? 0 : .18, this.context.currentTime, .025);
  }

  private tone(frequency: number, duration: number, volume: number, type: OscillatorType = "sine", slide = 1): void {
    if (!this.enabled || !this.context || !this.master) return;
    const now = this.context.currentTime, oscillator = this.context.createOscillator(), gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, frequency * slide), now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + Math.min(.018, duration * .2));
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain); gain.connect(this.master);
    oscillator.start(now); oscillator.stop(now + duration + .02);
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    this.unlock();
    if (name === "jump") this.tone(250, .16, .13, "sine", 1.8);
    else if (name === "airJump") { this.tone(410, .22, .11, "sine", 1.65); this.tone(615, .2, .05, "triangle", 1.2); }
    else if (name === "land" || name === "step") this.tone(name === "land" ? 90 : 115, name === "land" ? .11 : .045, name === "land" ? .12 : .025, "triangle", .7);
    else if (name === "dash") this.tone(170, .18, .1, "sawtooth", 2.4);
    else if (name === "slash") this.tone(520, .1, .07, "sawtooth", .32);
    else if (name === "hit") this.tone(125, .09, .11, "square", .55);
    else if (name === "hurt") this.tone(185, .24, .11, "sawtooth", .48);
    else if (name === "mine") this.tone(145, .065, .06, "triangle", .72);
    else if (name === "crystal") { this.tone(660, .32, .08, "sine", 1.5); this.tone(990, .4, .04, "sine", 1.2); }
    else if (name === "unlock") { this.tone(330, .55, .08, "sine", 2); this.tone(495, .65, .06, "sine", 1.5); }
    else if (name === "boss") this.tone(72, .9, .17, "sawtooth", .55);
    else if (name === "death") this.tone(210, 1.1, .1, "sine", .25);
  }

  update(dt: number, active: boolean, hour: number): void {
    if (!active || !this.enabled || !this.context) return;
    this.musicClock -= dt;
    if (this.musicClock > 0) return;
    const day = [220, 277.18, 329.63, 415.3, 329.63, 277.18, 246.94, 329.63];
    const night = [196, 233.08, 293.66, 349.23, 293.66, 261.63, 233.08, 220];
    const notes = hour > 6 && hour < 19 ? day : night;
    const note = notes[this.musicStep++ % notes.length];
    this.tone(note, 2.7, .017, "sine", 1.002);
    if (this.musicStep % 4 === 0) this.tone(note / 2, 3.4, .012, "triangle", .998);
    this.musicClock = 1.45;
  }
}
