import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../contexts/AuthContext';
import './rider/rider.css';
import {
  SERVICES,
  SECTION_LABEL,
  buildRows,
  describeClass,
  formatDate,
  minutes,
  mmss,
  playTarget,
  summarize,
} from './rider/classData';

const ART = ['#C9D2FF', '#E8D4F5', '#FFD9C2', '#CDEBD9', '#FFF0B3'];
const SERVICE_KEY = 'sn.service';
const CHIP_COUNT = 3;
const RECENT_COUNT = 3;

function classUrl(id) {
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

function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4v16l13-8z" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12v8h16v-8" />
      <path d="M12 3v13" />
      <path d="M7 8l5-5 5 5" />
    </svg>
  );
}

// Search across class names and every song in every class.
function SearchBox({ playlists }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const term = q.trim().toLowerCase();

  const results = useMemo(() => {
    if (term.length < 2) return [];
    const out = [];
    playlists.forEach((p) => {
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
  }, [playlists, term]);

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
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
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

function SongRow({ row, service }) {
  const t = row.track;
  const target = playTarget(t, service);
  const at = row.section === 'backup' ? 'backup' : `at ${mmss(row.start)}`;
  return (
    <div className="sn-row">
      <span className="sn-n">{row.n}</span>
      <span className="sn-song">
        {t.artwork_url
          ? <img className="sn-art" src={t.artwork_url} alt="" loading="lazy" />
          : <span className="sn-art" style={{ background: ART[(row.n - 1) % ART.length] }} />}
        <span className="sn-song-text">
          <span className="sn-title">{row.title}</span>
          {row.mix && <span className="sn-mix">{row.mix}</span>}
          <span className="sn-artist">{t.artist}</span>
        </span>
      </span>
      <span className="sn-at">{at}</span>
      <span className="sn-bpm">{t.bpm || ''}</span>
      <span className="sn-where">
        {target.links.length === 0 && <span className="sn-nolink">No link yet</span>}
        {target.links.map((l) => (
          <a key={l.service} className="sn-svc-pill" href={l.url} target="_blank" rel="noopener noreferrer">{l.service}</a>
        ))}
      </span>
      <a
        className={`sn-play ${target.solid ? 'sn-play-solid' : 'sn-play-line'}`}
        href={target.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={target.aria}
      >
        <PlayIcon />{target.label}
      </a>
      <span className="sn-len">{mmss(t.duration)}</span>
      <span className="sn-mobile-meta">
        <span>{at}</span>
        {t.bpm ? <span>{t.bpm} BPM</span> : null}
        <span>{mmss(t.duration)}</span>
        {target.links.length === 0
          ? <span className="sn-nolink">No link yet</span>
          : target.links.map((l) => <span key={l.service} className="sn-svc-pill">{l.service}</span>)}
      </span>
    </div>
  );
}

function ClassBox({ playlist, service }) {
  const [showBackups, setShowBackups] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const info = describeClass(playlist);
  const rows = useMemo(() => buildRows(playlist), [playlist]);
  const sum = summarize(rows);
  const visible = showBackups ? rows : rows.filter((r) => r.section !== 'backup');

  useEffect(() => { setShowBackups(false); setCopied(false); setShowQr(false); }, [playlist.id]);
  const shareUrl = `${window.location.origin}${classUrl(playlist.id)}`;

  const share = async () => {
    const url = shareUrl;
    if (navigator.share) {
      try {
        await navigator.share({ title: info.name, text: `Songs from ${info.name}`, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (e) {
      window.prompt('Copy this link', url);
    }
  };

  const sub = [
    `${sum.mainCount} songs`,
    sum.seconds ? minutes(sum.seconds) : null,
    sum.bpmMin ? (sum.bpmMin === sum.bpmMax ? `${sum.bpmMin} BPM` : `${sum.bpmMin} to ${sum.bpmMax} BPM`) : null,
    sum.backups ? `plus ${sum.backups} backup${sum.backups === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <section className="sn-class" aria-labelledby="sn-class-title">
      <div className="sn-class-head">
        <div style={{ minWidth: 0 }}>
          <div className="sn-pills">
            {info.studio && <span className="sn-pill-solid">{info.studio}</span>}
            <span className="sn-pill-line">
              {formatDate(playlist.class_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · with Malcolm
            </span>
          </div>
          <h2 id="sn-class-title">{info.name}, {formatDate(playlist.class_date, { month: 'short', day: 'numeric' })}</h2>
          <p className="sn-class-sub">{sub}</p>
          {playlist.description && <p className="sn-desc">{playlist.description}</p>}
        </div>
        <div className="sn-actions">
          {copied && <span className="sn-copied" role="status">Link copied</span>}
          <button type="button" className="sn-btn-line" onClick={share}><ShareIcon />Share</button>
          <button
            type="button"
            className="sn-btn-line sn-btn-round"
            aria-label="Show QR code for this class"
            aria-expanded={showQr}
            onClick={() => setShowQr((v) => !v)}
          >
            <QrIcon />
          </button>
        </div>
      </div>
      {showQr && (
        <div className="sn-qr">
          <QRCodeSVG value={shareUrl} size={168} fgColor="#16161A" bgColor="#FFFFFF" includeMargin />
          <div>
            <b>Scan to open this class</b>
            <span>Riders can point their phone camera here to get every song.</span>
            <button type="button" className="sn-linkbtn" onClick={() => setShowQr(false)}>Close</button>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="sn-empty">No songs in this class yet.</div>
      ) : (
        <>
          <div className="sn-thead" aria-hidden="true">
            <span>#</span><span>SONG AND ARTIST</span><span>STARTS</span><span>BPM</span><span>WHERE TO FIND IT</span><span /><span style={{ textAlign: 'right' }}>LENGTH</span>
          </div>
          {visible.map((row) => (
            <React.Fragment key={row.track.id}>
              {row.startsSection && (
                <div className="sn-sec">
                  <b>{SECTION_LABEL[row.section].head}</b>
                  <span>{SECTION_LABEL[row.section].note(...(sum.ranges[row.section] || []))}</span>
                </div>
              )}
              <SongRow row={row} service={service} />
            </React.Fragment>
          ))}
          {sum.backups > 0 && (
            <div className="sn-more">
              <button type="button" aria-expanded={showBackups} onClick={() => setShowBackups((v) => !v)}>
                {showBackups ? 'Hide backup songs' : `Show ${sum.backups} backup song${sum.backups === 1 ? '' : 's'}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ClassCard({ playlist }) {
  const info = describeClass(playlist);
  const t = info.type;
  const date = formatDate(playlist.class_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const count = (playlist.tracks || []).length;
  return (
    <Link to={classUrl(playlist.id)} className="sn-card" style={{ background: t.bg, borderColor: t.border }}>
      <span className="sn-card-chip" style={{ background: t.chip }}>{t.key}</span>
      <span className="sn-card-name">{info.name}</span>
      <span className="sn-card-meta">{[date, info.studio, `${count} songs`].filter(Boolean).join(' · ')}</span>
    </Link>
  );
}

// Public home and class page. With no classId it shows the newest class.
function Homepage({ classId }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [playlists, setPlaylists] = useState([]);
  const [extra, setExtra] = useState(null); // a class opened by link that isn't in the list
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [service, setService] = useState(() => {
    const saved = window.localStorage.getItem(SERVICE_KEY);
    return SERVICES.includes(saved) ? saved : 'Spotify';
  });

  useEffect(() => {
    axios.get('/api/playlists/public')
      .then((res) => setPlaylists(res.data || []))
      .catch(() => setError('We couldn’t load the classes. Please try again in a moment.'))
      .finally(() => setLoading(false));
  }, []);

  const wanted = classId ? Number(classId) : null;
  const inList = wanted ? playlists.find((p) => p.id === wanted) : null;

  useEffect(() => {
    setNotFound(false);
    if (!wanted || loading || inList) return;
    axios.get(`/api/playlists/public/${wanted}`)
      .then((res) => setExtra(res.data))
      .catch(() => setNotFound(true));
  }, [wanted, loading, inList]);

  useEffect(() => { window.scrollTo(0, 0); }, [wanted]);

  const pickService = (s) => {
    setService(s);
    window.localStorage.setItem(SERVICE_KEY, s);
  };

  const current = wanted ? (inList || (extra && extra.id === wanted ? extra : null)) : playlists[0];
  const chips = playlists.slice(0, CHIP_COUNT);
  if (current && !chips.some((p) => p.id === current.id)) chips.push(current);
  const recent = playlists.filter((p) => !chips.some((c) => c.id === p.id)).slice(0, RECENT_COUNT);

  useEffect(() => {
    document.title = current ? `${describeClass(current).name} · Spinning Ninja` : 'Spinning Ninja';
  }, [current]);

  let body;
  if (loading) {
    body = <div className="sn-state" role="status">Loading classes…</div>;
  } else if (error) {
    body = <div className="sn-state" role="alert">{error}</div>;
  } else if (notFound) {
    body = (
      <div className="sn-state">
        <strong>We can’t find that class.</strong>
        <span>It may not be published yet.</span>
        <Link to="/" style={{ textDecoration: 'underline' }}>See the latest class</Link>
      </div>
    );
  } else if (!current && playlists.length === 0) {
    body = <div className="sn-state"><strong>No classes yet.</strong><span>Check back after the next ride.</span></div>;
  } else if (!current) {
    body = <div className="sn-state" role="status">Loading class…</div>;
  } else {
    body = (
      <>
        <nav className="sn-nav" aria-label="Classes">
          <span className="sn-nav-title">Classes</span>
          {chips.map((p) => (
            <Link key={p.id} to={classUrl(p.id)} className="sn-chip" aria-current={p.id === current.id ? 'page' : undefined}>
              <b>{formatDate(p.class_date, { month: 'short', day: 'numeric', year: 'numeric' })}</b>
              <span>{describeClass(p).name}</span>
            </Link>
          ))}
          {playlists.length > CHIP_COUNT && (
            <button
              type="button"
              className="sn-linkbtn"
              onClick={() => {
                setShowAll(true);
                setTimeout(() => document.getElementById('sn-all')?.scrollIntoView({ behavior: 'smooth' }), 0);
              }}
            >
              All classes
            </button>
          )}
        </nav>

        <ClassBox playlist={current} service={service} />
        <p className="sn-fineprint">
          Play opens your chosen service. If a song isn’t there, it opens another streaming service, then a search.
          Many of Malcolm’s mixes are only sold on DJ stores.
        </p>

        {recent.length > 0 && (
          <section className="sn-section" aria-labelledby="sn-recent">
            <h2 id="sn-recent">Recent classes</h2>
            <div className="sn-cards" style={{ '--cols': Math.min(recent.length, 3) }}>
              {recent.map((p) => <ClassCard key={p.id} playlist={p} />)}
            </div>
            {playlists.length > CHIP_COUNT + RECENT_COUNT && !showAll && (
              <button type="button" className="sn-linkbtn" style={{ marginTop: 20 }} onClick={() => setShowAll(true)}>
                Browse all classes
              </button>
            )}
          </section>
        )}

        {showAll && (
          <section className="sn-section" id="sn-all" aria-labelledby="sn-all-title">
            <h2 id="sn-all-title">All classes</h2>
            <ul className="sn-list">
              {playlists.map((p) => {
                const info = describeClass(p);
                return (
                  <li key={p.id}>
                    <Link to={classUrl(p.id)} aria-current={p.id === current.id ? 'page' : undefined}>
                      <b>{formatDate(p.class_date, { month: 'short', day: 'numeric', year: 'numeric' })}</b>
                      {info.name}
                      <span>{[info.studio, `${(p.tracks || []).length} songs`].filter(Boolean).join(' · ')}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </>
    );
  }

  return (
    <div className="sn">
      <div className="sn-wrap">
        <header className="sn-header">
          <Link to="/" className="sn-brand">Spinning Ninja</Link>
          <SearchBox playlists={playlists} />
        </header>

        <section className="sn-hero">
          <div>
            <h1>What did we ride to?</h1>
            <p>Every song from every class, in the order we rode to it.</p>
          </div>
          <div className="sn-svc">
            <span id="sn-svc-label" className="sn-svc-label">Open songs in</span>
            <div className="sn-seg" role="group" aria-labelledby="sn-svc-label">
              {SERVICES.map((s) => (
                <button key={s} type="button" aria-pressed={s === service} onClick={() => pickService(s)}>{s}</button>
              ))}
            </div>
          </div>
        </section>

        {body}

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

export default Homepage;
