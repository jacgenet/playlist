import React, { useMemo, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import './rider.css';
import { describeClass, formatDate } from './classData';

export function classUrl(id) {
  return `/public/playlist/${id}`;
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#55555E" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

// Search across class names and every song in every class. Pages that don't already
// have the classes (About, Newsletter) load them the first time the box is used.
function SearchBox({ playlists }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const term = q.trim().toLowerCase();

  const loadIfNeeded = () => {
    if (playlists || loaded) return;
    axios.get('/api/playlists/public').then((res) => setLoaded(res.data || [])).catch(() => setLoaded([]));
  };

  const results = useMemo(() => {
    if (term.length < 2) return [];
    const data = playlists || loaded || [];
    const out = [];
    data.forEach((p) => {
      const info = describeClass(p);
      const date = formatDate(p.class_date, { month: 'short', day: 'numeric', year: 'numeric' });
      if (`${p.title} ${info.name} ${p.description || ''}`.toLowerCase().includes(term)) {
        out.push({ key: `c${p.id}`, id: p.id, main: info.name, sub: `Class · ${date}` });
      }
      (p.tracks || []).forEach((t) => {
        if (`${t.title} ${t.artist}`.toLowerCase().includes(term)) {
          out.push({ key: `t${t.id}`, id: p.id, main: `${t.title} · ${t.artist}`, sub: `Song ${t.position} in ${info.name}, ${date}` });
        }
      });
    });
    return out.slice(0, 30);
  }, [playlists, loaded, term]);

  return (
    <div className="sn-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label htmlFor="sn-q" className="sn-visually-hidden">Search songs, artists or classes</label>
      <div className="sn-search-box">
        <SearchIcon />
        <input
          id="sn-q"
          type="search"
          placeholder="Search songs, artists or classes"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); loadIfNeeded(); }}
          onFocus={() => { setOpen(true); loadIfNeeded(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          autoComplete="off"
        />
      </div>
      {open && term.length >= 2 && (
        <div className="sn-results" role="region" aria-label="Search results">
          {results.length === 0 && <p>Nothing matches “{q.trim()}”.</p>}
          {results.map((r) => (
            <Link key={r.key} to={classUrl(r.id)} onClick={() => { setOpen(false); setQ(''); }}>
              {r.main}
              <small>{r.sub}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// Header and footer shared by every rider page: Playlists (home), About Malcolm, Newsletter.
function SiteLayout({ playlists, children }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  return (
    <div className="sn">
      <div className="sn-wrap">
        <header className="sn-header">
          <Link to="/" className="sn-brand">Spinning Ninja</Link>
          <SearchBox playlists={playlists} />
          <nav className="sn-topnav" aria-label="Site">
            <NavLink to="/about">About Malcolm</NavLink>
            <NavLink to="/newsletter">Newsletter</NavLink>
          </nav>
        </header>

        {children}

        <footer className="sn-footer">
          <span>Playlists from Malcolm’s spin classes.</span>
          {isAuthenticated
            ? <button type="button" className="sn-linkbtn" style={{ fontSize: 14, fontWeight: 500, color: 'inherit' }} onClick={() => navigate('/admin')}>Admin dashboard</button>
            : <Link to="/login">Admin sign in</Link>}
        </footer>
      </div>
    </div>
  );
}

export default SiteLayout;
