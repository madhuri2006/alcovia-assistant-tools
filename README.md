# Alcovia – The Tools Behind the Assistant

A TypeScript and Express API providing eight tools for an AI assistant serving students, parents, and coaches.

## Tech Stack
- Node.js
- TypeScript
- Express.js
- Zod
- Jest and Supertest

## Features
- Eight discoverable tools with JSON argument schemas.
- Role-based and student-level authorization.
- Student, roadmap, session, progress, and FAQ retrieval.
- Session rescheduling with validation and conflict detection.
- Coach escalation and feedback logging.
- Persistent action records and structured error handling.
- Dataset reset functionality.

## Project Structure

```text
data/           # JSON datasets
runtime/        # Persisted session data
src/
  middleware/   # Authorization
  routes/       # API routes
  tools/        # Read and action tools
  utils/        # Data storage and errors
  server.ts
tests/          # Automated tests
actions_log.jsonl
```

## Setup and Execution

**Requirements:** Node.js and npm.

Install dependencies and start the server:

```bash
npm ci
npm run dev
```

Server: `http://localhost:3000`

Run tests:

```bash
npm test
```

Build:

```bash
npm run build
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/tools` | Returns all eight tools, descriptions, and argument schemas. |
| POST | `/tools/:toolName` | Validates and executes a tool. |
| POST | `/reset` | Restores original data and clears action logs. |

### Request Format

```json
{
  "caller_id": "P007",
  "role": "parent",
  "args": {
    "student_id": "ST008"
  }
}
```

### Response Format

Success:

```json
{
  "ok": true,
  "data": {}
}
```

Error:

```json
{
  "ok": false,
  "error": {
    "code": "forbidden",
    "message": "Access denied."
  }
}
```

## Data Findings and Design Decisions

The supplied datasets contain inconsistencies that require explicit handling:

- **Duplicate sessions:** Session ID `S057` appears twice with identical records. Identical duplicates are removed from session listings, while ambiguous session IDs are rejected during rescheduling.
- **Missing roadmap:** Student `ST015` has no roadmap. The service does not invent missing roadmap information.
- **Inconsistent dates:** Progress logs contain both ISO and `DD/MM/YYYY` date formats. Both are normalized for consistent date handling.
- **FAQ versions:** Where multiple entries cover the same policy, the latest applicable FAQ is preferred over superseded information.
- **Reference time:** All time-dependent operations use `meta.json` rather than the system clock.
- **Data normalization:** Student IDs and names are normalized where necessary to handle inconsistent casing and whitespace.

## Authorization and Privacy

- Teens can access their own records.
- Parents can access only their linked students.
- Coaches can access only their assigned students.
- Authorization is enforced server-side for every relevant request.
- Internal session notes are never exposed.
- Internal FAQs are restricted to authorized roles.
- Missing or ambiguous student references return appropriate errors instead of guessed results.

## Actions and Validation

- Session rescheduling validates notice periods, future dates, scheduling conflicts, monthly limits, and winter break restrictions.
- Rescheduled sessions are persisted and visible in subsequent requests.
- Coach escalations create tasks and prevent duplicate submissions.
- Feedback is recorded with caller and student details.
- Successful actions are appended to `actions_log.jsonl`.

## Testing

The automated Jest and Supertest suite covers authorization, privacy, data inconsistencies, FAQ search, validation, scheduling conflicts, action persistence, and error handling.

**33 automated tests passing.**