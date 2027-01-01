import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout from './SiteLayout';

// Placeholders so the header links work. Real content comes in a later change.
function InfoPage({ title, children }) {
  useEffect(() => { document.title = `${title} · Spinning Ninja`; }, [title]);
  return (
    <SiteLayout>
      <main className="sn-info">
        <h1>{title}</h1>
        {children}
        <Link to="/" className="sn-back">← Back to the latest class</Link>
      </main>
    </SiteLayout>
  );
}

export function AboutPage() {
  return (
    <InfoPage title="About Malcolm">
      <p>Malcolm teaches indoor cycling in San Francisco. More about him, and where and when he teaches, is coming soon.</p>
    </InfoPage>
  );
}

export function NewsletterPage() {
  return (
    <InfoPage title="Newsletter">
      <p>A monthly note from Malcolm with new playlists and class news. Signing up is coming soon.</p>
    </InfoPage>
  );
}
