# Alcovia – The Tools Behind the Assistant

A lightweight TypeScript and Express API that provides eight tools for an AI assistant supporting students, parents, and coaches.

## 1. Tech Stack

- Node.js
- TypeScript
- Express.js
- Zod
- Jest
- Supertest

## 2. Features

- Eight callable tools with JSON argument schemas.
- Server-side role-based and student-level authorization.
- Student roadmap, session, progress, and FAQ retrieval.
- Session rescheduling with validation and persistent storage.
- Coach escalation and feedback logging.
- Structured API error responses.
- Reset endpoint to restore original session data.
- Automated API and security tests.

## 3. Project Structure

```text
sde-intern-take-home-main/
├── data/
│   ├── students.json
│   ├── parents.json
│   ├── coaches.json
│   ├── roadmaps.json
│   ├── sessions.json
│   ├── progress_logs.json
│   ├── faqs.json
│   └── meta.json
├── runtime/
│   └── sessions.json
├── src/
│   ├── middleware/
│   │   └── authorization.ts
│   ├── routes/
│   │   └── tools.routes.ts
│   ├── tools/
│   │   ├── index.ts
│   │   └── actions.ts
│   ├── utils/
│   │   ├── dataStore.ts
│   │   └── errors.ts
│   └── server.ts
├── tests/
│   └── tools.test.cjs
├── actions_log.jsonl
├── jest.config.cjs
├── package.json
├── tsconfig.json
└── README.md

## 4. Installation

Requirements:
- Node.js
- npm

Install dependencies:

```bash
npm install
```

## 5. Running the Application

Start the development server:

```bash
npm run dev
```

The server runs at:

http://localhost:3000

Build the application:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

Run automated tests:

```bash
npm test
```

## 6. API Endpoints

### GET /tools

Returns all eight available tools, their descriptions, and JSON argument schemas.

### POST /tools/:toolName

Executes a tool using the supplied caller identity and arguments.

Example:

```json
{
  "caller_id": "P007",
  "role": "parent",
  "args": {
    "student_id": "ST008"
  }
}
```

Successful response:

```json
{
  "ok": true,
  "data": {}
}
```

Error response:

```json
{
  "ok": false,
  "error": {
    "code": "forbidden",
    "message": "You are not authorized to access this student."
  }
}
```

### POST /reset

Restores the original session data and clears the action log.

## 7. Available Tools

| Tool | Arguments | Description |
|---|---|---|
| list_students | name (optional) | Lists students accessible to the caller. |
| get_roadmap | student_id | Retrieves a student's roadmap. |
| list_sessions | student_id, status (optional) | Lists sessions, optionally filtered by upcoming or past. |
| get_progress | student_id, from (optional), to (optional) | Retrieves progress entries within a date range. |
| search_faqs | query | Searches FAQs based on caller role. |
| reschedule_session | session_id, new_datetime | Reschedules an eligible future session. |
| escalate_to_coach | student_id, reason, summary | Creates a task for the assigned coach. |
| log_feedback | student_id, text | Records feedback for a student. |

## 8. Authorization and Privacy

Authorization is enforced on the server side.

- Teens can access only their own records.
- Parents can access only students linked to their parent account.
- Coaches can access only students assigned to them.
- Caller identity is validated before tool execution.
- Student-level access is checked before retrieving or modifying records.
- Internal notes are excluded from session responses.
- FAQ results are filtered according to caller role.

The API expects caller_id and role to be supplied by a trusted calling application. A production deployment should authenticate callers and derive these values from verified credentials rather than trusting arbitrary client input.

## 9. Actions and Persistence

All actions are recorded in `actions_log.jsonl`.

### Session Rescheduling

- Only future scheduled sessions can be rescheduled.
- At least 12 hours' notice is required.
- The new session time must be in the future.
- Duplicate session IDs return `needs_clarification`.
- Updated sessions are saved in `runtime/sessions.json`.
- Session changes survive server restarts.

### Coach Escalation

Creates a task associated with the student's assigned coach and records the action in the log.

### Feedback Logging

Creates a feedback record and appends it to the action log.

## 10. Dataset and Policy Assumptions

- The application uses the supplied JSON dataset.
- `meta.now` is used as the reference time instead of the machine clock.
- The FAQ dataset contains conflicting rescheduling policies.
- F017 is treated as the current policy because it has the newer update date (2026-09-01): 12 hours' notice and a maximum of three reschedules per month.
- The older F002 policy is retained as source data.
- Original session data in `data/sessions.json` is kept separate from runtime changes.

## 11. Error Codes

| Code | Meaning |
|---|---|
| forbidden | Caller is not authorized. |
| not_found | Requested resource or tool does not exist. |
| invalid_request | Request or arguments are invalid. |
| needs_clarification | The requested action cannot be safely identified. |

## 12. Testing

The automated Jest and Supertest suite covers:

- Tool discovery.
- Authorized student listing.
- Unauthorized roadmap access.
- Session retrieval and privacy.
- Progress retrieval.
- Feedback logging.
- Coach escalation.
- Session rescheduling and persistence.
- Duplicate session handling.
- Invalid arguments.
- Invalid caller identity for FAQ search and student listing.

Run the test suite:

```bash
npm test
```

## 13. Current Test Results

12 automated tests passed successfully.

The project builds successfully using:

```bash
npm run build
```
