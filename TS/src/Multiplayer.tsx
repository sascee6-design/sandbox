import { useRef, useState } from "react";
import type { GameEngine } from "./game/engine";
import { NetworkSession } from "./game/network";

interface Props { engine: GameEngine | null; onEnter: () => void; onClose: () => void }

export default function Multiplayer({ engine, onEnter, onClose }: Props) {
  const session = useRef<NetworkSession | null>(null);
  const [view, setView] = useState<"choose" | "host" | "join" | "answer">("choose");
  const [offer, setOffer] = useState("");
  const [answer, setAnswer] = useState("");
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("Direct peer-to-peer connection");
  const [busy, setBusy] = useState(false);

  const prepare = () => {
    const network = new NetworkSession(setStatus);
    network.onOpen = onClose;
    session.current = network;
    return network;
  };
  const fail = (reason: unknown) => { setBusy(false); setStatus(reason instanceof Error ? reason.message : "Connection failed"); };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setStatus("Copied to clipboard"); }
    catch { setStatus("Select the code and copy it manually"); }
  };

  const host = async () => {
    if (!engine || busy) return;
    setBusy(true); setView("host");
    try {
      const network = prepare(), code = await network.createOffer(engine.world.seed);
      engine.beginNetwork(network); onEnter(); setOffer(code); setBusy(false);
    } catch (reason) { fail(reason); }
  };
  const join = async () => {
    if (!engine || busy || !input.trim()) return;
    setBusy(true);
    try {
      const network = prepare(), result = await network.acceptOffer(input);
      engine.beginNetwork(network, result.seed); onEnter(); setAnswer(result.answer); setView("answer"); setBusy(false);
    } catch (reason) { fail(reason); }
  };
  const connect = async () => {
    if (!session.current || busy || !input.trim()) return;
    setBusy(true);
    try { await session.current.acceptAnswer(input); setBusy(false); } catch (reason) { fail(reason); }
  };

  return <div className="modal-wrap network-wrap interactive"><section className="network-panel">
    <div className="panel-top"><span>Multiplayer</span><button onClick={onClose} aria-label="Close">×</button></div>
    <p className="network-intro">Peer-to-peer co-op with manual invitations. Player movement and world edits sync directly. Creatures remain local. Solo saves are never overwritten.</p>
    {view === "choose" && <div className="network-choices">
      <button onClick={host}>Create invitation<span>Host your current world</span></button>
      <button onClick={() => { setView("join"); setInput(""); setStatus("Paste the host invitation"); }}>Join invitation<span>Connect to another world</span></button>
    </div>}
    {view === "host" && <div className="network-step">
      <label>1 · Send this invitation<textarea readOnly value={offer} onFocus={event => event.currentTarget.select()} placeholder="Creating invitation…" /></label>
      <button className="network-copy" disabled={!offer} onClick={() => copy(offer)}>Copy invitation</button>
      <label>2 · Paste the answer<textarea value={input} onChange={event => setInput(event.target.value)} placeholder="Answer code" /></label>
      <button className="primary full" disabled={!input.trim() || busy} onClick={connect}>Connect</button>
    </div>}
    {view === "join" && <div className="network-step">
      <label>Host invitation<textarea autoFocus value={input} onChange={event => setInput(event.target.value)} placeholder="Invitation code" /></label>
      <button className="primary full" disabled={!input.trim() || busy} onClick={join}>Create answer</button>
      <button className="network-back" onClick={() => setView("choose")}>Back</button>
    </div>}
    {view === "answer" && <div className="network-step">
      <label>Send this answer to the host<textarea readOnly value={answer} onFocus={event => event.currentTarget.select()} /></label>
      <button className="network-copy" onClick={() => copy(answer)}>Copy answer</button>
      <p className="network-waiting">The world opens automatically when the host connects.</p>
    </div>}
    <div className="network-status"><span className={status === "Connected" ? "online" : ""} />{status}</div>
    {view !== "choose" && <button className="network-continue" onClick={onClose}>Play while waiting</button>}
  </section></div>;
}
