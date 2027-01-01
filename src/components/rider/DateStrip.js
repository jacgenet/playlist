import React, { useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { classUrl } from './SiteLayout';
import { describeClass, formatDate } from './classData';

function monthKey(d) {
  return d ? `${d.getUTCFullYear()}-${d.getUTCMonth()}` : 'none';
}

// Same reading as formatDate, which shows class dates in UTC so they don't shift a day.
function toDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// A row of date chips, oldest on the left, scrolled so the open class is in view,
// plus a "Jump to" month picker. Replaces the side rail and the recent-class cards.
function DateStrip({ playlists, current }) {
  const navigate = useNavigate();
  const scroller = useRef(null);

  const items = useMemo(() => {
    const sorted = [...playlists].sort((a, b) => {
      const da = toDate(a.class_date);
      const db = toDate(b.class_date);
      return (da ? da.getTime() : 0) - (db ? db.getTime() : 0);
    });
    let lastMonth = null;
    return sorted.map((p) => {
      const d = toDate(p.class_date);
      const mk = monthKey(d);
      const showMonth = mk !== lastMonth;
      lastMonth = mk;
      return {
        p,
        month: showMonth ? (d ? formatDate(p.class_date, { month: 'short', year: 'numeric' }) : 'No date') : null,
        weekday: d ? formatDate(p.class_date, { weekday: 'short' }) : '',
        day: d ? formatDate(p.class_date, { day: 'numeric' }) : '?',
        label: `${formatDate(p.class_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}: ${describeClass(p).name}`,
      };
    });
  }, [playlists]);

  // Months for "Jump to", newest first. Each goes to the latest class that month.
  const months = useMemo(() => {
    const seen = new Map();
    [...items].reverse().forEach(({ p }) => {
      const d = toDate(p.class_date);
      if (!d) return;
      const mk = monthKey(d);
      if (!seen.has(mk)) seen.set(mk, { key: mk, id: p.id, label: formatDate(p.class_date, { month: 'long', year: 'numeric' }) });
    });
    return [...seen.values()];
  }, [items]);

  const currentMonth = monthKey(toDate(current.class_date));

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const chip = box.querySelector('[aria-current="page"]');
    if (!chip) return;
    box.scrollLeft = chip.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2;
  }, [current.id, items.length]);

  const nudge = (dir) => {
    const box = scroller.current;
    if (box) box.scrollBy({ left: dir * box.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <nav className="sn-strip" aria-label="Classes by date">
      <button type="button" className="sn-strip-arrow" aria-label="Earlier classes" onClick={() => nudge(-1)}>‹</button>
      <div className="sn-strip-scroll" ref={scroller}>
        {items.map(({ p, month, weekday, day, label }) => (
          <React.Fragment key={p.id}>
            {month && <span className="sn-strip-month" aria-hidden="true">{month}</span>}
            <Link
              to={classUrl(p.id)}
              className="sn-strip-chip"
              aria-label={label}
              title={describeClass(p).name}
              aria-current={p.id === current.id ? 'page' : undefined}
            >
              <span>{weekday}</span>
              <b>{day}</b>
            </Link>
          </React.Fragment>
        ))}
      </div>
      <button type="button" className="sn-strip-arrow" aria-label="Later classes" onClick={() => nudge(1)}>›</button>
      {months.length > 1 && (
        <label className="sn-jump">
          <span>Jump to</span>
          <select
            value={months.some((m) => m.key === currentMonth) ? currentMonth : ''}
            onChange={(e) => {
              const m = months.find((x) => x.key === e.target.value);
              if (m) navigate(classUrl(m.id));
            }}
          >
            {!months.some((m) => m.key === currentMonth) && <option value="">Pick a month</option>}
            {months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
      )}
    </nav>
  );
}

export default DateStrip;
