import { useMemo, useState } from "react";
import { GithubClient, getProjectFiles } from "./game/github";
import type { ExportResult, GithubRepo, GithubUser } from "./game/github";

export default function GithubExport({ onClose }: { onClose: () => void }) {
  const [token, setToken] = useState("");
  const [client, setClient] = useState<GithubClient | null>(null);
  const [user, setUser] = useState<GithubUser | null>(null);
  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [selected, setSelected] = useState("");
  const [branches, setBranches] = useState<string[]>([]);
  const [branch, setBranch] = useState("main");
  const [message, setMessage] = useState("Export Tenebra project");
  const [newRepoOpen, setNewRepoOpen] = useState(false);
  const [repoName, setRepoName] = useState("tenebra-sandbox");
  const [isPrivate, setIsPrivate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [result, setResult] = useState<ExportResult | null>(null);
  const files = useMemo(() => {
    const source = getProjectFiles();
    return { count: source.length, size: Math.ceil(source.reduce((sum, file) => sum + new Blob([file.content]).size, 0) / 1024) };
  }, []);

  const selectRepository = async (fullName: string, github = client) => {
    if (!github || !fullName) return;
    setSelected(fullName); setResult(null); setError(""); setBusy(true);
    try {
      const list = await github.branches(fullName), repo = repos.find(item => item.full_name === fullName);
      const names = list.map(item => item.name);
      setBranches(names);
      setBranch(repo && names.includes(repo.default_branch) ? repo.default_branch : names[0] ?? "main");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load branches"); }
    finally { setBusy(false); }
  };

  const connect = async () => {
    if (!token.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const github = new GithubClient(token.trim()), account = await github.user(), list = await github.repositories();
      setClient(github); setUser(account); setRepos(list); setToken(""); setNewRepoOpen(list.length === 0);
      if (list[0]) await selectRepository(list[0].full_name, github);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "GitHub authentication failed"); }
    finally { setBusy(false); }
  };

  const createRepository = async () => {
    if (!client || !repoName.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const repo = await client.createRepository(repoName.trim(), isPrivate);
      setRepos(current => [repo, ...current]); setNewRepoOpen(false);
      await selectRepository(repo.full_name);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to create repository"); }
    finally { setBusy(false); }
  };

  const upload = async () => {
    if (!client || !selected || !branch.trim() || busy) return;
    setBusy(true); setError(""); setResult(null); setProgress({ completed: 0, total: 1 });
    try {
      const exported = await client.exportProject(selected, branch.trim(), message.trim(), (text, completed, total) => {
        setStage(text); setProgress({ completed, total });
      });
      setResult(exported);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Export failed"); }
    finally { setBusy(false); }
  };

  const disconnect = () => {
    setClient(null); setUser(null); setRepos([]); setSelected(""); setBranches([]); setResult(null); setError(""); setToken("");
  };

  return <div className="modal-wrap github-wrap interactive"><section className="github-panel">
    <div className="panel-top"><span>GitHub Export</span><button onClick={onClose} disabled={busy} aria-label="Close">×</button></div>
    {!user ? <form onSubmit={event => { event.preventDefault(); void connect(); }} className="github-connect">
      <div className="github-mark">GH</div>
      <h3>Upload the complete source project</h3>
      <p>Use a fine-grained personal access token with <b>Contents: Read and write</b> and <b>Metadata: Read</b> permissions for the selected repositories.</p>
      <label>Personal access token<input type="password" value={token} onChange={event => setToken(event.target.value)} autoComplete="off" spellCheck={false} placeholder="github_pat_…" autoFocus /></label>
      <button className="primary full" type="submit" disabled={!token.trim() || busy}>{busy ? "Connecting…" : "Connect to GitHub"}</button>
      <small>The token stays in this tab's memory and is sent only to api.github.com. It is never saved or exported.</small>
    </form> : <div className="github-workspace">
      <div className="github-account"><img src={user.avatar_url} alt="" /><a href={user.html_url} target="_blank" rel="noreferrer">{user.login}</a><button onClick={disconnect} disabled={busy}>Disconnect</button></div>
      <div className="github-field"><label>Repository</label><div className="github-select-row">
        <select value={selected} onChange={event => void selectRepository(event.target.value)} disabled={busy || newRepoOpen}>
          <option value="" disabled>Select repository</option>
          {repos.map(repo => <option key={repo.id} value={repo.full_name}>{repo.full_name}{repo.private ? " · private" : ""}</option>)}
        </select>
        <button onClick={() => { setNewRepoOpen(value => !value); setResult(null); }} disabled={busy}>{newRepoOpen ? "Cancel" : "+ New"}</button>
      </div></div>
      {newRepoOpen && <div className="github-new-repo">
        <input value={repoName} onChange={event => setRepoName(event.target.value)} placeholder="repository-name" disabled={busy} />
        <label><input type="checkbox" checked={isPrivate} onChange={event => setIsPrivate(event.target.checked)} />Private</label>
        <button onClick={createRepository} disabled={busy || !repoName.trim()}>Create</button>
      </div>}
      <div className="github-two-columns">
        <div className="github-field"><label>Branch</label>{branches.length ? <select value={branch} onChange={event => setBranch(event.target.value)} disabled={busy}>{branches.map(name => <option key={name}>{name}</option>)}</select> : <input value={branch} onChange={event => setBranch(event.target.value)} disabled={busy} placeholder="main" />}</div>
        <div className="github-field"><label>Commit message</label><input value={message} onChange={event => setMessage(event.target.value)} disabled={busy} maxLength={100} /></div>
      </div>
      <div className="github-file-summary"><span>{files.count} files</span><span>{files.size} KB</span><span>single commit</span></div>
      <button className="primary full" onClick={upload} disabled={!selected || !branch.trim() || busy}>{busy ? "Exporting…" : "Upload project"}</button>
      {busy && stage && <div className="github-progress"><div><span>{stage}</span><b>{progress.completed} / {progress.total}</b></div><div><i style={{ width: `${progress.total ? progress.completed / progress.total * 100 : 0}%` }} /></div></div>}
      {result && <div className="github-success"><span>Export complete</span><code>{result.sha.slice(0, 8)}</code><div><a href={result.commitUrl} target="_blank" rel="noreferrer">View commit</a><a href={result.repoUrl} target="_blank" rel="noreferrer">Open branch</a></div></div>}
    </div>}
    {error && <div className="github-error" role="alert">{error}</div>}
    <div className="github-security">Direct GitHub API · no intermediary server · no token storage</div>
  </section></div>;
}
