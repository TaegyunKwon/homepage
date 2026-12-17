import Link from 'next/link';
import { notFound } from 'next/navigation';
import { artProjects } from '../artProjectsData';
import { PageEnd } from '../../../components/Chapter';
import Gallery from './Gallery';
import styles from '../../../styles/ArtProject.module.css';

type Props = { params: { id: string } };
export function generateMetadata({ params }: Props) {
  const work = artProjects.find((p) => p.id === params.id);
  return { title: work ? work.title + ' — Taegyun Kwon' : 'Art — Taegyun Kwon' };
}

export default function ArtProjectDetail({ params }: Props) {
  const index = artProjects.findIndex((p) => p.id === params.id);
  if (index < 0) notFound();
  const project = artProjects[index];
  const next = artProjects[(index + 1) % artProjects.length];
  return (
    <main className="inner">
      <div className={styles.bar}>
        <Link href="/art">← All works</Link>
        <span>
          {String(index + 1).padStart(2, '0')} / {artProjects.length}
        </span>
      </div>
      <article className={styles.work}>
        <div className={styles.copy}>
          <p className="mono">{project.date}</p>
          <h1>{project.title}</h1>
          <p className={styles.meta}>{project.venue}</p>
          <p>{project.description}</p>
          <h2 className="mono">My role</h2>
          <p>{project.detailedRole}</p>
          <div className={styles.media}>
            {project.media?.map((item) => (
              <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer">
                {item.title} ↗
              </a>
            ))}
            {project.id === 'xspace' && (
              <Link href="/publications?q=Dialogue">Read the research note →</Link>
            )}
            {project.id === 'con-amore' && (
              <Link href="/projects#real-time-audiovisual">How the piano follows a cue →</Link>
            )}
            {project.id === 'ai-piano-duet' && (
              <Link href="/projects#expressive-music">Explore VirtuosoNet →</Link>
            )}
          </div>
        </div>
        <Gallery images={project.images} />
      </article>
      <PageEnd href={'/art/' + next.id} label={'Next · ' + next.title} />
    </main>
  );
}
export function generateStaticParams() {
  return artProjects.map(({ id }) => ({ id }));
}
