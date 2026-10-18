# Raw pieces: how to remove it

With "Show raw GeoLife" on and a trajectory selected, the map draws the selected trajectory's raw `.plt` file from the parquet, split up:

- **solid amber:** the stretch the selected trajectory was cut from, under its white line (shows when the filtered data is hidden)
- **violet:** the backend's other trajectories cut from the same file
- **dashed amber:** stretches the backend dropped: the links across its splits, and pieces under 100 points

Before this, the map drew the whole raw file in solid amber from the tiles.

Every change is marked with a `REVERT: raw-pieces` comment: `grep -rn "REVERT: raw-pieces" src`.

## To go back to the previous setup

1. Delete `src/components/map/use-raw-pieces.ts`.
2. `src/lib/raw.ts`: delete `RawPiece` and `getRawPieces` (everything below `getRawEnds`).
3. `src/app/page.tsx`:
   - remove `getRawPieces` from the `@/lib/raw` import
   - delete the `rawPieces` constant
   - replace the `rawPieces={rawPieces}` prop on `<MapView>` with `rawId={rawId}`
4. `src/components/map/map.tsx`:
   - remove the `useRawPieces` and `RawPiece` imports, the `rawPieces` prop and its type, and the `useRawPieces(...)` call
   - add back the `rawId` prop, typed `rawId: number | null`, with the comment `// The raw GeoLife trajectory the selected one was cut from (see getRawId)`
   - pass it on: `useApplyLayerSettings(mapRef, loaded, view, selected?.id ?? null, rawId);`
5. `src/components/map/use-layer-settings.ts`:
   - add a last parameter `rawId: number | null` to `useApplyLayerSettings`
   - in the `raw-line` filter, change `-1` back to `rawId ?? -1`, and add `rawId` to that effect's dependency list
   - restore the comment above it: `// With a selection, only the raw trajectory it was cut from (none if unknown)`
6. `src/components/map/layer-controls.tsx`: delete the legend block under the "Show raw GeoLife" checkbox, and the `OTHER_PIECE_COLOR` import.
7. Delete this file.

Then run `bun run typecheck` and `bun run lint`.
