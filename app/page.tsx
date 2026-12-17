import Link from 'next/link';
import { HomeNavigation } from '../components/Performance';
import styles from '../styles/Home.module.css';

const chapters = [
  {
    title: 'Taegyun Kwon',
    label: '',
    description: (
      <>
        Music AI researcher, pianist,
        <br />
        and CEO at <Link href="/projects#sori">SORI</Link>.
      </>
    ),
  },
  {
    title: 'About',
    label: '02 / Background',
    description:
      'I lead SORI, where we build tools for listening to, transcribing, and editing music. I studied physics and music computing at KAIST.',
    href: '/about',
    action: 'More about me',
  },
  {
    title: 'Publications',
    label: '03 / Research',
    description:
      'What makes a performance expressive? I study how timing, touch, and movement shape the way a score sounds.',
    href: '/publications',
    action: 'Browse publications',
  },
  {
    title: 'Projects',
    label: '04 / Technology',
    description:
      'An AI accompanist has to know when to come in. My collaborators and I use gesture and sound to follow musicians as they play.',
    href: '/projects',
    action: 'Explore projects',
  },
  {
    title: 'Art',
    label: '05 / Performance',
    description:
      'At X-Space, a human pianist performed a duet with AI. I directed the music, visuals, and AI interaction.',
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
              <h2 id={`title-${index}`} className={styles.heading}>
                {title}
              </h2>
            ) : (
              <h1 id="title-0" className={styles.title}>
                Taegyun <em>Kwon</em>
              </h1>
            )}
            <p className={href ? styles.detail : styles.role}>{description}</p>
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
