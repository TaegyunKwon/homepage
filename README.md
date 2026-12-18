This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Publications and CV

The website reads `data/publications.json`. The LaTeX CV in `cv/` uses a generated copy of the same publication list. See [CV build instructions](cv/README.md).

```bash
npm run cv:sync
npm run cv:build
npm run build
```

The website build checks that `cv/publications.tex` matches the shared data. Commit the rebuilt `public/pdf/TGK_Resume.pdf` with any CV changes.

## Interactive homepage

The homepage plays Shostakovich’s Fugue in A major, Op. 87 No. 7. Scroll or touch the particles to start. If playback is blocked, press **Tap to play**. The root layout keeps one Web Audio instrument and one pair of canvases mounted across internal links and browser history. On direct visits to a reading page, sound is opt-in. Opening a new tab or reloading the document starts a separate session.

Drag across the sculpture, tap it or focus it and use number keys 1–9. The three playable radii follow the current chord over three octaves. The audio clock determines which chord to play, including during the short lookahead before a chord change. Shared tones can keep ringing. After measure 99 the score stops. The reverb fades while the instrument stays playable in A major. Scroll freely, or choose **Replay** to begin the piece again.

Open the arrow next to the sound button. **Follow scroll tempo** is off by default. When enabled it can increase the tempo by up to 6%. **Phrasing · S2P** is on by default. It uses precomputed predictions for each note of the fugue. Switch both off to hear a steady tempo of 64 half notes per minute. Phrasing shapes subject entries and overlaps and smoothly maps the source tempo changes in `data/tempo.json` to this slower performance. Use **↺ Start**, the measure slider or the entry menu to seek. Select a voice to bring it forward and select it again to restore balance. The triangle shows the inferred triad. Rings mark sounding pitch classes. See the [analysis and reproduction notes](analysis/fugue.md) for the source, method and distribution caveat.

The default particle view follows the performed notes. At each subject attack a point appears near the sounding pitch, with its distance from the centre determined by the position in the phrase. The answer in bar 5 relights the corresponding points from bar 1. The overlapping entries at bar 70 keep independent timing. Manual notes influence the particles without writing into the score. A seek or replay clears the remembered attacks. See `components/memory.ts`.

Hold or drag to gather grains and sustain a piano sample for up to 3.8 seconds. Release to damp the key and let the grains settle toward the current chord. The note can release earlier if it leaves the harmony. The particle field contracts near played pitches according to velocity, key duration and pedal. Reduced motion skips those displacements.

Open `/?light=rose` for the warm glass study. This view layers a twelve-part rose window over three stationary folds of particles. The triangle marks the current pitches. Each pitch lights the same sector across all octaves. The glass is generated once and the particle texture is cached until resize. The pitch spectrum colours the fine detail and the nearest grains. Two wider samples of the same transmission map contribute a warm reflection shared across notes. Velocity, duration and pedal shape the light, with an afterglow that halves every 7.5 seconds. See `components/rose.ts` for the WebGL 2 renderer and simplified Canvas 2D version.

Open `/?light=particles` for the original moving particle study. Open `/?light=glass` for the oblique glass study. The field starts dark. Scroll, drag or press **Play piano** to hear the first notes. Only performed notes contribute light. Each key has its own attack, release and pedal tail, plus a shared afterglow with a 7.5 second half-life. Each pitch class projects onto a fixed part of the wall. Repeated notes reinforce that projection. The key attack, velocity, release and pedal shape its brightness. A small reflection fades first, leaving a broad wash of deeper colour. Internal navigation preserves the piano and the accumulated light. Drag from left to right to play the current triad across three octaves. Both WebGL 2 and Canvas 2D keep the same fixed projection centres. Reload the plain home URL for the particle view with subject memory.

The SORI expressive S2P regression model ran offline at 128 quarter notes per minute. To prepare the input run `python3 scripts/prepare-performance.py > request.json`. Pass that request to the separately installed expressive inference tool. Run `python3 scripts/prepare-performance.py reg.json` on its output. The browser receives only predictions in score order, one row of [onset in ms, velocity, key duration in ms, pedal extension in ms] per note. Regenerate this part if the written notes change.

The shared clock follows the earliest onset of each simultaneous group with local tempo smoothing and a 32 ms limit on offsets between voices. Predicted dynamics blend with the source velocity and the existing subject envelopes. Long bass notes keep at least 84% of their duration. Disabling phrasing gives the original MIDI levels and a steady pulse. No weights or inference service are needed at playback time.

Edit text in `app/page.tsx`, the harmony and listening notes in `components/fugue.ts`, Web Audio scheduling in `components/piano.ts` and the sculpture in `components/stage.ts`. The generated score in `data/fugue.json` uses eighth notes for offsets and durations. Each event stores offset within the bar, voice, MIDI pitch, duration and velocity.

The listening guide and the sculpture share the pitch circle in `components/triangle.ts`. The middle octave plays at its three vertices. Each of the twelve fixed pitch locations emits a soft gradient. Two low-pass filters crossfade chord weights while retaining shared tones. Every played or manual note also deposits light at its pitch class. These contributions accumulate independently of the current chord, with a 260 ms rise time constant and a 7.5 s decay half-life. Display compression keeps the current triangle legible through the afterglow. In the original particle study, the clouds breathe independently of scrolling. WebGL 2 renders up to 24,000 persistent grains for each of the three voices, with a Canvas 2D approximation when acceleration is unavailable. The staff and gesture trails use the same canvas as the note markers. The layout moves the instrument to the right of a reading page or to the lower edge of a narrow screen. The wavelength mapping and shaders live in `components/light.ts` and `components/ribbons.ts`. The audio clock drives movement before entries, across four-bar phrases and at the cadence. An idle cycle keeps the form moving when sound is off. See `data/observer.json` for the source and license of the CIE samples. Web Audio measures the post-limiter mix, including the stereo room in `components/room.ts`. The listening guide provides independent Volume and Reverb controls.

The curved staff maps the opening 23 onsets to horizontal positions, staff heights and dot sizes. The gold notes can be played in the current chord. See `components/staff.ts` for the transposition and the test for complete returns of the subject. The site bundles Cormorant Garamond Light and Light Italic under the [SIL Open Font License](app/fonts/Cormorant-OFL.txt).

The piano samples come from Alexander Holm’s Salamander Grand Piano V3. See [credits and modifications](public/piano/credits.txt).


## Publication notes

Keep titles, authors, venues, and links in `data/publications.json` so the website and CV stay in sync. The website matches the end of the first paper URL against the keys in `app/publications/notes.ts`. Use that file for plain-language notes based on the linked abstracts and for related projects or performances. The filters use `q`, `type`, and `year` in the URL. For example, `/publications?q=Dialogue` opens a single paper with its note expanded.
