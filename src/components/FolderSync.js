import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { FolderSync as FolderSyncIcon, KeyRound, Copy, Check, Trash2, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';

// Admin page for the connection between Malcolm's iTunes folder and the app.
// Create a token for the SpinSync agent, see when it last checked in, and what each upload imported.

function formatWhen(value) {
  if (!value) return 'never';
  // The API returns UTC; SQLite drops the "Z", so add it back before parsing.
  const iso = /[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
  return new Date(iso).toLocaleString();
}

function FolderSync() {
  const [settings, setSettings] = useState(null);
  const [tokens, setTokens] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newToken, setNewToken] = useState(null);
  const [tokenName, setTokenName] = useState("Malcolm's computer");
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    try {
      const [s, t, r] = await Promise.all([
        axios.get('/api/sync/settings'),
        axios.get('/api/sync/tokens'),
        axios.get('/api/sync/runs'),
      ]);
      setSettings(s.data);
      setTokens(t.data);
      setRuns(r.data);
      setError('');
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not load folder sync status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createToken = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const r = await axios.post('/api/sync/tokens', { name: tokenName });
      setNewToken(r.data.token);
      setCopied(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not create a token.');
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (token) => {
    if (!window.confirm(`Revoke "${token.name}"? The sync agent using it will stop working.`)) return;
    await axios.delete(`/api/sync/tokens/${token.id}`);
    await load();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(newToken);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const activeTokens = tokens.filter((t) => !t.revoked_at);

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center">
            <FolderSyncIcon className="h-7 w-7 mr-2 text-blue-600" />
            Folder sync
          </h1>
          <p className="mt-1 text-gray-600 max-w-2xl">
            SpinSync runs on Malcolm's computer and sends the playlists in the iTunes
            {settings && <> "<strong>{settings.playlist_folder}</strong>" </>}
            playlist folder to this app.{' '}
            {settings?.auto_publish
              ? 'New playlists with a date in their name go live straight away.'
              : 'New playlists arrive as drafts for you to review and publish.'}
          </p>
        </div>
        <button onClick={load} className="inline-flex items-center px-3 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50">
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-red-50 text-red-700 text-sm flex items-center">
          <AlertCircle className="h-4 w-4 mr-2" /> {error}
        </div>
      )}

      {/* Tokens */}
      <section className="bg-white shadow-sm rounded-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center">
          <KeyRound className="h-5 w-5 mr-2 text-gray-500" /> Sync tokens
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          The installer on Malcolm's computer asks for a token. It is shown only once, so copy it
          straight into the installer or a message to Malcolm.
        </p>

        {newToken && (
          <div className="mt-4 p-4 rounded-md bg-green-50 border border-green-200">
            <p className="text-sm text-green-800 font-medium">New token (copy it now, it won't be shown again):</p>
            <div className="mt-2 flex items-center space-x-2">
              <code className="flex-1 break-all text-sm bg-white border border-green-200 rounded px-2 py-1">{newToken}</code>
              <button onClick={copy} className="inline-flex items-center px-3 py-1 text-sm bg-green-600 text-white rounded hover:bg-green-700">
                {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={createToken} className="mt-4 flex items-center space-x-2">
          <input
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            className="flex-1 max-w-sm border border-gray-300 rounded-md px-3 py-2 text-sm"
            placeholder="Which computer is this for?"
          />
          <button type="submit" disabled={creating} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50">
            Create token
          </button>
        </form>

        {activeTokens.length > 0 && (
          <table className="mt-6 w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b">
                <th className="py-2">Computer</th>
                <th className="py-2">Token</th>
                <th className="py-2">Last seen</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {activeTokens.map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <td className="py-2 text-gray-900">{t.name}</td>
                  <td className="py-2 font-mono text-gray-500">{t.token_prefix}…</td>
                  <td className="py-2 text-gray-700">{formatWhen(t.last_seen_at)}</td>
                  <td className="py-2 text-right">
                    <button onClick={() => revoke(t)} className="inline-flex items-center text-red-600 hover:text-red-800">
                      <Trash2 className="h-4 w-4 mr-1" /> Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Recent uploads */}
      <section className="bg-white shadow-sm rounded-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900">Recent syncs</h2>
        {runs.length === 0 ? (
          <p className="text-sm text-gray-600 mt-2">Nothing has been sent yet.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {runs.map((run) => (
              <li key={run.id} className="border-b last:border-0 pb-3">
                <div className="flex items-center text-sm">
                  {run.status === 'ok'
                    ? <CheckCircle2 className="h-4 w-4 mr-2 text-green-600" />
                    : <AlertCircle className="h-4 w-4 mr-2 text-red-600" />}
                  <span className="text-gray-900 font-medium">{run.message}</span>
                  <span className="ml-auto text-gray-500">{formatWhen(run.created_at)}</span>
                </div>
                <div className="ml-6 text-xs text-gray-500">{run.file_name}</div>
                {run.details && run.details.filter((d) => d.action !== 'unchanged').length > 0 && (
                  <ul className="ml-6 mt-1 text-sm text-gray-700 space-y-0.5">
                    {run.details.filter((d) => d.action !== 'unchanged').map((d, i) => (
                      <li key={i}>
                        <span className="capitalize">{d.action}</span>:{' '}
                        {d.playlist_id && d.action !== 'skipped'
                          ? <a className="text-blue-600 hover:underline" href={`/admin/playlist/${d.playlist_id}`}>{d.name}</a>
                          : d.name}
                        {d.reason && <span className="text-gray-500"> ({d.reason})</span>}
                        {d.action === 'created' && !d.class_date_found && (
                          <span className="text-amber-600"> (no date in the name, so it's a draft: set the class date)</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default FolderSync;
