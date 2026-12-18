# Alcovia – The Tools Behind the Assistant

A TypeScript and Express API exposing eight tools for an AI assistant serving students, parents, and coaches.

## Setup

**Requirements:** Node.js and npm.

```bash
npm install
npm start
```

Development: `npm run dev`

Server: `http://localhost:3000`

Run tests and build:

```bash
npm test
npm run build
```

## API

- `GET /tools` – Lists all tools, descriptions, and argument schemas.
- `POST /tools/:toolName` – Validates and executes a tool.
- `POST /reset` – Restores original data and clears action logs.

The eight tools support student listing, roadmap retrieval, session listing, progress retrieval, FAQ search, session rescheduling, coach escalation, and feedback logging.

## Data Findings and Decisions

- **Duplicate sessions:** S057 appears twice with identical records. Duplicates are removed from listings; ambiguous IDs are rejected during rescheduling.
- **Missing roadmap:** ST015 has no roadmap. Missing information is never fabricated.
- **Date formats:** Progress logs contain ISO and `DD/MM/YYYY` dates; both are normalized.
- **FAQ versions:** Superseded FAQs F002 and F003 are explicitly excluded in favor of newer entries.
- **Reference time:** Time-dependent operations use `meta.json`, not the system clock.
- **Normalization:** Student IDs are normalized for casing and whitespace.
- **Ambiguity:** Missing student identifiers requiring a choice return `needs_clarification`.
- **Session timestamps:** S007 and S008 use UTC timestamps and are handled as date-time instants.
- **Cancelled sessions:** Cancelled session S009 is excluded from upcoming sessions.
- **Past sessions:** S006 has a stale `scheduled` status but is treated as past using the reference time.

## Authorization and Actions

- Teens access their own records, parents their linked students, and coaches their assigned students.
- Authorization is enforced server-side. Internal notes are never exposed; internal FAQs are role-restricted.
- Rescheduling validates notice periods, future dates, scheduling conflicts, monthly limits, and winter break restrictions.
- Session changes persist and appear in subsequent requests.
- Coach escalations and feedback are recorded in `actions_log.jsonl`.
- Identical escalation requests are deduplicated across callers, not separately per caller.

## Testing

Jest and Supertest cover authorization, privacy, data inconsistencies, FAQ matching, validation, scheduling conflicts, and persistent actions.

**33 automated tests passing.**