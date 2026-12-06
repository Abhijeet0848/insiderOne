// Reading and persisting saved job IDs in a JSON file.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { findJob } from "./jobs.js";

export const DEFAULT_SAVED_PATH = new URL("../saved.json", import.meta.url);

// Per-file promise queue to prevent read-modify-write races on concurrent requests.
const writeQueues = new Map();

function resolvePathKey(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath);
}

function enqueue(filePath, fn) {
  const key = resolvePathKey(filePath);
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const next = previous.then(fn, fn);
  writeQueues.set(key, next);
  return next.finally(() => {
    if (writeQueues.get(key) === next) {
      writeQueues.delete(key);
    }
  });
}

/** Load saved job IDs from disk, returning [] when the file does not exist yet. */
export async function loadSavedIds(filePath = DEFAULT_SAVED_PATH) {
  try {
    const raw = await readFile(filePath, "utf8");
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id) => typeof id === "string" && id.trim() !== ""))];
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
}

/** Persist saved job IDs as formatted JSON, creating parent directories if needed. */
export async function writeSavedIds(ids, filePath = DEFAULT_SAVED_PATH) {
  const target = filePath instanceof URL ? fileURLToPath(filePath) : filePath;
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(ids, null, 2)}\n`, "utf8");
}

/** Resolve saved IDs against the current jobs list, ignoring any stale IDs. */
export function resolveSavedJobs(jobs, savedIds) {
  return savedIds.map((id) => findJob(jobs, id)).filter(Boolean);
}

/** Save a valid jobId once (idempotent) and return { job, created }. */
export function addSavedJob(jobs, jobId, filePath = DEFAULT_SAVED_PATH) {
  return enqueue(filePath, async () => {
    const job = findJob(jobs, jobId);
    if (!job) {
      return { job: null, created: false };
    }
    const ids = await loadSavedIds(filePath);
    if (ids.includes(jobId)) {
      return { job, created: false };
    }
    ids.push(jobId);
    await writeSavedIds(ids, filePath);
    return { job, created: true };
  });
}

/** Remove a jobId from the saved list and return true if it was present. */
export function removeSavedJob(jobId, filePath = DEFAULT_SAVED_PATH) {
  return enqueue(filePath, async () => {
    const ids = await loadSavedIds(filePath);
    const nextIds = ids.filter((id) => id !== jobId);
    if (nextIds.length === ids.length) {
      return false;
    }
    await writeSavedIds(nextIds, filePath);
    return true;
  });
}
