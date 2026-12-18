import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const RUNTIME_DIR = path.join(process.cwd(), "runtime");
const SESSION_STATE_FILE = path.join(RUNTIME_DIR, "sessions.json");
const ACTIONS_FILE = path.join(process.cwd(), "actions_log.jsonl");

interface Session {
  session_id: string;
  student_id: string;
  start: string;
  status: string;
  [key: string]: unknown;
}

function loadData<T>(filename: string): T {
  const filePath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
}

export const students = loadData<any[]>("students.json");
export const parents = loadData<any[]>("parents.json");
export const coaches = loadData<any[]>("coaches.json");
export const roadmaps = loadData<any[]>("roadmaps.json");
export const progressLogs = loadData<any[]>("progress_logs.json");
export const faqs = loadData<any[]>("faqs.json");
export const meta = loadData<{ now: string; timezone: string }>("meta.json");

// Keep the original dataset separate from runtime changes.
const originalSessions = loadData<Session[]>("sessions.json");

fs.mkdirSync(RUNTIME_DIR, { recursive: true });

const savedSessions: Session[] = fs.existsSync(SESSION_STATE_FILE)
  ? JSON.parse(fs.readFileSync(SESSION_STATE_FILE, "utf-8"))
  : JSON.parse(JSON.stringify(originalSessions));

export const sessions: Session[] = savedSessions;

export function saveSessions(): void {
  fs.writeFileSync(
    SESSION_STATE_FILE,
    JSON.stringify(sessions, null, 2),
    "utf-8"
  );
}

export function logAction(action: Record<string, unknown>): void {
  fs.appendFileSync(
    ACTIONS_FILE,
    JSON.stringify(action) + "\n",
    "utf-8"
  );
}

export function resetData(): void {
  sessions.splice(
    0,
    sessions.length,
    ...JSON.parse(JSON.stringify(originalSessions))
  );

  saveSessions();

  fs.writeFileSync(ACTIONS_FILE, "", "utf-8");
}
