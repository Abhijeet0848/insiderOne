const jobsList = document.getElementById("jobs");
const jobsEmpty = document.getElementById("jobs-empty");
const savedList = document.getElementById("saved-jobs");
const savedEmpty = document.getElementById("saved-empty");
const savedCount = document.getElementById("saved-count");
const searchInput = document.getElementById("search");
const errorBanner = document.getElementById("error");

let allJobs = [];
let savedJobs = [];
let latestQueryId = 0;

function showError(message = "") {
  errorBanner.textContent = message;
  errorBanner.hidden = !message;
}

function formatJobText(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function createJobItem(job, { label, className = "", disabled = false, onClick }) {
  const li = document.createElement("li");

  const text = document.createElement("span");
  text.textContent = formatJobText(job);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (className) button.className = className;
  button.disabled = disabled;
  button.addEventListener("click", () => onClick(button));

  li.append(text, button);
  return li;
}

async function requestJson(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

function renderSaved() {
  savedCount.textContent = String(savedJobs.length);
  savedEmpty.hidden = savedJobs.length > 0;
  savedList.innerHTML = "";

  for (const job of savedJobs) {
    savedList.append(
      createJobItem(job, {
        label: "Remove",
        className: "remove",
        onClick: (button) => handleRemove(job.id, button),
      }),
    );
  }
}

function renderJobs() {
  const savedIds = new Set(savedJobs.map((job) => job.id));
  jobsEmpty.hidden = allJobs.length > 0;
  jobsList.innerHTML = "";

  for (const job of allJobs) {
    const isSaved = savedIds.has(job.id);
    jobsList.append(
      createJobItem(job, {
        label: isSaved ? "Saved" : "Save",
        disabled: isSaved,
        onClick: (button) => handleSave(job.id, button),
      }),
    );
  }
}

async function loadJobsList(query = "") {
  const queryId = ++latestQueryId;
  const jobs = await requestJson(`/api/jobs?q=${encodeURIComponent(query)}`);
  if (queryId !== latestQueryId) return;
  allJobs = jobs;
  renderJobs();
}

async function loadSavedList() {
  savedJobs = await requestJson("/api/saved");
  renderSaved();
  renderJobs();
}

async function handleSave(jobId, button) {
  showError("");
  button.disabled = true;
  try {
    await requestJson("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    await loadSavedList();
  } catch (err) {
    showError(err.message);
    renderJobs();
  }
}

async function handleRemove(jobId, button) {
  showError("");
  button.disabled = true;
  try {
    await requestJson(`/api/saved/${encodeURIComponent(jobId)}`, {
      method: "DELETE",
    });
    await loadSavedList();
  } catch (err) {
    showError(err.message);
    renderSaved();
  }
}

searchInput.addEventListener("input", () => {
  showError("");
  loadJobsList(searchInput.value).catch((err) => showError(err.message));
});

Promise.all([loadJobsList(), loadSavedList()]).catch((err) => showError(err.message));
