import { Chapter, PageEnd } from '../../components/Chapter';
import Works from './Works';
import { artProjects } from './artProjectsData';

export const metadata = { title: 'Art — Taegyun Kwon' };

export default function Art() {
  return (
    <main className="inner">
      <Chapter title="Art" label="05 / Performances & installations">
        I’m drawn to the moment one performer picks up a cue from another. On stage, I work with
        musicians and dancers to give a computer a part in that exchange.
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
