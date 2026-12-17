'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import styles from '../../styles/Art.module.css';

type Work = { id: string; title: string; role: string; year?: string; src: string; venue: string };
export default function Works({ works }: { works: Work[] }) {
  const [list, setList] = useState(false);
  return (
    <>
      <div className={styles.toolbar}>
        <span>{works.length} works</span>
        <div role="group" aria-label="Display works">
          <button aria-pressed={!list} onClick={() => setList(false)}>
            <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true">
              <path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z" />
            </svg>
            Gallery
          </button>
          <button aria-pressed={list} onClick={() => setList(true)}>
            <svg
              viewBox="0 0 16 16"
              width="15"
              height="15"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M1 3h14M1 8h14M1 13h14" />
            </svg>
            List
          </button>
        </div>
      </div>
      <ul className={list ? styles.list : styles.grid}>
        {works.map(({ id, year, role, title, src, venue }, i) => (
          <li key={id}>
            <Link href={'/art/' + id}>
              <div className={styles.cover}>
                <Image
                  src={src}
                  alt=""
                  fill
                  priority={i < 2}
                  sizes={list ? '90px' : '(max-width: 680px) 90vw, (max-width: 1460px) 44vw, 625px'}
                />
              </div>
              <div>
                <h2>{title}</h2>
                <p>{role}</p>
              </div>
              {list && <p className={styles.venue}>{venue}</p>}
              <time>{year}</time>
              <span aria-hidden="true">↗</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
