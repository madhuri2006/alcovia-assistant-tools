import fs from "fs";
import path from "path";
import { z } from "zod";
import {
  students,
  sessions,
  meta,
  saveSessions,
  logAction
} from "../utils/dataStore";
import { AppError } from "../utils/errors";
import { assertStudentAccess, Caller } from "../middleware/authorization";

export const actionSchemas = {
  reschedule_session: z.object({
    session_id: z.string().min(1),
    new_datetime: z.string().datetime({ offset: true })
  }),

  escalate_to_coach: z.object({
    student_id: z.string().min(1),
    reason: z.string().min(1),
    summary: z.string().min(1)
  }),

  log_feedback: z.object({
    student_id: z.string().min(1),
    text: z.string().min(1)
  })
};

const ACTIONS_FILE = path.join(process.cwd(), "actions_log.jsonl");
function isWinterBreak(timestamp: number): boolean {
  const timezone = meta.timezone || "Asia/Kolkata";

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(timestamp));

  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  const monthDay = `${month}-${day}`;

  return monthDay >= "12-30" || monthDay <= "01-03";
}
function readActions(): Record<string, any>[] {
  if (!fs.existsSync(ACTIONS_FILE)) return [];

  return fs.readFileSync(ACTIONS_FILE, "utf-8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

export function rescheduleSession(
  caller: Caller,
  args: z.infer<typeof actionSchemas.reschedule_session>
) {
  const matches = sessions.filter(
    (session) => session.session_id === args.session_id
  );

  if (matches.length === 0) {
    throw new AppError("not_found", "Session not found.");
  }

  assertStudentAccess(caller, matches[0].student_id);

  if (matches.length > 1) {
    throw new AppError(
      "needs_clarification",
      "This session ID is duplicated. The session cannot be safely identified."
    );
  }

  const session = matches[0];
  const now = new Date(meta.now).getTime();
  const originalStart = new Date(session.start).getTime();
  const newStart = new Date(args.new_datetime).getTime();

  if (session.status !== "scheduled" || originalStart <= now) {
    throw new AppError(
      "invalid_request",
      "Only future scheduled sessions can be rescheduled."
    );
  }

  if (originalStart - now < 12 * 60 * 60 * 1000) {
    throw new AppError(
      "invalid_request",
      "Rescheduling requires at least 12 hours' notice."
    );
  }


  if (newStart <= now) {
    throw new AppError(
      "invalid_request",
      "The new session time must be in the future."
    );
  }

  if (isWinterBreak(newStart)) {
    throw new AppError(
      "invalid_request",
      "Sessions cannot be scheduled during the winter break (30 December to 3 January)."
    );
  }

  const newEnd =
    newStart + Number(session.duration_min) * 60 * 1000;

    const hasConflict = sessions.some((other) => {
    if (
      other.session_id === session.session_id ||
      other.status !== "scheduled"
    ) {
      return false;
    }

    // Check whether the mentor or student has another session.
    if (
      other.mentor_id !== session.mentor_id &&
      other.student_id.toUpperCase() !== session.student_id.toUpperCase()
    ) {
      return false;
    }

    const otherStart = new Date(other.start).getTime();
    const otherEnd =
      otherStart + Number(other.duration_min) * 60 * 1000;

    return newStart < otherEnd && otherStart < newEnd;
  });

  if (hasConflict) {
    throw new AppError(
      "invalid_request",
      "The student or mentor already has another session scheduled during this time."
    );
  }



  const month = meta.now.slice(0, 7);

  const monthlyCount = readActions().filter(
    (action) =>
      action.action === "reschedule_session" &&
      action.student_id === session.student_id &&
      String(action.timestamp ?? "").slice(0, 7) === month
  ).length;

  if (monthlyCount >= 3) {
    throw new AppError(
      "invalid_request",
      "The student has reached the monthly rescheduling limit."
    );
  }

  const oldDatetime = session.start;
  session.start = args.new_datetime;

  saveSessions();

  logAction({
    action: "reschedule_session",
    session_id: session.session_id,
    student_id: session.student_id,
    old_datetime: oldDatetime,
    new_datetime: session.start,
    caller_id: caller.caller_id,
    role: caller.role,
    timestamp: meta.now
  });

  return {
    session: {
      session_id: session.session_id,
      student_id: session.student_id,
      type: session.type,
      mentor_name: session.mentor_name,
      start: session.start,
      duration_min: session.duration_min,
      status: session.status,
      summary: session.summary_for_family || null
    }
  };
}

export function escalateToCoach(
  caller: Caller,
  args: z.infer<typeof actionSchemas.escalate_to_coach>
) {
  assertStudentAccess(caller, args.student_id);

  const student = students.find(
    (item) => item.student_id === args.student_id
  );

  if (!student) {
    throw new AppError("not_found", "Student not found.");
  }

  const actions = readActions();
  const taskCount = actions.filter(
    (action) => action.action === "escalate_to_coach"
  ).length;

  const task = {
    task_id: `T-${String(taskCount + 1).padStart(4, "0")}`,
    student_id: student.student_id,
    coach_id: student.coach_id,
    reason: args.reason.trim()
  };

  logAction({
    action: "escalate_to_coach",
    ...task,
    summary: args.summary.trim(),
    caller_id: caller.caller_id,
    role: caller.role,
    timestamp: meta.now
  });

  return { task };
}

export function logFeedback(
  caller: Caller,
  args: z.infer<typeof actionSchemas.log_feedback>
) {
  assertStudentAccess(caller, args.student_id);

  const actions = readActions();
  const feedbackCount = actions.filter(
    (action) => action.action === "log_feedback"
  ).length;

  const feedback = {
    feedback_id: `FB-${String(feedbackCount + 1).padStart(4, "0")}`,
    student_id: args.student_id
  };

  logAction({
    action: "log_feedback",
    ...feedback,
    text: args.text.trim(),
    caller_id: caller.caller_id,
    role: caller.role,
    timestamp: meta.now
  });

  return { feedback };
}
