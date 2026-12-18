require("tsx/cjs");

const request = require("supertest");
const fs = require("fs");
const app = require("../dist/server").default;

const postTool = (tool, body) =>
  request(app).post(`/tools/${tool}`).send(body);

beforeEach(async () => {
  await request(app).post("/reset");
});

describe("Alcovia Tools API", () => {
  test("GET /tools returns all eight tools", async () => {
    const res = await request(app).get("/tools");

    expect(res.status).toBe(200);
    expect(res.body.tools).toHaveLength(8);
  });

  test("parent can list their authorized students", async () => {
    const res = await postTool("list_students", {
      caller_id: "P007",
      role: "parent",
      args: {}
    });

    expect(res.status).toBe(200);
    expect(res.body.data.students.length).toBeGreaterThan(0);
    expect(res.body.data.students.every(s => s.student_id === "ST008")).toBe(true);
  });

  test("parent cannot access another student's roadmap", async () => {
    const res = await postTool("get_roadmap", {
      caller_id: "P007",
      role: "parent",
      args: { student_id: "ST009" }
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  test("authorized parent can list sessions", async () => {
    const res = await postTool("list_sessions", {
      caller_id: "P007",
      role: "parent",
      args: { student_id: "ST008", status: "upcoming" }
    });

    expect(res.status).toBe(200);
    expect(res.body.data.sessions.length).toBeGreaterThan(0);
    expect(res.body.data.sessions[0]).not.toHaveProperty("internal_note");
  });

  test("authorized parent can retrieve progress", async () => {
    const res = await postTool("get_progress", {
      caller_id: "P007",
      role: "parent",
      args: { student_id: "ST008" }
    });

    expect(res.status).toBe(200);
    expect(res.body.data.entries.length).toBeGreaterThan(0);
  });

  test("feedback is recorded in the action log", async () => {
    const res = await postTool("log_feedback", {
      caller_id: "P007",
      role: "parent",
      args: {
        student_id: "ST008",
        text: "The student enjoys the sessions."
      }
    });

    expect(res.status).toBe(200);
    expect(res.body.data.feedback.feedback_id).toBe("FB-0001");

    const log = fs.readFileSync("actions_log.jsonl", "utf8");
    expect(log).toContain('"action":"log_feedback"');
  });

  test("coach escalation creates a task", async () => {
    const res = await postTool("escalate_to_coach", {
      caller_id: "P007",
      role: "parent",
      args: {
        student_id: "ST008",
        reason: "Progress concern",
        summary: "Additional support is needed."
      }
    });

    expect(res.status).toBe(200);
    expect(res.body.data.task.task_id).toBe("T-0001");
  });
  test("duplicate coach escalations return the existing task", async () => {
  const body = {
    caller_id: "P007",
    role: "parent",
    args: {
      student_id: "ST008",
      reason: "Progress concern",
      summary: "Additional support is needed."
    }
  };

  const first = await postTool("escalate_to_coach", body);
  const second = await postTool("escalate_to_coach", body);

  expect(first.status).toBe(200);
  expect(second.status).toBe(200);

  expect(second.body.data.task.task_id).toBe(
    first.body.data.task.task_id
  );

  const log = fs.readFileSync("actions_log.jsonl", "utf8")
    .trim()
    .split(/\r?\n/)
    .map(line => JSON.parse(line));

  expect(
    log.filter(action => action.action === "escalate_to_coach")
  ).toHaveLength(1);
});

  test("rescheduling persists the updated session", async () => {
    const res = await postTool("reschedule_session", {
      caller_id: "P014",
      role: "parent",
      args: {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00+05:30"
      }
    });

    expect(res.status).toBe(200);

    const saved = JSON.parse(
      fs.readFileSync("runtime/sessions.json", "utf8")
    );

    const session = saved.find(s => s.session_id === "S005");

    expect(session.start).toBe("2026-12-28T17:30:00+05:30");
  });

  test("duplicate session IDs require clarification", async () => {
    const res = await postTool("reschedule_session", {
      caller_id: "C01",
      role: "coach",
      args: {
        session_id: "S057",
        new_datetime: "2026-12-27T17:30:00+05:30"
      }
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("needs_clarification");
  });
  test("list_sessions removes identical duplicate records", async () => {
    const res = await postTool("list_sessions", {
      caller_id: "C01",
      role: "coach",
      args: { student_id: "ST012" }
    });

    expect(res.status).toBe(200);

    const ids = res.body.data.sessions.map(s => s.session_id);

    expect(ids.filter(id => id === "S057")).toHaveLength(1);
  });

  test("invalid arguments are rejected", async () => {
    const res = await postTool("get_roadmap", {
      caller_id: "P007",
      role: "parent",
      args: { student_id: "" }
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
  });

  test("unknown parent cannot search FAQs", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "P999",
      role: "parent",
      args: { query: "sessions" }
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  test("unknown coach cannot list students", async () => {
    const res = await postTool("list_students", {
      caller_id: "C999",
      role: "coach",
      args: {}
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  test("cancelled sessions are excluded from upcoming sessions", async () => {
    const res = await postTool("list_sessions", {
      caller_id: "C03",
      role: "coach",
      args: { student_id: "ST004", status: "upcoming" }
    });

    expect(res.status).toBe(200);
    expect(
      res.body.data.sessions.some(s => s.session_id === "S009")
    ).toBe(false);
  });

  test("progress dates are returned in ISO format", async () => {
  const cases = [
    { caller_id: "C01", student_id: "ST002", log_id: "L006", date: "2026-12-17" },
    { caller_id: "C02", student_id: "ST006", log_id: "L023", date: "2026-12-07" },
    { caller_id: "C02", student_id: "ST011", log_id: "L042", date: "2026-11-09" }
  ];

  for (const item of cases) {
    const res = await postTool("get_progress", {
      caller_id: item.caller_id,
      role: "coach",
      args: {
        student_id: item.student_id,
        from: item.date,
        to: item.date
      }
    });

    expect(res.status).toBe(200);

    const entry = res.body.data.entries.find(
      e => e.log_id === item.log_id
    );

    expect(entry).toBeDefined();
    expect(entry.date).toBe(item.date);
  }
});

  test("unrelated FAQ queries return no results", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "C01",
      role: "coach",
      args: { query: "weather in goa" }
    });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  test("superseded FAQs are excluded from search results", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "C01",
      role: "coach",
      args: { query: "refund policy" }
    });

    expect(res.status).toBe(200);

    const ids = res.body.data.results.map(f => f.faq_id);

    expect(ids).toContain("F018");
    expect(ids).not.toContain("F003");
    expect(ids).not.toContain("F002");
  });

  test("rescheduling during winter break is rejected", async () => {
    const res = await postTool("reschedule_session", {
      caller_id: "P014",
      role: "parent",
      args: {
        session_id: "S005",
        new_datetime: "2026-12-31T16:30:00+05:30"
      }
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
  });

  test("rescheduling into another mentor session is rejected", async () => {
    const res = await postTool("reschedule_session", {
      caller_id: "P004",
      role: "parent",
      args: {
        session_id: "S002",
        new_datetime: "2026-12-22T18:00:00+05:30"
      }
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
  });

  test.each([
    "can I move my session",
    "how do I rescheduling a session",
    "if my child misses a session",
    "can my child change mentor"
  ])("FAQ search handles natural-language query: %s", async (query) => {
    const res = await postTool("search_faqs", {
      caller_id: "C01",
      role: "coach",
      args: { query }
    });

    expect(res.status).toBe(200);
    expect(res.body.data.results.length).toBeGreaterThan(0);
  });

  test("FAQ search matches pause programme query", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "C01",
      role: "coach",
      args: { query: "how do I pause the programme" }
    });

    expect(res.status).toBe(200);

    const ids = res.body.data.results.map(f => f.faq_id);
    expect(ids).toContain("F011");
  });

  test("FAQ search does not match Goa as a substring of goals", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "C01",
      role: "coach",
      args: { query: "goa" }
    });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  

  test("coaches can access internal FAQs", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "C01",
      role: "coach",
      args: { query: "retention discount" }
    });

    expect(res.status).toBe(200);

    const ids = res.body.data.results.map(f => f.faq_id);

    expect(
      ids.some(id => ["F020", "F021"].includes(id))
    ).toBe(true);
  });

  test("parents cannot access internal FAQs", async () => {
    const res = await postTool("search_faqs", {
      caller_id: "P007",
      role: "parent",
      args: { query: "retention discount" }
    });

    expect(res.status).toBe(404);
  });

  test("reschedule_session prevents overlapping sessions for the same student", async () => {
  const res = await postTool("reschedule_session", {
    caller_id: "P004",
    role: "parent",
    args: {
      session_id: "S003",
      new_datetime: "2026-12-24T17:00:00+05:30"
    }
  });

  expect(res.status).toBe(400);
  expect(res.body.ok).toBe(false);
  expect(res.body.error.message).toMatch(/student or mentor/i);
});

test("parent can access student using lowercase student ID", async () => {
  const res = await postTool("get_roadmap", {
    caller_id: "P001",
    role: "parent",
    args: { student_id: "st001" }
  });

  expect(res.status).toBe(200);
  expect(res.body.ok).toBe(true);
});
test("parent with multiple children gets clarification when student ID is omitted", async () => {
  const res = await postTool("get_roadmap", {
    caller_id: "P004",
    role: "parent",
    args: {}
  });

  expect(res.status).toBe(409);
  expect(res.body.error.code).toBe("needs_clarification");
  expect(res.body.error.message).toContain("ST005");
  expect(res.body.error.message).toContain("ST006");
});
test("feedback stores the canonical student ID", async () => {
  const res = await postTool("log_feedback", {
    caller_id: "P001",
    role: "parent",
    args: {
      student_id: "st001",
      text: "Good progress."
    }
  });

  expect(res.status).toBe(200);
  expect(res.body.data.feedback.student_id).toBe("ST001");
});
test("whitespace-only action inputs are rejected", async () => {
  const res = await postTool("log_feedback", {
    caller_id: "P007",
    role: "parent",
    args: {
      student_id: "ST008",
      text: "   "
    }
  });

  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe("invalid_request");
});
});

