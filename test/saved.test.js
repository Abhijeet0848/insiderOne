import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadJobs } from "../lib/jobs.js";
import {
  addSavedJob,
  loadSavedIds,
  removeSavedJob,
  resolveSavedJobs,
} from "../lib/saved.js";
import { createApp } from "../server.js";

const tempDirs = [];

async function makeTempSavedPath() {
  const dir = await mkdtemp(join(tmpdir(), "job-board-test-"));
  tempDirs.push(dir);
  return join(dir, "saved.json");
}

async function startServer(savedPath) {
  const app = createApp({ savedPath });
  await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
  const { port } = app.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => app.close((err) => (err ? reject(err) : resolve()))),
  };
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    await rm(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe("saved jobs storage", () => {
  test("returns empty list when saved file does not exist", async () => {
    const savedPath = await makeTempSavedPath();
    assert.deepEqual(await loadSavedIds(savedPath), []);
  });

  test("saves once, deduplicates, ignores unknown jobs, and removes", async () => {
    const savedPath = await makeTempSavedPath();
    const jobs = await loadJobs();

    const first = await addSavedJob(jobs, "j1", savedPath);
    assert.equal(first.created, true);
    assert.equal(first.job.id, "j1");

    const duplicate = await addSavedJob(jobs, "j1", savedPath);
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.job.id, "j1");
    assert.deepEqual(await loadSavedIds(savedPath), ["j1"]);

    const unknown = await addSavedJob(jobs, "missing-id", savedPath);
    assert.equal(unknown.job, null);
    assert.equal(unknown.created, false);
    assert.deepEqual(await loadSavedIds(savedPath), ["j1"]);

    assert.equal(await removeSavedJob("j1", savedPath), true);
    assert.equal(await removeSavedJob("j1", savedPath), false);
    assert.deepEqual(await loadSavedIds(savedPath), []);
  });

  test("handles concurrent saves without losing entries", async () => {
    const savedPath = await makeTempSavedPath();
    const jobs = await loadJobs();

    await Promise.all([
      addSavedJob(jobs, "j1", savedPath),
      addSavedJob(jobs, "j2", savedPath),
      addSavedJob(jobs, "j3", savedPath),
      addSavedJob(jobs, "j2", savedPath),
    ]);

    const ids = await loadSavedIds(savedPath);
    assert.deepEqual(ids.sort(), ["j1", "j2", "j3"]);
    assert.equal(resolveSavedJobs(jobs, [...ids, "stale-id"]).length, 3);
  });
});

describe("saved jobs HTTP API", () => {
  test("supports save, list, deduplicate, remove, and error handling", async () => {
    const savedPath = await makeTempSavedPath();
    const server = await startServer(savedPath);

    try {
      const initialRes = await fetch(`${server.baseUrl}/api/saved`);
      assert.equal(initialRes.status, 200);
      assert.deepEqual(await initialRes.json(), []);

      const saveRes = await fetch(`${server.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(saveRes.status, 201);
      const savedJob = await saveRes.json();
      assert.equal(savedJob.id, "j2");

      const dupRes = await fetch(`${server.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(dupRes.status, 200);

      const listRes = await fetch(`${server.baseUrl}/api/saved`);
      assert.equal(listRes.status, 200);
      const listed = await listRes.json();
      assert.deepEqual(
        listed.map((j) => j.id),
        ["j2"],
      );

      const unknownRes = await fetch(`${server.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "nope" }),
      });
      assert.equal(unknownRes.status, 404);
      const unknownBody = await unknownRes.json();
      assert.match(unknownBody.error, /Unknown job id/);

      const invalidBodyRes = await fetch(`${server.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad json",
      });
      assert.equal(invalidBodyRes.status, 400);

      const missingIdRes = await fetch(`${server.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(missingIdRes.status, 400);

      const deleteRes = await fetch(`${server.baseUrl}/api/saved/j2`, {
        method: "DELETE",
      });
      assert.equal(deleteRes.status, 200);
      assert.deepEqual(await deleteRes.json(), { removed: "j2" });

      const deleteMissingRes = await fetch(`${server.baseUrl}/api/saved/j2`, {
        method: "DELETE",
      });
      assert.equal(deleteMissingRes.status, 404);

      const badEncodingRes = await fetch(`${server.baseUrl}/api/saved/%E0%A4%A`, {
        method: "DELETE",
      });
      assert.equal(badEncodingRes.status, 400);

      const afterDeleteRes = await fetch(`${server.baseUrl}/api/saved`);
      assert.deepEqual(await afterDeleteRes.json(), []);
    } finally {
      await server.close();
    }
  });

  test("persists saved jobs across server restarts", async () => {
    const savedPath = await makeTempSavedPath();

    const firstServer = await startServer(savedPath);
    try {
      const res = await fetch(`${firstServer.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j6" }),
      });
      assert.equal(res.status, 201);
    } finally {
      await firstServer.close();
    }

    const secondServer = await startServer(savedPath);
    try {
      const res = await fetch(`${secondServer.baseUrl}/api/saved`);
      assert.equal(res.status, 200);
      const jobs = await res.json();
      assert.deepEqual(
        jobs.map((j) => j.id),
        ["j6"],
      );
    } finally {
      await secondServer.close();
    }
  });

  test("serves the saved jobs UI assets", async () => {
    const savedPath = await makeTempSavedPath();
    const server = await startServer(savedPath);
    try {
      const htmlRes = await fetch(`${server.baseUrl}/`);
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.match(html, /id="saved-jobs"/);

      const jsRes = await fetch(`${server.baseUrl}/app.js`);
      assert.equal(jsRes.status, 200);
      const js = await jsRes.text();
      assert.match(js, /\/api\/saved/);
    } finally {
      await server.close();
    }
  });
});
