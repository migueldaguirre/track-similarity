# Spotify Navigator Prototype

React + Material UI prototype for exploring Spotify tracks from a local CSV file.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Make sure your dataset exists at:
   - `public/dataset.csv`
3. Start dev server:
   ```bash
   npm run dev
   ```

If your machine fails to bind on IPv6 localhost (`::1`), this project is already configured to use IPv4 localhost (`127.0.0.1`).

## Implemented behavior

- Filter panel (right sidebar) with:
  - Genre single-select (default `All genres`)
  - Mode toggle (`Any`, `Minor`, `Major`)
  - Dual-thumb min/max sliders for all requested 0-1 audio features
  - Dual-thumb min/max tempo slider
- `Apply Filters` and `Reset Filters` actions
- CSV-backed filtering and sorting in the browser
- Results limited to top 20 rows, ordered by:
  1. `popularity` descending
  2. `track_id` ascending (stable tie-breaker)
- Loading state, empty state, and summary text (`Showing 20 of X matching tracks`)
- Compact Material row-cards with:
  - Track name
  - Artists (semicolon formatted to commas)
  - Album name
  - Play action (`https://open.spotify.com/track/{track_id}`)
  - Love toggle via star icon
- Separate tab for loved tracks (`Loved Tracks`), stored in client state only

## Notes

- No auth, pagination, persistence, or text search included (prototype scope).
- For larger datasets, consider moving filtering to a backend/API.
