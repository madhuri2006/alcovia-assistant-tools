export type ErrorCode =
  | "forbidden"
  | "not_found"
  | "invalid_request"
  | "needs_clarification";

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string
  ) {
    super(message);
    this.name = "AppError";
  }
}
