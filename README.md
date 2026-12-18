# Alcovia – The Tools Behind the Assistant

A TypeScript and Express API providing eight tools for an AI assistant supporting students, parents, and coaches.

## Tech Stack
- Node.js
- TypeScript
- Express.js
- Zod
- Jest and Supertest

## Features
- Eight discoverable tools with JSON schemas.
- Role-based and student-level authorization.
- Student, roadmap, session, progress, and FAQ retrieval.
- Session rescheduling with validation and conflict checks.
- Coach escalation and feedback logging.
- Persistent actions and structured error handling.
- Data reset functionality.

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

```bash
npm install
npm run build
npm run dev
```

Run tests:

```bash
npm test
```

Production:

```bash
npm start
```

Server: `http://localhost:3000`

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/tools` | Lists all available tools and schemas. |
| POST | `/tools/:toolName` | Validates and executes a tool. |
| POST | `/reset` | Restores original data and clears action logs. |

### Example Request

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

## Authorization and Privacy
- Teens can access their own records.
- Parents can access their linked students.
- Coaches can access their assigned students.
- Authorization is enforced server-side.
- Internal notes are never exposed.
- FAQ results are filtered by caller role.

## Data and Actions
- Session updates are persisted in `runtime/sessions.json`.
- Feedback and coach escalations are recorded in `actions_log.jsonl`.
- Rescheduling validates notice periods, scheduling conflicts, monthly limits, and winter break restrictions.
- The API uses the reference time provided in `meta.json`.

## Testing

Run `npm test` to execute the automated Jest and Supertest suite.

**33 tests passing.**