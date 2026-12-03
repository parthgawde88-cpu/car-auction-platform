/**
 * Custom application error with an HTTP status code and optional metadata.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    if (details !== undefined) {
      this.details = details;
    }
  }
}
