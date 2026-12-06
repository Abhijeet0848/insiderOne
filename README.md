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

## What was built

Saved jobs support on top of the starter app (Node 20+, zero external packages):

- **Persistence (`lib/saved.js`)**: Stores saved job IDs in `saved.json`, creates the file on first save, deduplicates repeated saves, serializes concurrent file updates with an in-memory per-file queue, and resolves full job records from `jobs.json`.
- **API (`server.js`)**:
  - `GET /api/saved`: returns the saved jobs list.
  - `POST /api/saved` with `{ "jobId": "..." }`: saves a valid job once (`201` when newly saved, `200` if already saved) and returns clear `400`/`404` JSON errors for invalid payloads or unknown job IDs.
  - `DELETE /api/saved/:jobId`: removes a job from the saved list (`200`), or returns `404` if not saved.
- **UI (`public/index.html`, `public/app.js`)**: Adds a **Save** button on each job (showing **Saved** once saved), a **Saved jobs** section on the same page with a count and empty state, and a **Remove** button on each saved job. Saved items persist across page reloads and server restarts.
- **Tests (`test/saved.test.js`)**: Covers storage logic, deduplication, concurrent writes, API validation/errors, persistence across server restarts, and UI asset serving using `node:test`.

### How to run it and the tests

```
npm start      # starts the server at http://localhost:3000
npm test       # runs all tests in test/ using Node's built-in test runner
```

### One decision and why

I stored only an array of `jobId` strings in `saved.json` and hydrated full job objects from `jobs.json` on `GET /api/saved`, instead of copying full job objects into `saved.json`. That keeps `jobs.json` as the single source of truth so updates to a job's title, location, or stipend are reflected automatically in saved jobs, while keeping `saved.json` small and easy to deduplicate.

### What I would do next

- Add atomic temp-file writes (`write` + `rename`) and corruption recovery for `saved.json`, plus user-scoped saved lists backed by a database (e.g., SQLite or Postgres) once accounts are introduced.
- Add end-to-end browser tests (e.g., clicking Save/Remove and reloading) and keyboard/toast feedback in the UI.

### Tooling note

An AI coding assistant helped draft the implementation (`lib/saved.js`, `server.js`, `public/index.html`, `public/app.js`, `test/saved.test.js`, and these README notes); all code and behavior were reviewed and verified against `npm test` and live HTTP requests.
