import { students, parents, coaches } from "../utils/dataStore";
import { AppError } from "../utils/errors";

export type Role = "teen" | "parent" | "coach";

export interface Caller {
  caller_id: string;
  role: Role;
}

export function getAccessibleStudentIds(caller: Caller): string[] {
  if (caller.role === "teen") {
    const student = students.find(
      (item) => item.student_id === caller.caller_id
    );

    if (!student) {
      throw new AppError("forbidden", "Invalid teen identity.");
    }

    return [student.student_id];
  }

  if (caller.role === "parent") {
    const parent = parents.find(
      (item) => item.parent_id === caller.caller_id
    );

    if (!parent) {
      throw new AppError("forbidden", "Invalid parent identity.");
    }

    return parent.student_ids.filter((studentId: string) => {
      const student = students.find(
        (item) => item.student_id === studentId
      );

      return student?.parent_ids.includes(caller.caller_id) ?? false;
    });
  }

  if (caller.role === "coach") {
    const coach = coaches.find(
      (item) => item.coach_id === caller.caller_id
    );

    if (!coach) {
      throw new AppError("forbidden", "Invalid coach identity.");
    }

    return coach.student_ids.filter((studentId: string) => {
      const student = students.find(
        (item) => item.student_id === studentId
      );

      return student?.coach_id === caller.caller_id;
    });
  }

  throw new AppError("forbidden", "Invalid caller role.");
}

export function assertStudentAccess(
  caller: Caller,
  studentId: string
): void {
  const normalizedId = studentId.trim().toUpperCase();

  const student = students.find(
    (item) => item.student_id.toUpperCase() === normalizedId
  );

  if (!student) {
    throw new AppError("not_found", "Student not found.");
  }

  const allowedIds = getAccessibleStudentIds(caller).map(
    (id) => id.toUpperCase()
  );

  if (!allowedIds.includes(normalizedId)) {
    throw new AppError(
      "forbidden",
      "You are not authorized to access this student."
    );
  }
}
