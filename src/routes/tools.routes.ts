import { Router, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../utils/errors";
import { resetData } from "../utils/dataStore";
import {
  toolSchemas,
  listStudents,
  getRoadmap,
  listSessions,
  getProgress,
  searchFaqs
} from "../tools";
import {
  actionSchemas,
  rescheduleSession,
  escalateToCoach,
  logFeedback
} from "../tools/actions";
import { Caller, getAccessibleStudentIds } from "../middleware/authorization";

const router = Router();

const requestSchema = z.object({
  caller_id: z.string().min(1),
  role: z.enum(["teen", "parent", "coach"]),
  args: z.record(z.string(), z.unknown())
});


  
const tools = {
  list_students: {
    description:
      "Use this tool when the caller wants to see which students they can access. Optionally provide name to filter students by name (case-insensitive partial match). No arguments are required when listing all accessible students. Returns student IDs, names, grades, assigned coach IDs, and status. Only students linked to the authenticated caller are returned; never assume access to another student's information.",
    schema: toolSchemas.list_students,
    run: listStudents
  },

  get_roadmap: {
    description:
      "Use this tool when the caller asks about a student's learning roadmap, goals, milestones, or planned activities. Provide the required student_id. Returns the roadmap belonging to that student. The caller must be authorized to access the student. Returns forbidden if access is denied and not_found if no roadmap exists.",
    schema: toolSchemas.get_roadmap,
    run: getRoadmap
  },

  list_sessions: {
    description:
      "Use this tool when the caller asks about a student's mentoring sessions, including scheduled sessions and past sessions. Provide the required student_id and optionally status as upcoming or past. Upcoming results exclude cancelled sessions and use the dataset's reference time. Returns session IDs, types, mentor names, start times, durations, statuses, and family-safe summaries. Internal notes are never returned. Requires student access.",
    schema: toolSchemas.list_sessions,
    run: listSessions
  },

  get_progress: {
    description:
      "Use this tool when the caller asks about a student's progress history, achievements, updates, or development over time. Provide the required student_id and optionally from and to date filters in YYYY-MM-DD format. Returns progress entries in chronological order. Supports both ISO dates and DD/MM/YYYY dates stored in the dataset. Requires student access and returns invalid_request for invalid date ranges.",
    schema: toolSchemas.get_progress,
    run: getProgress
  },

  search_faqs: {
    description:
      "Use this tool when the caller asks a general question about program policies, sessions, payments, refunds, scheduling, or other frequently asked questions. Provide the required query as natural-language search text. Returns matching FAQs that are applicable to the caller's role, excluding superseded policies. Do not invent an answer if no FAQ matches; not_found means the available FAQ data does not support an answer.",
    schema: toolSchemas.search_faqs,
    run: searchFaqs
  },

  reschedule_session: {
    description:
      "Use this tool only when the caller explicitly requests rescheduling an existing session. Provide session_id and new_datetime as an ISO 8601 datetime with timezone offset. The session must be uniquely identifiable, future-dated, scheduled, and eligible under the 12-hour notice rule and monthly limit. Rescheduling is not allowed during the 30 December–3 January winter break or when the assigned mentor has an overlapping scheduled session. The change is persisted and logged. Returns needs_clarification for duplicate session IDs and invalid_request when a scheduling rule is violated.",
    schema: actionSchemas.reschedule_session,
    run: rescheduleSession
  },

  escalate_to_coach: {
    description:
      "Use this tool when a caller requests human coach support or a concern requires follow-up by the student's assigned coach. Provide student_id, reason, and a concise summary of the concern. Creates and records a task for the assigned coach and returns its task ID. Requires authorization to access the student. Do not claim escalation occurred unless this tool succeeds.",
    schema: actionSchemas.escalate_to_coach,
    run: escalateToCoach
  },

  log_feedback: {
    description:
      "Use this tool when the caller explicitly provides feedback about a student or the program that should be recorded. Provide student_id and the feedback text. Records the feedback persistently and returns a feedback ID. Requires authorization to access the student. Do not claim feedback was recorded unless this tool succeeds.",
    schema: actionSchemas.log_feedback,
    run: logFeedback
  }
};


router.get("/tools", (_req: Request, res: Response) => {
  const descriptions = Object.entries(tools).map(([name, tool]) => ({
    name,
    description: tool.description,
    parameters: z.toJSONSchema(tool.schema)
  }));

  res.json({ tools: descriptions });
});

router.post("/tools/:toolName", (req: Request, res: Response) => {
  try {
    const parsedRequest = requestSchema.safeParse(req.body);

    if (!parsedRequest.success) {
      throw new AppError("invalid_request", "Invalid request body.");
    }

    const toolName = req.params.toolName as keyof typeof tools;
    const tool = tools[toolName];

    if (!tool) {
      throw new AppError("not_found", "Tool not found.");
    }

    const parsedArgs = tool.schema.safeParse(parsedRequest.data.args);

    if (!parsedArgs.success) {
  const issue = parsedArgs.error.issues[0];

  const field = issue.path.length
    ? `${issue.path.join(".")}: `
    : "";

  const message = `${field}${issue.message}`;

  throw new AppError("invalid_request", message);
}

    const caller: Caller = {
      caller_id: parsedRequest.data.caller_id,
      role: parsedRequest.data.role
    };

    getAccessibleStudentIds(caller);
    const data = tool.run(caller, parsedArgs.data as never);

    return res.json({ ok: true, data });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(
        error.code === "forbidden" ? 403 :
        error.code === "not_found" ? 404 :
        error.code === "needs_clarification" ? 409 : 400
      ).json({
        ok: false,
        error: {
          code: error.code,
          message: error.message
        }
      });
    }

    console.error(error);

    return res.status(500).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "An unexpected server error occurred."
      }
    });
  }
});

router.post("/reset", (_req: Request, res: Response) => {
  try {
    resetData();
    return res.json({ ok: true, data: { message: "Data reset successfully." } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "Could not reset data."
      }
    });
  }
});

export default router;

