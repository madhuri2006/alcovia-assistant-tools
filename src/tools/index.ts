import { z } from "zod";
import {
  students,
  roadmaps,
  sessions,
  progressLogs,
  faqs,
  meta
} from "../utils/dataStore";
import { AppError } from "../utils/errors";
import { assertStudentAccess, Caller } from "../middleware/authorization";

export const toolSchemas = {
  list_students: z.object({
    name: z.string().optional()
  }),
  get_roadmap: z.object({
    student_id: z.string().min(1)
  }),
  list_sessions: z.object({
    student_id: z.string().min(1),
    status: z.enum(["upcoming", "past"]).optional()
  }),
  get_progress: z.object({
    student_id: z.string().min(1),
    from: z.string().optional(),
    to: z.string().optional()
  }),
  search_faqs: z.object({
    query: z.string().min(1)
  })
};

export function listStudents(
  caller: Caller,
  args: z.infer<typeof toolSchemas.list_students>
) {
  const allowed = students.filter((student) => {
    try {
      assertStudentAccess(caller, student.student_id);
      return true;
    } catch {
      return false;
    }
  });

  const query = args.name?.trim().toLowerCase();

  return {
    students: allowed
      .filter((student) =>
        !query || student.name.trim().toLowerCase().includes(query)
      )
      .map(({ student_id, name, grade, coach_id, status }) => ({
        student_id,
        name: name.trim(),
        grade,
        coach_id,
        status
      }))
  };
}

export function getRoadmap(
  caller: Caller,
  args: z.infer<typeof toolSchemas.get_roadmap>
) {
  assertStudentAccess(caller, args.student_id);

  const roadmap = roadmaps.find(
    (item) =>
      String(item.student_id).toUpperCase() === args.student_id.toUpperCase()
  );

  if (!roadmap) {
    throw new AppError("not_found", "No roadmap found for this student.");
  }

  return roadmap;
}

export function listSessions(
  caller: Caller,
  args: z.infer<typeof toolSchemas.list_sessions>
) {
  assertStudentAccess(caller, args.student_id);

  const now = new Date(meta.now).getTime();

  const result = sessions
    .filter(
      (session) =>
        session.student_id.toUpperCase() === args.student_id.toUpperCase()
    )
    .filter((session) => {
  if (!args.status) return true;

  const upcoming = new Date(session.start).getTime() >= now;
  const isCancelled =
    String(session.status).toLowerCase() === "cancelled";

  if (args.status === "upcoming") {
    return upcoming && !isCancelled;
  }

  return !upcoming;
})
    .sort(
      (a, b) =>
        new Date(a.start).getTime() - new Date(b.start).getTime()
    )
    .map((session) => ({
      session_id: session.session_id,
      student_id: session.student_id,
      type: session.type,
      mentor_name: session.mentor_name,
      start: session.start,
      duration_min: session.duration_min,
      status: session.status,
      summary: session.summary_for_family || null
    }));

  return { sessions: result };
}
function parseProgressDate(value: string): Date {
  const date = value.trim();

  // Handle DD/MM/YYYY format
  const match = date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);

    const parsed = new Date(Date.UTC(year, month - 1, day));

    // Reject invalid calendar dates
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return new Date(NaN);
    }

    return parsed;
  }

  // Handle ISO date strings
  return new Date(date);
}
export function getProgress(
  caller: Caller,
  args: z.infer<typeof toolSchemas.get_progress>
) {
  assertStudentAccess(caller, args.student_id);

  const from = args.from ? new Date(args.from) : null;
  const to = args.to ? new Date(args.to) : null;

  if (
    (from && Number.isNaN(from.getTime())) ||
    (to && Number.isNaN(to.getTime()))
  ) {
    throw new AppError("invalid_request", "Invalid date range.");
  }

  if (from && to && from > to) {
    throw new AppError("invalid_request", "'from' must not be after 'to'.");
  }

  const entries = progressLogs
    .filter(
      (log) =>
        String(log.student_id).toUpperCase() === args.student_id.toUpperCase()
    )
    .filter((log) => {
      const date = parseProgressDate(String(log.date));
      return (!from || date >= from) && (!to || date <= to);
    })
    .sort(
  (a, b) =>
    parseProgressDate(String(a.date)).getTime() -
    parseProgressDate(String(b.date)).getTime()
)
    .map(({ log_id, student_id, date, text }) => ({
      log_id,
      student_id,
      date,
      text
    }));

  return { entries };
}


export function searchFaqs(
  caller: Caller,
  args: z.infer<typeof toolSchemas.search_faqs>
) {
  const stopWords = new Set([
    "a", "an", "the", "is", "are", "do", "does",
    "how", "what", "when", "where", "why", "can",
    "i", "we", "my", "our", "to", "for", "of",
    "in", "on", "and", "or", "me"
  ]);

  const words = args.query
    .toLowerCase()
    .split(/\W+/)
    .filter((word) => word.length > 1 && !stopWords.has(word));

  if (words.length === 0) {
    throw new AppError("not_found", "No matching FAQ was found.");
  }

  const results = faqs
    // Exclude superseded FAQs
    .filter((faq) => !["F002", "F003"].includes(String(faq.faq_id)))
    .filter((faq) => {
      const audience = String(faq.audience ?? "all").toLowerCase();
      return audience === "all" || audience === caller.role;
    })
    .map((faq) => {
      const question = String(faq.question ?? "").toLowerCase();
      const answer = String(faq.answer ?? "").toLowerCase();
      const content = `${question} ${answer}`;

      // Every meaningful query word must match
      const matchesAllWords = words.every((word) =>
        content.includes(word)
      );

      const score = words.reduce(
        (total, word) =>
          total + (question.includes(word) ? 2 : answer.includes(word) ? 1 : 0),
        0
      );

      return { faq, score, matchesAllWords };
    })
    .filter((item) => item.matchesAllWords)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.faq.updated_at).localeCompare(
        String(a.faq.updated_at)
      );
    })
    .map(({ faq }) => ({
      faq_id: faq.faq_id,
      question: faq.question,
      answer: faq.answer,
      updated_at: faq.updated_at
    }));

  if (results.length === 0) {
    throw new AppError("not_found", "No matching FAQ was found.");
  }

  return { results };
}

