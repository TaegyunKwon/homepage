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

The home route pairs five portfolio sections with a scrolling piano. The inner pages share its navigation, with an opt-in piano that follows reading progress. Edit the text in `app/page.tsx`, the score and scheduler in `components/piano.ts`, and the 3D poses in `components/stage.ts`. The current score spans four transitions of eight steps each. Keep the section count, number of poses and score length in sync.

Use a wheel, touch scroll, or **Scroll to play** to start. If the browser blocks playback, press **Tap to play**. Scrolling back through the same positions should retrace the melody while the accompaniment keeps time. Check the onscreen keyboard, volume, mute and navigation away from the page. Browsers without WebGL 2 show a still render from the opening scene.

The piano samples come from Alexander Holm’s Salamander Grand Piano V3. See [credits and modifications](public/piano/credits.txt).


## Publication notes

Keep titles, authors, venues, and links in `data/publications.json` so the website and CV stay in sync. The website matches the end of the first paper URL against the keys in `app/publications/notes.ts`. Use that file for plain-language notes based on the linked abstracts and for related projects or performances. The filters use `q`, `type`, and `year` in the URL. For example, `/publications?q=Dialogue` opens a single paper with its note expanded.
