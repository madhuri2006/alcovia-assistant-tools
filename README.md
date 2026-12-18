# Alcovia – The Tools Behind the Assistant

A TypeScript and Express API providing eight callable tools for an AI assistant supporting students, parents, and coaches.

## Tech Stack
Node.js · TypeScript · Express.js · Zod · Jest · Supertest

## Features
- Eight discoverable tools with JSON argument schemas through `GET /tools`.
- Server-side role-based and student-level authorization.
- Student, roadmap, session, progress, and FAQ retrieval.
- Session rescheduling with policy, date, and scheduling-conflict validation.
- Persistent coach escalation and feedback logging.
- Structured errors and a data reset endpoint.

## Project Structure
```text
data/           # Supplied JSON datasets
runtime/        # Persisted session changes
src/
  middleware/   # Authorization
  routes/       # API routes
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

## API
| Endpoint | Purpose |
|---|---|
| `GET /tools` | Returns tool descriptions and argument schemas. |
| `POST /tools/:toolName` | Validates and executes a tool. |
| `POST /reset` | Restores original data and clears the action log. |

Example request:
```json
{
  "caller_id": "P007",
  "role": "parent",
  "args": { "student_id": "ST008" }
}
```

Responses use `{ "ok": true, "data": {} }` on success and structured errors: `forbidden`, `not_found`, `invalid_request`, or `needs_clarification`.

## Authorization, Privacy and Actions
- Teens can access their own records, parents their linked students, and coaches their assigned students.
- Authorization is enforced server-side before accessing or modifying student data.
- Internal notes are never exposed; FAQ results are filtered by caller role.
- Rescheduled sessions persist in `runtime/sessions.json`; actions are recorded in `actions_log.jsonl`.
- Rescheduling checks session eligibility, 12-hour notice, future dates, winter break, student and mentor scheduling conflicts, and the monthly limit.
- Escalations create coach tasks, while feedback is recorded in the action log.

The API accepts `caller_id` and `role` from the calling application. Production deployments should derive these from verified authentication credentials.

## Dataset Assumptions and Edge Cases
- Uses `meta.now` and the configured timezone instead of the machine clock.
- Parses progress dates that use `DD/MM/YYYY`.
- Handles duplicate session ID `S057` by requesting clarification for ambiguous rescheduling.
- Excludes cancelled sessions from upcoming sessions.
- Uses F017 over superseded F002 for current rescheduling policy, and F018 over F003 for refund policy.
- Applies the winter break period of 30 December–3 January.
- Treats internal notes as untrusted and private data.

## Testing
Run `npm test` to execute the Jest and Supertest suite.

**Current result: 30 tests passing.** Coverage includes authorization, privacy, FAQ search, data retrieval, date handling, duplicate records, clarification, scheduling conflicts, and persistent actions.