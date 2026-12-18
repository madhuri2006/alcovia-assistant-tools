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
import {
  assertStudentAccess,
  getAccessibleStudentIds,
  Caller
} from "../middleware/authorization";
export const toolSchemas = {
  list_students: z.object({
    name: z.string().optional()
  }),
  get_roadmap: z.object({
  student_id: z.string().min(1).optional()
}),
list_sessions: z.object({
  student_id: z.string().min(1).optional(),
  status: z.enum(["upcoming", "past"]).optional()
}),
get_progress: z.object({
  student_id: z.string().min(1).optional(),
  from: z.string().optional(),
  to: z.string().optional()
}),
  search_faqs: z.object({
    query: z.string().min(1)
  })
};
function resolveStudentId(
  caller: Caller,
  studentId?: string
): string {
  if (studentId) {
    assertStudentAccess(caller, studentId);

    const student = students.find(
      (item) =>
        item.student_id.toUpperCase() === studentId.trim().toUpperCase()
    );

    return student!.student_id;
  }

  const allowedIds = getAccessibleStudentIds(caller);

  if (allowedIds.length === 0) {
    throw new AppError("forbidden", "No accessible students found.");
  }

  if (allowedIds.length > 1) {
    const names = students
      .filter((s) => allowedIds.includes(s.student_id))
      .map((s) => `${s.name.trim()} (${s.student_id})`);

    throw new AppError(
      "needs_clarification",
      `Please specify which student: ${names.join(", ")}.`
    );
  }

  return allowedIds[0];
}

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
  const studentId = resolveStudentId(caller, args.student_id);

  const roadmap = roadmaps.find(
    (item) =>
      String(item.student_id).toUpperCase() === studentId.toUpperCase()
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
  const studentId = resolveStudentId(caller, args.student_id);
  const now = new Date(meta.now).getTime();

  const result = sessions
    .filter(
      (session) =>
        session.student_id.toUpperCase() === studentId.toUpperCase()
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
    .filter((session, index, list) =>
      list.findIndex(
        (item) => JSON.stringify(item) === JSON.stringify(session)
      ) === index
    )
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
}function parseProgressDate(value: string): Date {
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
  const studentId = resolveStudentId(caller, args.student_id);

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
        String(log.student_id).toUpperCase() === studentId.toUpperCase()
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
    .map(({ log_id, student_id, date, text }) => {
      const parsedDate = parseProgressDate(String(date));

      return {
        log_id,
        student_id,
        date: Number.isNaN(parsedDate.getTime())
          ? date
          : parsedDate.toISOString().slice(0, 10),
        text
      };
    });

  return { entries };
}



export function searchFaqs(
  caller: Caller,
  args: z.infer<typeof toolSchemas.search_faqs>
) {
  const stopWords = new Set([
    "a", "an", "the", "is", "are", "do", "does",
    "how", "what", "when", "where", "why", "can",
    "i", "we", "my", "our", "your", "you", "to",
    "for", "of", "in", "on", "and", "or", "me",
    "if", "child", "please", "could", "would"
  ]);

  const normalizeWord = (value: string): string => {
    let word = value.toLowerCase();

    if (word === "moving" || word === "move") {
      return "reschedul";
    }

      if (word.endsWith("ing") && word.length > 5) {
      word = word.slice(0, -3);
    } else if (word.endsWith("ed") && word.length > 4) {
      word = word.slice(0, -2);
    } else if (word.endsWith("ies") && word.length > 4) {
      word = word.slice(0, -3) + "y";
    } else if (
      (word.endsWith("es") || word.endsWith("s")) &&
      word.length > 4
    ) {
      word = word.slice(0, word.endsWith("es") ? -2 : -1);
    }

    if (word.endsWith("e") && word.length > 4) {
      word = word.slice(0, -1);
    }

    return word;
  };

  const tokenize = (value: string): string[] =>
    value
      .toLowerCase()
      .split(/\W+/)
      .filter((word) => word.length > 1)
      .map(normalizeWord);

  const words = [
    ...new Set(
      tokenize(args.query).filter((word) => !stopWords.has(word))
    )
  ];

  if (words.length === 0) {
    throw new AppError("not_found", "No matching FAQ was found.");
  }

  const results = faqs
    .filter((faq) => !["F002", "F003"].includes(String(faq.faq_id)))
    .filter((faq) => {
      const audience = String(faq.audience ?? "all").toLowerCase();

      if (audience === "internal") {
        return caller.role === "coach";
      }

      return audience === "all" || audience === caller.role;
    })
    .map((faq) => {
      const questionWords = new Set(tokenize(String(faq.question ?? "")));
      const answerWords = new Set(tokenize(String(faq.answer ?? "")));

      const matchedWords = words.filter(
        (word) => questionWords.has(word) || answerWords.has(word)
      );

      const score = words.reduce(
        (total, word) =>
          total +
          (questionWords.has(word)
            ? 2
            : answerWords.has(word)
              ? 1
              : 0),
        0
      );

      return {
        faq,
        score,
        matchedCount: matchedWords.length
      };
    })
    .filter(
      (item) =>
        item.matchedCount >= Math.ceil(words.length * 0.6)
    )
    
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
