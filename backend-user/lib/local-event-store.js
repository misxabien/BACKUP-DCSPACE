import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ObjectId } from "mongodb";

const currentFilePath = fileURLToPath(import.meta.url);
const backendRoot = path.resolve(path.dirname(currentFilePath), "..");
const dataDir = path.join(backendRoot, ".local-data");
const eventsFile = path.join(dataDir, "events.json");

async function ensureDataFile() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    await fs.access(eventsFile);
  } catch {
    await fs.writeFile(eventsFile, "[]", "utf8");
  }
}

async function readEvents() {
  await ensureDataFile();
  const raw = await fs.readFile(eventsFile, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeEvents(events) {
  await ensureDataFile();
  await fs.writeFile(eventsFile, JSON.stringify(events, null, 2), "utf8");
}

export function isDbConnectionError(details) {
  const value = String(details || "");
  return (
    value.includes("SSL routines") ||
    value.includes("tlsv1 alert internal error") ||
    value.includes("SSL alert number 80") ||
    value.includes("querySrv") ||
    value.includes("ENOTFOUND") ||
    value.includes("ECONNREFUSED") ||
    value.includes("authentication failed")
  );
}

export async function createLocalEvent(newEvent) {
  const events = await readEvents();
  const savedEvent = { ...newEvent, _id: new ObjectId().toString() };
  events.unshift(savedEvent);
  await writeEvents(events);
  return savedEvent;
}

export async function listLocalEvents(filters = {}) {
  const events = await readEvents();
  const search = String(filters.search || "").trim().toLowerCase();
  const department = String(filters.department || "").trim().toLowerCase();
  const submittedByEmail = String(filters.submittedByEmail || "").trim().toLowerCase();
  const status = String(filters.status || "").trim().toLowerCase();

  return events
    .filter((event) => {
      if (status && status !== "all" && String(event.status || "").toLowerCase() !== status) {
        return false;
      }
      if (department && String(event.department || "").toLowerCase() !== department) {
        return false;
      }
      if (submittedByEmail && String(event.submittedByEmail || "").toLowerCase() !== submittedByEmail) {
        return false;
      }
      if (!search) {
        return true;
      }
      const title = String(event.title || "").toLowerCase();
      const venue = String(event.venue || "").toLowerCase();
      const requester = String(event.requester || "").toLowerCase();
      return title.includes(search) || venue.includes(search) || requester.includes(search);
    })
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function getLocalEventById(id) {
  const events = await readEvents();
  return events.find((event) => String(event._id || "") === String(id || "")) || null;
}
