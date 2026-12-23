import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Users, UserPlus, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

// Admin page for the team: who can sign in, add a new admin (for example Malcolm),
// and change your own password. Every admin sees and edits every playlist.

const MIN_PASSWORD_LENGTH = 10;

function formatDate(value) {
  if (!value) return '';
  const iso = /[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
  return new Date(iso).toLocaleDateString();
}

function Message({ kind, children }) {
  if (!children) return null;
  const ok = kind === 'ok';
  return (
    <div className={`mt-3 p-3 rounded-md text-sm flex items-center ${ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
      {ok ? <CheckCircle2 className="h-4 w-4 mr-2" /> : <AlertCircle className="h-4 w-4 mr-2" />}
      {children}
    </div>
  );
}

function Team() {
  const { user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [adding, setAdding] = useState(false);
  const [addResult, setAddResult] = useState({ kind: '', text: '' });

  const [currentPassword, setCurrentPassword] = useState('');
  const [changedPassword, setChangedPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changing, setChanging] = useState(false);
  const [changeResult, setChangeResult] = useState({ kind: '', text: '' });

  const load = async () => {
    try {
      const r = await axios.get('/api/auth/admins');
      setAdmins(r.data);
      setLoadError('');
    } catch (e) {
      setLoadError(e.response?.data?.detail || 'Could not load the team.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addAdmin = async (e) => {
    e.preventDefault();
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setAddResult({ kind: 'error', text: `The password needs at least ${MIN_PASSWORD_LENGTH} characters.` });
      return;
    }
    setAdding(true);
    try {
      await axios.post('/api/auth/register', { email: newEmail.trim(), password: newPassword });
      setAddResult({
        kind: 'ok',
        text: `${newEmail.trim()} can now sign in at /login. Send them the password privately and ask them to change it here.`,
      });
      setNewEmail('');
      setNewPassword('');
      await load();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setAddResult({ kind: 'error', text: typeof detail === 'string' ? detail : 'Could not add that admin. Check the email address.' });
    } finally {
      setAdding(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (changedPassword !== confirmPassword) {
      setChangeResult({ kind: 'error', text: "The new passwords don't match." });
      return;
    }
    if (changedPassword.length < MIN_PASSWORD_LENGTH) {
      setChangeResult({ kind: 'error', text: `The new password needs at least ${MIN_PASSWORD_LENGTH} characters.` });
      return;
    }
    setChanging(true);
    try {
      await axios.post('/api/auth/change-password', {
        current_password: currentPassword,
        new_password: changedPassword,
      });
      setChangeResult({ kind: 'ok', text: 'Your password has been changed.' });
      setCurrentPassword('');
      setChangedPassword('');
      setConfirmPassword('');
    } catch (err) {
      setChangeResult({ kind: 'error', text: err.response?.data?.detail || 'Could not change your password.' });
    } finally {
      setChanging(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const input = 'w-full max-w-sm border border-gray-300 rounded-md px-3 py-2 text-sm';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center">
          <Users className="h-7 w-7 mr-2 text-blue-600" />
          Team
        </h1>
        <p className="mt-1 text-gray-600 max-w-2xl">
          Everyone here can sign in to the admin screens and work on every class playlist.
        </p>
      </div>

      {loadError && <Message kind="error">{loadError}</Message>}

      <section className="bg-white shadow-sm rounded-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900">Admins</h2>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-2">Email (login name)</th>
              <th className="py-2">Added</th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="py-2 text-gray-900">
                  {a.email}
                  {user?.email === a.email && <span className="ml-2 text-xs text-gray-500">(you)</span>}
                </td>
                <td className="py-2 text-gray-700">{formatDate(a.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="bg-white shadow-sm rounded-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center">
          <UserPlus className="h-5 w-5 mr-2 text-gray-500" /> Add an admin
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          They sign in with this email and password. Pick a temporary password of at least {MIN_PASSWORD_LENGTH} characters
          and send it to them privately.
        </p>
        <form onSubmit={addAdmin} className="mt-4 space-y-3">
          <div>
            <label className="block text-sm text-gray-700 mb-1" htmlFor="new-email">Email</label>
            <input id="new-email" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)}
              className={input} placeholder="name@spinningninja.com" autoComplete="off" />
          </div>
          <div>
            <label className="block text-sm text-gray-700 mb-1" htmlFor="new-password">Temporary password</label>
            <input id="new-password" type="text" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              className={`${input} font-mono`} autoComplete="off" />
          </div>
          <button type="submit" disabled={adding} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50">
            Add admin
          </button>
        </form>
        <Message kind={addResult.kind}>{addResult.text}</Message>
      </section>

      <section className="bg-white shadow-sm rounded-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center">
          <KeyRound className="h-5 w-5 mr-2 text-gray-500" /> Change your password
        </h2>
        <form onSubmit={changePassword} className="mt-4 space-y-3">
          <div>
            <label className="block text-sm text-gray-700 mb-1" htmlFor="current-password">Current password</label>
            <input id="current-password" type="password" required value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)} className={input} autoComplete="current-password" />
          </div>
          <div>
            <label className="block text-sm text-gray-700 mb-1" htmlFor="changed-password">New password</label>
            <input id="changed-password" type="password" required value={changedPassword}
              onChange={(e) => setChangedPassword(e.target.value)} className={input} autoComplete="new-password" />
          </div>
          <div>
            <label className="block text-sm text-gray-700 mb-1" htmlFor="confirm-password">New password again</label>
            <input id="confirm-password" type="password" required value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)} className={input} autoComplete="new-password" />
          </div>
          <button type="submit" disabled={changing} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50">
            Change password
          </button>
        </form>
        <Message kind={changeResult.kind}>{changeResult.text}</Message>
      </section>
    </div>
  );
}

export default Team;
