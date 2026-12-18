'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Chapter } from '../../components/Chapter';
import publications from '../../data/publications.json';
import { notes } from './notes';
import styles from '../../styles/Publications.module.css';

const groups = [
  ['all', 'All'],
  ['peer-reviewed', 'Journals & conferences'],
  ['abstract-workshop', 'Abstracts, workshops & demos'],
  ['domestic', 'Domestic'],
];
const years = Array.from(new Set(publications.map((p) => p.year))).sort((a, b) => a - b);
const papers = publications.map((p) => {
  const note = Object.entries(notes).find(([id]) => p.links[0]?.url.endsWith(id))?.[1];
  const aliases = [
    p.venue.includes('Society for Music') && (p.venue.startsWith('Transactions') ? 'TISMIR' : 'ISMIR'),
    p.venue.includes('Acoustics, Speech and Signal Processing') && 'ICASSP',
    p.venue.includes('Computer Music Conference') && 'ICMC',
  ].filter(Boolean);
  return { ...p, note, index: [p.title, p.authors, p.venue, p.year, ...aliases].join(' ').toLowerCase() };
});
const empty = { query: '', category: 'all', year: 0 };
type Filters = typeof empty;
function fromURL() {
  const params = new URLSearchParams(location.search);
  const category = params.get('type') || location.hash.slice(1);
  const year = Number(params.get('year'));
  return {
    query: params.get('q') || '',
    category: groups.some(([key]) => key === category) ? category : 'all',
    year: years.includes(year) ? year : 0,
  };
}

function Entry({ paper, onlyResult }: { paper: (typeof papers)[number]; onlyResult: boolean }) {
  const { title, authors, venue, links, note } = paper;
  const [message, setMessage] = useState('');
  const citation = [authors + '.', title + '.', venue, links[0]?.url].filter(Boolean).join(' ');
  async function copy() {
    try {
      await navigator.clipboard.writeText(citation);
      setMessage('Copied');
    } catch {
      setMessage('Select citation');
    }
  }
  useEffect(() => {
    if (message === 'Copied') {
      const id = setTimeout(() => setMessage(''), 2200);
      return () => clearTimeout(id);
    }
  }, [message]);
  return (
    <li className={styles.entry}>
      <h3>{title}</h3>
      <p className={styles.authors}>
        {authors.split('Taegyun Kwon').map((part, i) => (
          <span key={i}>
            {i > 0 && <strong>Taegyun Kwon</strong>}
            {part}
          </span>
        ))}
      </p>
      <p className={styles.venue}>{venue}</p>
      <div className={styles.links}>
        {links.map((link) => (
          <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
            {link.text === 'Pdf' ? 'Paper' : link.text} <span aria-hidden="true">↗</span>
          </a>
        ))}
        <button type="button" onClick={copy} aria-live="polite">
          <svg
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <rect x="5" y="5" width="9" height="9" rx="1.5" />
            <path d="M3 11H2V2H11V3" />
          </svg>
          {message || 'Copy citation'}
        </button>
      </div>
      {message === 'Select citation' && (
        <textarea
          aria-label="Citation"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={citation}
        />
      )}
      {note && (
        <details open={onlyResult}>
          <summary>Research note</summary>
          <div>
            {note.text}
            <p>
              <a href={links[0].url} target="_blank" rel="noopener noreferrer">
                Read the paper ↗
              </a>
              {note.related && <Link href={note.related[0]}>{note.related[1]} →</Link>}
            </p>
          </div>
        </details>
      )}
    </li>
  );
}
export default function Archive() {
  const [filters, setFilters] = useState(empty);
  const { query, category, year } = filters;
  useEffect(() => {
    const restore = () => setFilters(fromURL());
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch };
    setFilters(next);
    const url = new URL(location.href);
    url.hash = '';
    url.search = '';
    if (next.category !== 'all') url.searchParams.set('type', next.category);
    if (next.year) url.searchParams.set('year', String(next.year));
    if (next.query) url.searchParams.set('q', next.query);
    window.history.replaceState(null, '', url);
  }
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = papers.filter((p) => words.every((w) => p.index.includes(w)));
  const byType = matches.filter((p) => category === 'all' || p.category === category);
  const byYear = matches.filter((p) => !year || year === p.year);
  const results = byType.filter((p) => !year || p.year === year);
  const filtered = query || year || category !== 'all';
  return (
    <>
      <header className={styles.hero}>
        <Chapter label="03 / Research" title="Publications">
          I study the choices musicians make between reading a score and playing it. I look for traces
          of those choices in sound, timing, and movement.
        </Chapter>
        <div className={styles.chart} role="group" aria-label="Filter by publication year">
          <div>
            <span>Publications by year</span>
            <button onClick={() => change({ year: 0 })} disabled={!year}>
              {year ? 'Clear year ×' : 'All years'}
            </button>
          </div>
          <div className={styles.columns}>
            {years.map((y) => {
              const count = byType.filter((p) => p.year === y).length;
              return (
                <button
                  key={y}
                  onClick={() => change({ year: year === y ? 0 : y })}
                  aria-pressed={year === y}
                  aria-label={`${y}, ${count} publications`}
                  data-faded={!!year && year !== y}
                  disabled={!count && year !== y}
                >
                  <span>{count}</span>
                  {Array.from({ length: count }, (_, i) => (
                    <i key={i} />
                  ))}
                  <time>
                    <b>{String(y).slice(0, 2)}</b>
                    {String(y).slice(-2)}
                  </time>
                </button>
              );
            })}
          </div>
        </div>
      </header>
      <section aria-label="Publication list">
        <div className={styles.toolbar}>
          <div className={styles.filters} role="group" aria-label="Publication type">
            {groups.map(([key, label]) => (
              <button key={key} aria-pressed={category === key} onClick={() => change({ category: key })}>
                {label}{' '}
                <span>
                  {key === 'all' ? byYear.length : byYear.filter((p) => p.category === key).length}
                </span>
              </button>
            ))}
          </div>
          <label className={styles.search}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <circle cx="8.5" cy="8.5" r="6.5" />
              <path d="m13.3 13.3 5 5" />
            </svg>
            <input
              type="search"
              aria-label="Search by title, author, or venue"
              placeholder="Title, author, or venue"
              value={query}
              onChange={(e) => change({ query: e.target.value })}
            />
          </label>
        </div>
        <div className={styles.status} role="status">
          {results.length} {results.length === 1 ? 'publication' : 'publications'}{' '}
          {year ? 'in ' + year : ' · ' + years[0] + ' – ' + years[years.length - 1]}
          {filtered ? <button onClick={() => change(empty)}>Reset filters ×</button> : null}
        </div>
        {!results.length && (
          <p className={styles.empty}>No matches. Try another author, year, or keyword.</p>
        )}
        {years
          .slice()
          .reverse()
          .map((y) => {
            const entries = results.filter((p) => p.year === y);
            return (
              entries.length > 0 && (
                <section className={styles.year} key={y}>
                  <h2>{y}</h2>
                  <ol>
                    {entries.map((p) => (
                      <Entry key={p.title} paper={p} onlyResult={results.length === 1} />
                    ))}
                  </ol>
                </section>
              )
            );
          })}
      </section>
    </>
  );
}
