# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Your task

See the work sample brief on insiderOne: add saved jobs (save, list, remove),
with tests, and add a short section to this README about what you built.

## What I built

Saved jobs support on top of the starter app using Node 20+ with zero external packages:

- **Persistence (`lib/saved.js`)**: Stores saved job IDs in `saved.json`, creates the file on first save, deduplicates repeated saves, serializes concurrent file writes per file path, and resolves full job records from `jobs.json`.
- **API (`server.js`)**:
  - `GET /api/saved`: returns the saved jobs list.
  - `POST /api/saved` with `{ "jobId": "..." }`: saves a valid job once (`201` on first save, `200` if already saved) and returns clear `400`/`404` JSON errors for malformed payloads or unknown job IDs.
  - `DELETE /api/saved/:jobId`: removes a job from the saved list (`200`), or returns `404` if not saved.
- **UI (`public/index.html`, `public/app.js`)**: Adds a **Save** button on each job (changing to **Saved** once saved), a **Saved jobs** section on the same page with a count and empty state, and a **Remove** button on each saved job. Saved jobs persist across page reloads and server restarts.
- **Tests (`test/saved.test.js`)**: Covers storage logic, deduplication, concurrent writes, API validation/error responses, persistence across server restarts, and UI asset serving using `node:test`.

### How to run it and the tests

```
npm start      # starts the server at http://localhost:3000
npm test       # runs all tests in test/ using Node's built-in test runner
```

### One decision I made and why

I stored only an array of `jobId` strings in `saved.json` and hydrated full job objects from `jobs.json` on `GET /api/saved`, instead of duplicating full job payloads in `saved.json`. That keeps `jobs.json` as the single source of truth so any updates to a job's title, location, or stipend show up automatically in saved jobs, while keeping `saved.json` minimal and simple to deduplicate.

### What I would do next

- Use atomic temp-file writes (`write` + `rename`) for `saved.json`, and move storage to a database (e.g., SQLite or Postgres) with user accounts when saved lists become per-student.
- Add end-to-end browser tests covering clicking Save/Remove across page reloads.

### Tooling note

An AI coding assistant helped draft `lib/saved.js`, the `/api/saved` routes in `server.js`, the UI updates in `public/index.html` and `public/app.js`, and `test/saved.test.js`. The implementation was reviewed, adjusted for edge-case validation (malformed URL encodings, empty/invalid JSON bodies, and concurrent writes), and verified with `npm test` and live server requests.
