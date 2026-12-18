# Alcovia – The Tools Behind the Assistant

A lightweight TypeScript and Express API providing eight callable tools for an AI assistant supporting students, parents, and coaches.

## Tech Stack

Node.js · TypeScript · Express.js · Zod · Jest · Supertest

## Features

- Eight tools exposed through JSON argument schemas at `GET /tools`.
- Server-side role-based and student-level authorization.
- Student, roadmap, session, progress, and FAQ retrieval.
- Session rescheduling with policy, availability, and date validation.
- Persistent coach escalation and feedback logging.
- Structured errors and a data reset endpoint.

## Project Structure

```text
data/           # Supplied JSON datasets
runtime/        # Persisted session changes
src/
  middleware/   # Authorization
  routes/       # API routes and tool discovery
  tools/        # Read and action tools
  utils/        # Data storage and errors
  server.ts
tests/          # Jest and Supertest tests
actions_log.jsonl
```

## Setup and Execution

Requirements: Node.js and npm.

```bash
npm install
npm run dev       # Development server
npm run build     # TypeScript build
npm start         # Production server
npm test          # Run automated tests
```

Server: `http://localhost:3000`

## API Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /tools` | Returns eight tool descriptions and JSON argument schemas. |
| `POST /tools/:toolName` | Validates and executes a tool. |
| `POST /reset` | Restores original session data and clears the action log. |

Example request:

```json
{
  "caller_id": "P007",
  "role": "parent",
  "args": {
    "student_id": "ST008"
  }
}
```

Success: `{"ok": true, "data": {}}`

Errors use `forbidden`, `not_found`, `invalid_request`, or `needs_clarification`.

## Available Tools

| Tool | Purpose |
|---|---|
| `list_students` | Lists accessible students; optional name filter. |
| `get_roadmap` | Retrieves a student's roadmap. |
| `list_sessions` | Lists upcoming or past sessions. |
| `get_progress` | Retrieves progress entries with optional date filters. |
| `search_faqs` | Searches role-appropriate FAQs. |
| `reschedule_session` | Reschedules an eligible future session. |
| `escalate_to_coach` | Creates a task for the assigned coach. |
| `log_feedback` | Records student-related feedback. |

## Authorization and Privacy

- Teens can access only their own records.
- Parents can access only linked students.
- Coaches can access only assigned students.
- Authorization is checked server-side before student data is accessed or modified.
- Internal notes are excluded from responses.
- FAQ results are filtered by caller role.

The API accepts `caller_id` and `role` from the calling application. In production, these values should be derived from verified authentication credentials rather than trusted directly from client input.

## Actions and Persistence

Actions are recorded in `actions_log.jsonl`. Rescheduled sessions are persisted in `runtime/sessions.json` and survive server restarts.

Rescheduling validates:
- The session is uniquely identifiable, future-dated, and scheduled.
- At least 12 hours' notice is provided.
- The new time is in the future and outside the winter break (30 December–3 January).
- The assigned mentor has no overlapping scheduled session.
- The monthly rescheduling limit is not exceeded.

Coach escalation creates a task for the assigned coach. Feedback logging creates a persistent action record.

## Dataset Findings and Assumptions

- The supplied dataset contains students, parents, coaches, roadmaps, sessions, progress logs, FAQs, and metadata.
- `meta.now` and the configured timezone are used instead of the machine clock.
- Some progress dates use `DD/MM/YYYY`, requiring explicit date parsing.
- Session ID `S057` appears more than once; ambiguous rescheduling requests require clarification.
- Cancelled sessions are excluded from upcoming sessions.
- FAQ policies conflict: F017 supersedes F002 for rescheduling (12-hour notice, maximum three reschedules per month).
- F018 is treated as the current refund policy instead of the older F003.
- Winter break is defined as 30 December through 3 January.
- Internal notes are treated as private and never exposed through session responses.

## Testing

The Jest and Supertest suite contains **18 passing tests**, covering tool discovery, authorization, privacy, data retrieval, FAQ filtering, action logging, session persistence, duplicate IDs, winter-break restrictions, and mentor scheduling conflicts.

```bash
npm test
npm run build
```