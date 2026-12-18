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
    description: "List students the caller is authorized to access.",
    schema: toolSchemas.list_students,
    run: listStudents
  },
  get_roadmap: {
    description: "Get the roadmap for an authorized student.",
    schema: toolSchemas.get_roadmap,
    run: getRoadmap
  },
  list_sessions: {
    description: "List sessions for an authorized student.",
    schema: toolSchemas.list_sessions,
    run: listSessions
  },
  get_progress: {
    description: "Get progress entries for an authorized student.",
    schema: toolSchemas.get_progress,
    run: getProgress
  },
  search_faqs: {
    description: "Search FAQs available to the caller's role.",
    schema: toolSchemas.search_faqs,
    run: searchFaqs
  },
  reschedule_session: {
    description: "Reschedule an eligible future session.",
    schema: actionSchemas.reschedule_session,
    run: rescheduleSession
  },
  escalate_to_coach: {
    description: "Create a task for the student's assigned coach.",
    schema: actionSchemas.escalate_to_coach,
    run: escalateToCoach
  },
  log_feedback: {
    description: "Record feedback for an authorized student.",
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
      throw new AppError("invalid_request", "Invalid tool arguments.");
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

