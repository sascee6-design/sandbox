import { useEffect, useRef, useState } from "react";
import type { FormEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import Multiplayer from "./Multiplayer";
import GithubExport from "./GithubExport";
import { GameEngine } from "./game/engine";
import type { TouchControl } from "./game/engine";
import { Tile } from "./game/types";
import type { Hud, Inventory, Mode } from "./game/types";

const initialHud: Hud = {
  hp: 100, maxHp: 100, energy: 100, hunger: 100, shards: 0, level: 1, xp: 0,
  inventory: { dirt: 14, grass: 0, stone: 4, wood: 6, leaves: 0, sand: 0, snow: 0, crystal: 0, moonstone: 0, copper: 0, bronze: 0, iron: 0, gold: 0, diamond: 0, berries: 3 },
  selected: 0, loadout: [Tile.Dirt, Tile.Grass, Tile.Stone, Tile.Wood, Tile.Leaves, Tile.Sand, Tile.Snow, Tile.Crystal, Tile.Moonstone, Tile.Air],
  fps: 60, paused: true, dead: false, mode: "journey", sound: true,
  message: "", messageId: 0, interaction: false, bossName: "", bossHp: 0, bossMaxHp: 0, bossStage: 0,
  hasSave: false, flying: false,
};

const catalog: { tile: Tile; key: keyof Inventory; name: string; style: string }[] = [
  { tile: Tile.Dirt, key: "dirt", name: "Почва", style: "dirt" },
  { tile: Tile.Grass, key: "grass", name: "Дёрн", style: "grass" },
  { tile: Tile.Stone, key: "stone", name: "Камень", style: "stone" },
  { tile: Tile.Wood, key: "wood", name: "Древесина", style: "wood" },
  { tile: Tile.Leaves, key: "leaves", name: "Листва", style: "leaves" },
  { tile: Tile.Sand, key: "sand", name: "Песок", style: "sand" },
  { tile: Tile.Snow, key: "snow", name: "Снег", style: "snow" },
  { tile: Tile.Crystal, key: "crystal", name: "Кристалл", style: "crystal" },
  { tile: Tile.Moonstone, key: "moonstone", name: "Лунный камень", style: "moonstone" },
  { tile: Tile.Copper, key: "copper", name: "Медь", style: "copper" },
  { tile: Tile.Bronze, key: "bronze", name: "Бронза", style: "bronze" },
  { tile: Tile.Iron, key: "iron", name: "Железо", style: "iron" },
  { tile: Tile.Gold, key: "gold", name: "Золото", style: "gold" },
  { tile: Tile.Diamond, key: "diamond", name: "Диамант", style: "diamond" },
];
const itemFor = (tile: Tile) => catalog.find(item => item.tile === tile);

type IconName = "play" | "pause" | "sound" | "mute" | "plus" | "minus" | "home" | "refresh" | "close" | "jump" | "dash" | "sword" | "arrow" | "seed" | "bag" | "food" | "github";
function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    play: <path d="m8 5 11 7-11 7Z" />, pause: <path d="M8 5v14M16 5v14" />,
    sound: <><path d="M5 10v4h4l5 4V6l-5 4Z" /><path d="M17 9c1.6 1.7 1.6 4.3 0 6M19.5 6.5c3 3 3 8 0 11" /></>,
    mute: <><path d="M5 10v4h4l5 4V6l-5 4Z" /><path d="m17 10 5 5m0-5-5 5" /></>,
    plus: <path d="M12 5v14M5 12h14" />, minus: <path d="M5 12h14" />,
    home: <><path d="m3 11 9-7 9 7" /><path d="M5 10v10h14V10M10 20v-6h4v6" /></>,
    refresh: <><path d="M20 7v5h-5" /><path d="M19 12a7 7 0 1 1-2-5" /></>, close: <path d="m6 6 12 12M18 6 6 18" />,
    jump: <><path d="M12 20V5m-5 5 5-5 5 5" /><path d="M5 21h14" /></>,
    dash: <><path d="M4 8h9M2 12h12M5 16h8" /><path d="m13 5 7 7-7 7" /></>,
    sword: <><path d="m14 4 6-1-1 6L9 19l-5-5Z" /><path d="m12 12 4 4M5 14l-2 2 5 5 2-2" /></>,
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    seed: <><path d="M12 21V9" /><path d="M12 13C5 13 4 8 4 4c5 0 8 2 8 9ZM12 17c7 0 8-5 8-9-5 0-8 2-8 9Z" /></>,
    bag: <><path d="M5 8h14l1 13H4Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3M8 13h8" /></>,
    food: <><path d="M12 20c-5-2-7-6-5-10 2-4 8-4 10 0 2 4-1 8-5 10Z" /><path d="M12 8c0-3 2-5 5-5M12 8C9 6 7 5 5 6" /></>,
    github: <><circle cx="12" cy="12" r="9" /><path d="M8.5 18.5v-2c-2 .5-3-.8-3-.8-.5-1-1.2-1.2-1.2-1.2M9 14c-2.5-.5-3.5-2.2-3.5-4 0-1 .4-2 1-2.7-.2-.7-.1-1.5.1-2.1 0 0 .8-.2 2.5.9a8 8 0 0 1 5.8 0c1.7-1.1 2.5-.9 2.5-.9.2.6.3 1.4.1 2.1.6.7 1 1.6 1 2.7 0 1.8-1 3.5-3.5 4v3.5" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function randomSeed(): number { const data = new Uint32Array(1); crypto.getRandomValues(data); return data[0] & 0x7fffffff; }
function seedFromText(text: string): number {
  if (/^-?\d+$/.test(text.trim())) return Number(text) | 0;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return hash | 0;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState(initialHud);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  const [worldOpen, setWorldOpen] = useState(false);
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [seed, setSeed] = useState(() => String(randomSeed()));
  const [mode, setMode] = useState<Mode>("journey");
  const [avatar, setAvatar] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!canvasRef.current) return;
    GameEngine.create(canvasRef.current, setHud).then(instance => {
      if (cancelled) { instance.destroy(); return; }
      engine.current = instance; setAvatar(instance.avatarData()); setReady(true);
    }).catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "WebGL недоступен"); });
    return () => { cancelled = true; engine.current?.destroy(); engine.current = null; };
  }, []);

  const closeInventory = () => { setInventoryOpen(false); if (started && !hud.dead) engine.current?.setPaused(false); };
  const openInventory = () => { if (!started || hud.dead) return; setInventoryOpen(true); engine.current?.setPaused(true); };
  const openGithub = () => { if (!started || hud.dead) return; setInventoryOpen(false); setGithubOpen(true); engine.current?.setPaused(true); };
  const closeGithub = () => { setGithubOpen(false); if (started && !hud.dead) engine.current?.setPaused(false); };
  const openApplicationMenu = () => {
    if (!started || hud.dead) return;
    setWorldOpen(false); setGithubOpen(false); setInventoryOpen(false); setMultiplayerOpen(false);
    engine.current?.setPaused(true);
  };
  const closeApplicationMenu = () => {
    setWorldOpen(false); setGithubOpen(false); setInventoryOpen(false); setMultiplayerOpen(false);
    if (started && !hud.dead) engine.current?.setPaused(false);
  };
  const swipe = useRef<{ x: number; y: number; time: number } | null>(null);
  useEffect(() => {
    const down = (event: PointerEvent) => {
      if (event.pointerType === "touch" && started) swipe.current = { x: event.clientX, y: event.clientY, time: performance.now() };
    };
    const move = (event: PointerEvent) => {
      const start = swipe.current;
      if (!start || event.pointerType !== "touch") return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (performance.now() - start.time > 800 || Math.abs(dx) < 58 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      swipe.current = null;
      if (dx < 0) closeApplicationMenu(); else openApplicationMenu();
    };
    const cancel = () => { swipe.current = null; };
    window.addEventListener("pointerdown", down, { capture: true, passive: true });
    window.addEventListener("pointermove", move, { capture: true, passive: true });
    window.addEventListener("pointerup", cancel, { capture: true, passive: true });
    window.addEventListener("pointercancel", cancel, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", cancel, true); window.removeEventListener("pointercancel", cancel, true);
    };
  }, [started, hud.dead]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      if ((event.code === "KeyI" || event.code === "Tab") && started && !worldOpen && !githubOpen && !hud.dead) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (inventoryOpen) closeInventory(); else openInventory();
      } else if (event.code === "Escape" && inventoryOpen) {
        event.preventDefault(); event.stopImmediatePropagation(); closeInventory();
      } else if (event.code === "Escape" && githubOpen) {
        event.preventDefault(); event.stopImmediatePropagation(); closeGithub();
      } else if (event.code === "Escape" && worldOpen) {
        event.preventDefault(); event.stopImmediatePropagation(); closeWorld();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [started, worldOpen, githubOpen, inventoryOpen, hud.dead]);

  const start = () => { setStarted(true); engine.current?.start(); };
  const openWorld = () => { if (started) engine.current?.setPaused(true); setInventoryOpen(false); setSeed(String(randomSeed())); setWorldOpen(true); };
  const closeWorld = () => { setWorldOpen(false); if (started) engine.current?.setPaused(false); };
  const createWorld = (event: FormEvent) => {
    event.preventDefault(); engine.current?.newWorld(seedFromText(seed || String(randomSeed())), mode);
    setStarted(true); setWorldOpen(false); setInventoryOpen(false);
  };
  const touch = (control: TouchControl, active: boolean) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault(); event.stopPropagation(); if (active) event.currentTarget.setPointerCapture(event.pointerId);
    engine.current?.setTouch(control, active);
  };
  const pauseVisible = started && hud.paused && !worldOpen && !githubOpen && !inventoryOpen && !hud.dead;

  return (
    <main className="game-shell">
      <canvas ref={canvasRef} className="game-canvas" tabIndex={0} aria-label="Процедурная двумерная песочница" />
      <div className="soft-grain" aria-hidden="true" />

      {started && !hud.dead && <>
        <section className="vitals" aria-label="Персонаж, здоровье и голод">
          <div className="player-avatar">{avatar && <img src={avatar} alt="Аватар персонажа" />}</div>
          <div className="vital-stack">
            <div className="vital-numbers"><span className="player-name">ICHxTenebra</span></div>
            <div className="health-track"><i style={{ width: `${Math.max(0, hud.hp / hud.maxHp * 100)}%` }} /></div>
            <div className="energy-track"><i style={{ width: `${hud.energy}%` }} /></div>
            <div className="hunger-row"><Icon name="food" size={11} /><div className="hunger-track"><i style={{ width: `${hud.hunger}%` }} /></div></div>
          </div>
        </section>

        <div className="top-tools interactive"><div className="tool-buttons">
          <button onClick={() => engine.current?.zoomBy(-.15)} title="Отдалить"><Icon name="minus" /></button>
          <button onClick={() => engine.current?.zoomBy(.15)} title="Приблизить"><Icon name="plus" /></button>
          <button className="home-button" onClick={() => engine.current?.teleport()} title="На поверхность"><Icon name="home" /></button>
          <button onClick={() => engine.current?.toggleSound()} title="Звук"><Icon name={hud.sound ? "sound" : "mute"} /></button>
          <button onClick={openInventory} title="Инвентарь (I)"><Icon name="bag" /></button>
          <button onClick={openGithub} title="GitHub Export"><Icon name="github" /></button>
          <button onClick={() => engine.current?.setPaused(true)} title="Пауза"><Icon name="pause" /></button>
        </div></div>

        {hud.bossName && <section className="boss-bar"><div><span>{hud.bossName}</span><small>{["", "I", "II", "III"][hud.bossStage]}</small></div><div className="boss-track"><i style={{ width: `${Math.max(0, hud.bossHp / hud.bossMaxHp * 100)}%` }} /></div></section>}
        {hud.message && <div className="toast" key={hud.messageId}>{hud.message}</div>}
        {hud.interaction && !hud.paused && <button className="interact interactive" onClick={() => engine.current?.setTouch("interact", true)}>E</button>}

        <div className="hotbar interactive">{hud.loadout.map((tile, index) => {
          const item = itemFor(tile);
          return <button key={index} className={hud.selected === index ? "selected" : ""} onClick={() => engine.current?.selectSlot(index)} title={item?.name ?? "Пустая ячейка"}>
            <span className="slot-number">{index}</span>
            {item && <><span className={`block ${item.style}`}><i /></span><span className="slot-count">{hud.mode === "creative" ? "∞" : hud.inventory[item.key]}</span></>}
          </button>;
        })}<button className="inventory-slot" onClick={openInventory} title="Инвентарь (I)"><Icon name="bag" size={19} /></button></div>

        <div className="touch-ui interactive">
          <div className="touch-move">
            <button onPointerDown={touch("left", true)} onPointerUp={touch("left", false)} onPointerCancel={touch("left", false)} aria-label="Влево"><span className="left-arrow" /></button>
            <button onPointerDown={touch("right", true)} onPointerUp={touch("right", false)} onPointerCancel={touch("right", false)} aria-label="Вправо"><span className="right-arrow" /></button>
            <button className="run-touch" onPointerDown={touch("run", true)} onPointerUp={touch("run", false)} onPointerCancel={touch("run", false)}>БЕГ</button>
          </div>
          <div className="touch-actions">
            <button onPointerDown={touch("place", true)} aria-label="Поставить блок"><Icon name="plus" size={23} /></button>
            <button onPointerDown={touch("dash", true)} aria-label="Рывок"><Icon name="dash" size={23} /></button>
            <button onPointerDown={touch("attack", true)} aria-label="Атака"><Icon name="sword" size={24} /></button>
            <button className="jump-touch" onPointerDown={touch("jump", true)} onPointerUp={touch("jump", false)} onPointerCancel={touch("jump", false)} aria-label="Прыжок"><Icon name="jump" size={27} /></button>
          </div>
        </div>
      </>}

      {!started && ready && !worldOpen && !multiplayerOpen && <section className="main-menu interactive" aria-label="Main menu">
        <div className="menu-buttons">
          <button onClick={start}><span>Singleplayer</span><Icon name="arrow" size={19} /></button>
          <button onClick={() => setMultiplayerOpen(true)}><span>Multiplayer</span><Icon name="arrow" size={19} /></button>
        </div>
      </section>}
      {multiplayerOpen && <Multiplayer engine={engine.current} onEnter={() => setStarted(true)} onClose={() => setMultiplayerOpen(false)} />}
      {!ready && !error && <div className="loading"><span /><i /></div>}
      {error && <div className="error-panel">Не удалось запустить WebGL<br /><small>{error}</small></div>}

      {inventoryOpen && <div className="modal-wrap inventory-wrap interactive"><section className="inventory-panel">
        <div className="panel-top"><span>Инвентарь</span><button onClick={closeInventory} title="Закрыть"><Icon name="close" /></button></div>
        <div className="inventory-summary">
          <div><span className="large-shard" /><b>{hud.shards}</b><small>осколки</small></div>
          <button className="food-button" onClick={() => engine.current?.eat()} disabled={hud.inventory.berries <= 0 || hud.hunger >= 99.5} title="Съесть ягоду: +35 голода"><Icon name="food" size={18} /><b>{hud.mode === "creative" ? "∞" : hud.inventory.berries}</b><small>ягоды</small></button>
          <div className="inventory-level"><span>Уровень {hud.level}</span><div><i style={{ width: `${hud.xp / (hud.level * 100) * 100}%` }} /></div></div>
        </div>
        <div className="inventory-grid">{catalog.map(item => <button key={item.tile} className={hud.inventory[item.key] === 0 && hud.mode !== "creative" ? "empty" : ""} onClick={() => engine.current?.equip(item.tile)} title={`Назначить: ${item.name}`}>
          <span className={`block ${item.style}`}><i /></span><b>{hud.mode === "creative" ? "∞" : hud.inventory[item.key]}</b><small>{item.name}</small>
        </button>)}</div>
        <div className="loadout-editor">{hud.loadout.map((tile, index) => {
          const item = itemFor(tile);
          return <button key={index} className={hud.selected === index ? "active" : ""} onClick={() => engine.current?.selectSlot(index)} title={`Ячейка ${index}: ${item?.name ?? "пусто"}`}><span>{index}</span>{item && <span className={`block ${item.style}`}><i /></span>}</button>;
        })}</div>
      </section></div>}

      {githubOpen && <GithubExport onClose={closeGithub} />}

      {started && !hud.dead && <div className={`pause-drawer ${pauseVisible ? "open" : ""}`} aria-hidden={!pauseVisible}>
        <div className="drawer-scrim" onClick={closeApplicationMenu} />
        <section className="pause-panel">
        <div className="panel-top"><span>Пауза</span><button onClick={() => engine.current?.setPaused(false)}><Icon name="close" /></button></div>
        <button className="primary full" onClick={() => engine.current?.setPaused(false)}>Продолжить<Icon name="play" /></button>
        <div className="pause-actions"><button onClick={() => engine.current?.teleport()}><Icon name="home" />На поверхность</button><button onClick={openWorld}><Icon name="refresh" />Новый мир</button></div>
        <button className="inventory-open-button" onClick={openInventory}><Icon name="bag" />Инвентарь</button>
        <button className="inventory-open-button" onClick={openGithub}><Icon name="github" />GitHub Export</button>
        <details className="controls"><summary>Управление</summary>
          <div><span>A / D</span><span>движение</span></div><div><span>Shift</span><span>бег</span></div>
          <div><span>Space</span><span>прыжок</span></div><div><span>Q / K</span><span>рывок</span></div>
          <div><span>ЛКМ</span><span>атака / добыча / установка</span></div><div><span>E</span><span>взаимодействие</span></div>
          <div><span>I / Tab</span><span>инвентарь</span></div><div><span>0–9</span><span>быстрые ячейки</span></div><div><span>V</span><span>полёт в творческом режиме</span></div>
        </details>
        <div className="save-note">Автосохранение · {Math.round(hud.fps)} FPS</div>
      </section></div>}

      {worldOpen && <div className="modal-wrap interactive"><form className="world-panel" onSubmit={createWorld}>
        <div className="panel-top"><span>Новый мир</span><button type="button" onClick={closeWorld}><Icon name="close" /></button></div>
        <label className="seed-input"><span>SEED</span><div><input value={seed} onChange={event => setSeed(event.target.value)} maxLength={32} /><button type="button" onClick={() => setSeed(String(randomSeed()))}><Icon name="refresh" /></button></div></label>
        <div className="mode-select"><button type="button" className={mode === "journey" ? "active" : ""} onClick={() => setMode("journey")}><b>Экспедиция</b><span>Исследование, ресурсы и противники</span></button><button type="button" className={mode === "creative" ? "active" : ""} onClick={() => setMode("creative")}><b>Творческий</b><span>Полёт и бесконечные материалы</span></button></div>
        <button className="primary full" type="submit">Создать<Icon name="arrow" /></button>
      </form></div>}

      {hud.dead && <div className="modal-wrap interactive"><section className="death-panel"><span className="death-rune" /><h2>Свет рассеялся</h2><p>Возвращение к алтарю</p><button className="primary" onClick={() => engine.current?.respawn()}>Продолжить<Icon name="refresh" /></button></section></div>}
    </main>
  );
}
