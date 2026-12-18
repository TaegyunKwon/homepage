import Link from 'next/link';
import { HomeNavigation } from '../components/Performance';
import styles from '../styles/Home.module.css';

const chapters = [
  {
    title: 'Taegyun Kwon',
    label: '',
    description: (
      <>
        I believe <em>music</em> is something
        <br />
        we can understand.
      </>
    ),
  },
  {
    title: 'About',
    label: '02 / Background',
    description: (
      <>
        I studied physics and music computing at KAIST. Today I’m a music AI researcher, an amateur
        pianist, and the CEO of <Link href="/projects#sori">SORI</Link>.
      </>
    ),
    href: '/about',
    action: 'More about me',
  },
  {
    title: 'Publications',
    label: '03 / Research',
    description:
      'A pianist can change the meaning of a phrase by holding one note a little longer. How much of that choice can a computer hear?',
    href: '/publications',
    action: 'Browse publications',
  },
  {
    title: 'Projects',
    label: '04 / Technology',
    description:
      'A flutist can tell a pianist when to begin before either plays a note. My collaborators and I taught a computer to read that cue.',
    href: '/projects',
    action: 'Explore projects',
  },
  {
    title: 'Art',
    label: '05 / Performance',
    description:
      'At X-Space, a computer listened to a pianist and answered on a second piano. I directed the music, visuals, and AI interaction.',
    href: '/art',
    action: 'View performances',
  },
];

export default function Home() {
  return (
    <main className={styles.main} id="main-content">
      <HomeNavigation names={chapters.map((c) => (c.href ? c.title : 'Intro'))} />
      {chapters.map(({ title, label, description, href, action }, index) => (
        <section
          className={styles.chapter}
          key={title}
          id={href?.slice(1) || 'intro'}
          aria-labelledby={`title-${index}`}
        >
          <div className={styles.copy}>
            {label && <p className={styles.label}>{label}</p>}
            {href ? (
              <>
                <h2 id={`title-${index}`} className={styles.heading}>
                  {title}
                </h2>
                <p className={styles.detail}>{description}</p>
              </>
            ) : (
              <>
                <h1 id="title-0" className={styles.statement}>
                  {description}
                </h1>
                <p className={styles.byline}>{title}</p>
              </>
            )}
            {href && (
              <Link className={styles.action} href={href}>
                {action} <span aria-hidden="true">↗</span>
              </Link>
            )}
            {href === '/art' && (
              <a className={styles.github} href="https://github.com/TaegyunKwon">
                GitHub ↗
              </a>
            )}
          </div>
        </section>
      ))}
    </main>
  );
}
