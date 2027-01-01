import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import SiteLayout, { classUrl } from './SiteLayout';
import { SERVICES, describeClass, formatDate, mmss, playTarget, splitMix } from './classData';

const SERVICE_KEY = 'sn.service';
const ART = ['#C9D2FF', '#E8D4F5', '#FFD9C2', '#CDEBD9', '#FFF0B3'];

export function songUrl(slug) {
  return `/songs/${slug}`;
}

export function artistUrl(slug) {
  return `/artists/${slug}`;
}

// "Chris Lake, Nathan Nicholson" with each name linking to its artist page.
export function ArtistLinks({ track, className }) {
  const list = track.artists || [];
  if (!list.length) return <span className={className}>{track.artist}</span>;
  return (
    <span className={className}>
      {list.map((a, i) => (
        <React.Fragment key={a.slug}>
          {i > 0 && ', '}
          <Link to={artistUrl(a.slug)}>{a.name}</Link>
        </React.Fragment>
      ))}
    </span>
  );
}

function artFor(text) {
  let h = 0;
  for (let i = 0; i < (text || '').length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 997;
  return ART[h % ART.length];
}

function where(play) {
  if (play.section === 'backup') return 'Backup song';
  const part = play.section === 'warmup' ? 'warm-up' : 'the ride';
  return `Song ${play.number} · ${part}${play.start != null ? `, at ${mmss(play.start)}` : ''}`;
}

function useLibrary(kind, slug) {
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    setState('loading');
    axios.get(`/api/library/${kind}/${slug}`)
      .then((res) => { setData(res.data); setState('ok'); })
      .catch((e) => setState(e.response && e.response.status === 404 ? 'missing' : 'error'));
    window.scrollTo(0, 0);
  }, [kind, slug]);
  return [data, state];
}

function Status({ state, what }) {
  if (state === 'loading') return <div className="sn-state" role="status">Loading…</div>;
  if (state === 'missing') {
    return (
      <div className="sn-state">
        <strong>We can’t find that {what}.</strong>
        <Link to="/" style={{ textDecoration: 'underline' }}>See the latest class</Link>
      </div>
    );
  }
  return <div className="sn-state" role="alert">Something went wrong loading this {what}. Please try again in a moment.</div>;
}

function PlaysTable({ plays }) {
  return (
    <div className="sn-lib-table">
      {plays.map((p) => (
        <Link key={`${p.playlist_id}-${p.number}`} to={classUrl(p.playlist_id)} className="sn-lib-play">
          <b>{formatDate(p.class_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</b>
          <span>{describeClass({ title: p.playlist_title, class_date: p.class_date }).name}</span>
          <span className="sn-lib-muted">{where(p)}</span>
          <span className="sn-lib-open">Open class →</span>
        </Link>
      ))}
    </div>
  );
}

export function SongPage() {
  const { slug } = useParams();
  const [song, state] = useLibrary('songs', slug);
  const service = (() => {
    const saved = window.localStorage.getItem(SERVICE_KEY);
    return SERVICES.includes(saved) ? saved : 'Spotify';
  })();

  useEffect(() => {
    if (song) document.title = `${song.title} · Spinning Ninja`;
  }, [song]);

  if (state !== 'ok') return <SiteLayout><Status state={state} what="song" /></SiteLayout>;

  const { title, mix } = splitMix(song.title);
  const target = playTarget(song, service);
  const meta = [
    song.duration ? mmss(song.duration) : null,
    song.bpm ? `${song.bpm} BPM` : null,
    song.genre,
    song.release_year ? String(song.release_year) : null,
  ].filter(Boolean).join(' · ');
  const lead = song.artists && song.artists[0];

  return (
    <SiteLayout>
      <main className="sn-lib">
        <Link to="/" className="sn-back">← Back to the latest class</Link>
        <div className="sn-lib-head">
          {song.artwork_url
            ? <img className="sn-lib-art" src={song.artwork_url} alt="" />
            : <span className="sn-lib-art" style={{ background: artFor(song.title) }} />}
          <div style={{ minWidth: 0 }}>
            <div className="sn-lib-kind">Song</div>
            <h1>{title}</h1>
            {mix && <span className="sn-mix sn-lib-mix">{mix}</span>}
            <div className="sn-lib-artists"><ArtistLinks track={song} /></div>
            {meta && <div className="sn-lib-meta">{meta}</div>}
            <div className="sn-lib-actions">
              {target.links.map((l) => (
                <a key={l.service} className="sn-play sn-play-solid" href={l.url} target="_blank" rel="noopener noreferrer">▶ {l.service}</a>
              ))}
              {target.links.length === 0 && (
                <a className="sn-play sn-play-line" href={target.url} target="_blank" rel="noopener noreferrer">Search {service}</a>
              )}
            </div>
            <p className="sn-fineprint" style={{ margin: '12px 0 0' }}>
              Many of Malcolm’s mixes are only sold on DJ stores. A streaming service may only have the shorter radio edit.
            </p>
          </div>
        </div>

        <section className="sn-section">
          <h2>Played in {song.plays.length} class{song.plays.length === 1 ? '' : 'es'}</h2>
          <PlaysTable plays={song.plays} />
        </section>

        {lead && song.more_by_artist.length > 0 && (
          <section className="sn-section">
            <h2>More by {lead.name} in class</h2>
            <div className="sn-lib-cards">
              {song.more_by_artist.map((m) => (
                <Link key={m.slug} to={songUrl(m.slug)} className="sn-lib-card">
                  <span className="sn-lib-card-art" style={{ background: artFor(m.title) }} />
                  <span>
                    <b>{m.title}</b>
                    <small>{m.artist}{m.last_played ? ` · ${formatDate(m.last_played, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </SiteLayout>
  );
}

export function ArtistPage() {
  const { slug } = useParams();
  const [artist, state] = useLibrary('artists', slug);

  useEffect(() => {
    if (artist) document.title = `${artist.name} · Spinning Ninja`;
  }, [artist]);

  if (state !== 'ok') return <SiteLayout><Status state={state} what="artist" /></SiteLayout>;

  const initials = artist.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const last = artist.classes[0];

  return (
    <SiteLayout>
      <main className="sn-lib">
        <Link to="/" className="sn-back">← Back to the latest class</Link>
        <div className="sn-lib-head" style={{ alignItems: 'center' }}>
          <span className="sn-lib-avatar" aria-hidden="true">{initials}</span>
          <div>
            <div className="sn-lib-kind">Artist</div>
            <h1>{artist.name}</h1>
            <div className="sn-lib-meta">
              {artist.songs.length} song{artist.songs.length === 1 ? '' : 's'} in {artist.classes.length} class{artist.classes.length === 1 ? '' : 'es'}
              {last ? ` · last played ${formatDate(last.class_date, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
            </div>
          </div>
        </div>

        <section className="sn-section">
          <h2>Songs Malcolm has played</h2>
          <div className="sn-lib-table">
            {artist.songs.map((s) => {
              const others = (s.artists || []).filter((a) => a.slug !== artist.slug);
              return (
                <div key={s.slug} className="sn-lib-song">
                  <span className="sn-lib-card-art" style={{ background: artFor(s.title) }} />
                  <span style={{ minWidth: 0 }}>
                    <Link to={songUrl(s.slug)} className="sn-lib-song-title">{s.title}</Link>
                    {others.length > 0 && (
                      <small>with {others.map((a, i) => (
                        <React.Fragment key={a.slug}>{i > 0 && ', '}<Link to={artistUrl(a.slug)}>{a.name}</Link></React.Fragment>
                      ))}</small>
                    )}
                  </span>
                  <span className="sn-lib-muted">{s.duration ? mmss(s.duration) : ''}</span>
                  <span className="sn-lib-muted">
                    {s.plays.map((p) => formatDate(p.class_date, { month: 'short', day: 'numeric', year: 'numeric' })).join(' · ')}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="sn-section">
          <h2>Classes with {artist.name}</h2>
          <div className="sn-lib-cards">
            {artist.classes.map((c) => (
              <Link key={c.playlist_id} to={classUrl(c.playlist_id)} className="sn-lib-card">
                <span>
                  <b>{formatDate(c.class_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</b>
                  <small>{describeClass({ title: c.playlist_title, class_date: c.class_date }).name} · {c.song_count} song{c.song_count === 1 ? '' : 's'}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </SiteLayout>
  );
}
