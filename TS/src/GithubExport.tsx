import { useMemo, useState } from "react";
import appSource from "./App.tsx?raw";
import mainSource from "./main.tsx?raw";
import multiplayerSource from "./Multiplayer.tsx?raw";
import githubSource from "./GithubExport.tsx?raw";
import engineSource from "./game/engine.ts?raw";
import rendererSource from "./game/renderer.ts?raw";
import texturesSource from "./game/textures.ts?raw";
import characterSource from "./game/character.ts?raw";
import worldSource from "./game/world.ts?raw";
import typesSource from "./game/types.ts?raw";
import audioSource from "./game/audio.ts?raw";
import networkSource from "./game/network.ts?raw";
import cssSource from "./index.css?raw";

const SOURCES: Record<string, string> = {
  "TS/src/App.tsx": appSource, "TS/src/main.tsx": mainSource, "TS/src/Multiplayer.tsx": multiplayerSource, "TS/src/GithubExport.tsx": githubSource,
  "TS/src/game/engine.ts": engineSource, "TS/src/game/renderer.ts": rendererSource, "TS/src/game/textures.ts": texturesSource,
  "TS/src/game/character.ts": characterSource, "TS/src/game/world.ts": worldSource, "TS/src/game/types.ts": typesSource,
  "TS/src/game/audio.ts": audioSource, "TS/src/game/network.ts": networkSource, "TS/src/index.css": cssSource,
};
interface Repo { full_name: string; default_branch: string; private: boolean }
interface Props { onClose: () => void }
async function api<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, { ...init, headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", ...init?.headers } });
  if (!response.ok) { const body = await response.json().catch(() => null) as { message?: string } | null; throw new Error(body?.message || `GitHub API: ${response.status}`); }
  return response.json() as Promise<T>;
}

export default function GithubExport({ onClose }: Props) {
  const [token, setToken] = useState(""); const [login, setLogin] = useState(""); const [repos, setRepos] = useState<Repo[]>([]);
  const [selected, setSelected] = useState(""); const [branch, setBranch] = useState("main"); const [message, setMessage] = useState("Restore Tenebra TypeScript game");
  const [newName, setNewName] = useState("tenebra-sandbox"); const [isPrivate, setPrivate] = useState(true); const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(""); const [error, setError] = useState(""); const [sha, setSha] = useState("");
  const size = useMemo(() => Math.ceil(Object.values(SOURCES).reduce((sum, source) => sum + new Blob([source]).size, 0) / 1024), []);
  const connect = async () => {
    if (!token.trim() || busy) return; setBusy(true); setError("");
    try {
      const user = await api<{ login: string }>(token, "/user"), list = await api<Repo[]>(token, "/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator");
      setLogin(user.login); setRepos(list); if (list[0]) { setSelected(list[0].full_name); setBranch(list[0].default_branch); } setToken(""); setStatus(`Connected as ${user.login}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Authentication failed"); } finally { setBusy(false); }
  };
  const createRepo = async () => {
    const activeToken = token.trim();
    if (!activeToken) { setError("Paste your token in the authorization field to create a repository."); return; }
    if (!newName.trim() || busy) return;
    setBusy(true); setError(""); setStatus("Creating repository…");
    try {
      const repo = await api<Repo>(activeToken, "/user/repos", { method: "POST", body: JSON.stringify({ name: newName.trim(), private: isPrivate, description: "Tenebra procedural TypeScript sandbox", auto_init: true }) });
      setRepos(current => [repo, ...current]); setSelected(repo.full_name); setBranch(repo.default_branch); setToken(""); setStatus(`Created ${repo.full_name}. Paste the token again to export.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Repository creation failed"); setStatus(""); } finally { setBusy(false); }
  };
  const choose = (fullName: string) => { setSelected(fullName); const repo = repos.find(item => item.full_name === fullName); if (repo) setBranch(repo.default_branch); setSha(""); setError(""); };
  const upload = async () => {
    if (!selected || !branch.trim() || busy) return;
    const activeToken = token.trim();
    if (!activeToken) { setError("Paste your token again to authorize this commit. It is deliberately not retained."); return; }
    setBusy(true); setError(""); setSha("");
    try {
      setStatus("Reading branch…"); const ref = await api<{ object: { sha: string } }>(activeToken, `/repos/${selected}/git/ref/heads/${encodeURIComponent(branch.trim())}`);
      const parent = ref.object.sha, commit = await api<{ tree: { sha: string } }>(activeToken, `/repos/${selected}/git/commits/${parent}`);
      setStatus(`Creating tree · ${Object.keys(SOURCES).length} files`);
      const tree = await api<{ sha: string }>(activeToken, `/repos/${selected}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: commit.tree.sha, tree: Object.entries(SOURCES).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })) }) });
      setStatus("Creating commit…"); const next = await api<{ sha: string }>(activeToken, `/repos/${selected}/git/commits`, { method: "POST", body: JSON.stringify({ message: message.trim() || "Update Tenebra", tree: tree.sha, parents: [parent] }) });
      setStatus("Updating branch…"); await api(activeToken, `/repos/${selected}/git/refs/heads/${encodeURIComponent(branch.trim())}`, { method: "PATCH", body: JSON.stringify({ sha: next.sha, force: false }) });
      setSha(next.sha); setStatus("Export complete"); setToken("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Export failed"); setStatus(""); } finally { setBusy(false); }
  };
  return <section className="modal-wrap github-wrap interactive"><div className="github-panel"><div className="panel-top"><span>GitHub Export</span><button onClick={onClose} aria-label="Close">×</button></div>
    <p className="network-intro">Direct GitHub API · one commit · no intermediary server · no token storage. The token is requested again for the commit instead of being retained.</p>
    {!login ? <div className="github-connect"><label>Personal access token<input type="password" value={token} onChange={event => setToken(event.target.value)} placeholder="github_pat_…" autoComplete="off" /></label><button className="primary full" disabled={!token.trim() || busy} onClick={connect}>Connect</button></div> : <div className="github-workspace">
      <div className="github-user"><span>Connected</span><b>{login}</b><button onClick={() => { setLogin(""); setRepos([]); setSha(""); setStatus(""); }}>Disconnect</button></div>
      <label>Repository<select value={selected} onChange={event => choose(event.target.value)} disabled={busy}><option value="">Select repository</option>{repos.map(repo => <option key={repo.full_name} value={repo.full_name}>{repo.full_name}{repo.private ? " · private" : ""}</option>)}</select></label>
      <div className="github-two-columns"><label>Branch<input value={branch} onChange={event => setBranch(event.target.value)} disabled={busy} /></label><label>Commit message<input value={message} onChange={event => setMessage(event.target.value)} disabled={busy} maxLength={100} /></label></div>
      <label>Authorization for this commit<input type="password" value={token} onChange={event => setToken(event.target.value)} placeholder="Paste token again" autoComplete="off" disabled={busy} /></label>
      <div className="github-file-summary"><span>{Object.keys(SOURCES).length} files</span><span>{size} KB</span><span>single commit</span></div>
      <button className="primary full" disabled={!selected || !branch.trim() || !token.trim() || busy} onClick={upload}>{busy ? "Exporting…" : "Export TypeScript game"}</button>
      <details className="github-create"><summary>Create a new repository</summary><p>Uses the authorization token above and creates an initialized repository owned by {login}. The token is cleared immediately afterwards.</p><input value={newName} onChange={event => setNewName(event.target.value)} aria-label="New repository name" disabled={busy} /><label className="github-private"><input type="checkbox" checked={isPrivate} onChange={event => setPrivate(event.target.checked)} />Private repository</label><button disabled={busy || !newName.trim()} onClick={createRepo}>Create repository</button></details>
    </div>}
    {status && <div className="network-status"><span className={sha ? "online" : ""} />{status}</div>}{sha && <div className="github-success">Commit <code>{sha.slice(0, 10)}</code></div>}{error && <div className="github-error">{error}</div>}
  </div></section>;
}
