import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import SiteLayout, { classUrl } from './rider/SiteLayout';
import DateStrip from './rider/DateStrip';
import { ArtistLinks, songUrl } from './rider/LibraryPages';
import {
  SERVICES,
  SECTION_LABEL,
  buildRows,
  describeClass,
  formatDate,
  mmss,
  playTarget,
  summarize,
} from './rider/classData';

const SERVICE_KEY = 'sn.service';
function pad2(n) {
  return String(n).padStart(2, '0');
}

function SongRow({ row, service }) {
  const t = row.track;
  const target = playTarget(t, service);
  const at = row.section === 'backup' ? 'Backup' : mmss(row.start);
  return (
    <div className="sn-row">
      <span className="sn-n" aria-label={`Song ${row.n}`}>{pad2(row.n)}</span>
      <span className="sn-song">
        <span className="sn-song-line">
          {t.song_slug ? <Link to={songUrl(t.song_slug)} className="sn-title">{row.title}</Link> : <span className="sn-title">{row.title}</span>}
          {row.mix && <span className="sn-mix">{row.mix}</span>}
        </span>
        <ArtistLinks track={t} className="sn-artist" />
      </span>
      <span className="sn-at">{at}</span>
      <span className="sn-len">{mmss(t.duration)}</span>
      <a className="sn-play" href={target.url} target="_blank" rel="noopener noreferrer" aria-label={target.aria} title={target.aria}>
        {target.solid ? 'Play' : 'Search'}
      </a>
    </div>
  );
}

function ClassBox({ playlist, service, onService }) {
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

  const kicker = [
    formatDate(playlist.class_date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }),
    info.studio,
  ].filter(Boolean).join(' · ');
  const facts = [
    `${sum.mainCount} song${sum.mainCount === 1 ? '' : 's'}${sum.seconds ? `, ${Math.round(sum.seconds / 60)} minutes` : ''}.`,
    sum.bpmMin ? (sum.bpmMin === sum.bpmMax ? `${sum.bpmMin} BPM.` : `${sum.bpmMin} to ${sum.bpmMax} BPM.`) : null,
    sum.backups ? `${sum.backups} backup song${sum.backups === 1 ? '' : 's'}.` : null,
  ].filter(Boolean);

  return (
    <section className="sn-class" aria-labelledby="sn-class-title">
      <div className="sn-class-info">
        <div className="sn-kicker">{kicker}</div>
        <h1 id="sn-class-title">{info.name}</h1>
        <p className="sn-class-sub">{facts.map((f) => <span key={f}>{f}</span>)}</p>
        {playlist.description && <p className="sn-desc">{playlist.description}</p>}
        <div className="sn-svc">
          <span id="sn-svc-label" className="sn-svc-label">Open songs in</span>
          <div className="sn-seg" role="group" aria-labelledby="sn-svc-label">
            {SERVICES.map((s) => (
              <button key={s} type="button" aria-pressed={s === service} onClick={() => onService(s)}>{s}</button>
            ))}
          </div>
        </div>
        <div className="sn-actions">
          <button type="button" className="sn-textbtn" onClick={share}>Share</button>
          <button type="button" className="sn-textbtn" aria-expanded={showQr} onClick={() => setShowQr((v) => !v)}>QR code</button>
          {copied && <span className="sn-copied" role="status">Link copied</span>}
        </div>
        {showQr && (
          <div className="sn-qr">
            <QRCodeSVG value={shareUrl} size={168} fgColor="#16161A" bgColor="#FFFFFF" includeMargin />
            <div>
              <b>Scan to open this class</b>
              <span>Riders can point their phone camera here to get every song.</span>
              <button type="button" className="sn-textbtn" onClick={() => setShowQr(false)}>Close</button>
            </div>
          </div>
        )}
      </div>

      <div className="sn-class-songs">
        {rows.length === 0 ? (
          <div className="sn-empty">No songs in this class yet.</div>
        ) : (
          <>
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
                <button type="button" className="sn-textbtn" aria-expanded={showBackups} onClick={() => setShowBackups((v) => !v)}>
                  {showBackups ? 'Hide backup songs' : `Show ${sum.backups} backup song${sum.backups === 1 ? '' : 's'}`}
                </button>
              </div>
            )}
          </>
        )}
        <p className="sn-fineprint">
          Play opens your chosen service. If a song isn’t there, it opens another streaming service, then a search.
          Many of Malcolm’s mixes are only sold on DJ stores.
        </p>
      </div>
    </section>
  );
}

// Public home and class page. With no classId it shows the newest class.
function Homepage({ classId }) {
  const [playlists, setPlaylists] = useState([]);
  const [extra, setExtra] = useState(null); // a class opened by link that isn't in the list
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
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
  const latest = playlists[0];
  const stripClasses = current && !playlists.some((p) => p.id === current.id) ? [...playlists, current] : playlists;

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
        <DateStrip playlists={stripClasses} current={current} />
        {latest && current.id !== latest.id && (
          <Link to="/" className="sn-back">
            ← Back to the latest class ({formatDate(latest.class_date, { month: 'short', day: 'numeric', year: 'numeric' })})
          </Link>
        )}
        <ClassBox playlist={current} service={service} onService={pickService} />
      </>
    );
  }

  return (
    <SiteLayout playlists={playlists}>
      {body}
    </SiteLayout>
  );
}

export default Homepage;
