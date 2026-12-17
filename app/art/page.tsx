import { Chapter, PageEnd } from '../../components/Chapter';
import Works from './Works';
import { artProjects } from './artProjectsData';

export const metadata = { title: 'Art — Taegyun Kwon' };

export default function Art() {
  return (
    <main className="inner">
      <Chapter title="Art" label="05 / Performances & installations">
        I design performances where a flutist’s cue, a dancer’s movement, or a pianist’s touch shapes what
        the audience hears.
      </Chapter>
      <Works
        works={artProjects.map(({ id, title, role, date, images, venue }) => ({
          id,
          title,
          role,
          year: date.match(/\d{4}/)?.[0],
          src: images[0].src,
          venue,
        }))}
      />
      <PageEnd label="Home" href="/" />
    </main>
  );
}
