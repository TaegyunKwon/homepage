import { PageEnd } from '../../components/Chapter';
import Archive from './Archive';
export const metadata = {
  title: 'Publications — Taegyun Kwon',
  description:
    'Search Taegyun Kwon’s papers, workshop presentations, and demos on music information retrieval and piano performance.',
};
export default function Publications() {
  return (
    <main className="inner">
      <Archive />
      <PageEnd label="Projects" href="/projects" />
    </main>
  );
}
