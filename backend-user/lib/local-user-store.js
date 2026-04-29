import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ObjectId } from "mongodb";

const currentFilePath = fileURLToPath(import.meta.url);
const backendRoot = path.resolve(path.dirname(currentFilePath), "..");
const dataDir = path.join(backendRoot, ".local-data");
const usersFile = path.join(dataDir, "users.json");

async function ensureDataFile() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    await fs.access(usersFile);
  } catch {
    await fs.writeFile(usersFile, "[]", "utf8");
  }
}

async function readUsers() {
  await ensureDataFile();
  const raw = await fs.readFile(usersFile, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeUsers(users) {
  await ensureDataFile();
  await fs.writeFile(usersFile, JSON.stringify(users, null, 2), "utf8");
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

export async function findLocalUserByEmail(email) {
  const users = await readUsers();
  return users.find((user) => String(user.email || "").toLowerCase() === String(email || "").toLowerCase()) || null;
}

export async function findLocalUserById(id) {
  const users = await readUsers();
  return users.find((user) => String(user._id || "") === String(id || "")) || null;
}

export async function createLocalUser(newUser) {
  const users = await readUsers();
  const email = String(newUser.email || "").toLowerCase();
  const studentNumber = String(newUser.studentNumber || "");
  const rfidNumber = String(newUser.rfidNumber || "");

  const duplicate = users.find(
    (user) =>
      String(user.email || "").toLowerCase() === email ||
      String(user.studentNumber || "") === studentNumber ||
      (rfidNumber && String(user.rfidNumber || "") === rfidNumber),
  );
  if (duplicate) {
    const error = new Error("Duplicate user");
    error.code = 11000;
    error.duplicateKey = rfidNumber && String(duplicate.rfidNumber || "") === rfidNumber ? "rfidNumber" : "emailOrStudent";
    throw error;
  }

  const savedUser = { ...newUser, _id: new ObjectId().toString() };
  users.push(savedUser);
  await writeUsers(users);
  return savedUser;
}
