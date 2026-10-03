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

## Building the data

The app compares MLSimp-simplified trajectories (`public/data/MLSimp/*.pickle`) with their originals. The map tiles are made with [tippecanoe](https://github.com/felt/tippecanoe), which doesn't run natively on Windows, so the whole build runs in Docker.

Prerequisites:

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running)
- The MLSimp pickles in `public/data/MLSimp`
- The GeoLife dataset extracted to `public/data/Geolife/Data` (to rebuild the originals)

Build the Docker image (once per machine, and again when `docker/tippecanoe.Dockerfile` changes):

```bash
bun run tiles:image
```

Then build everything (about 6 minutes):

```bash
bun run mlsimp:build
```

This runs `src/scripts/mlsimp-tiles.sh`, which:

1. Runs `src/scripts/mlsimp-to-geojson.py` to convert each pickle (lists of `[lon, lat, unix_time]` points) and rebuild the originals, writing to `public/data/build/mlsimp/`:
   - `<name>.geojsonl`: input for tippecanoe
   - `<name>.summaries.json`: one row per trajectory, for the table
   - `<name>.tracks.json`: every trajectory's points with times, for playback
2. Tiles each file to `public/tiles/mlsimp/<name>.pmtiles`, with lines in layer `tracks` and every point in layer `points`. Tippecanoe's own line simplification is turned off for the MLSimp files, so the lines appear exactly as MLSimp simplified them. The tiles are only moved into `public/` once every file built, so an interrupted run never leaves a broken file behind.

Trajectory `id` *i* (its position in the pickle) is the same trajectory in every file. Lines have the properties `id`, `points`, `start` and `end` (unix time); points have `id`, `index`, `points` and `time`.

### The originals

`original.*` holds the unsimplified trajectories (~1000 points each), rebuilt from the raw GeoLife files: the original of trajectory *i* is the run of raw points from its first to its last simplified point, which MLSimp always keeps. The pickles' timestamps are 1–2 hours behind the raw GeoLife UTC times (Danish local time), so the matching tries both offsets. The original's points are only drawn from zoom 11, except each trajectory's start and end.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
