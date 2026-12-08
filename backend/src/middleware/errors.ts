import type { NextFunction, Request, Response } from "express";
import { log } from "../utils/logger.ts";

export function notFound(_request: Request, response: Response) {
  response.status(404).json({ error: { code: "NOT_FOUND", message: "Resource not found." } });
}

export function handleError(error: unknown, _request: Request, response: Response, next: NextFunction) {
  if (response.headersSent) return next(error);

  const status = error instanceof Error && "status" in error ? error.status : undefined;
  if (typeof status === "number" && Number.isInteger(status) && status >= 400 && status < 500) {
    return response.status(status).json({ error: { code: "INVALID_REQUEST", message: "Invalid request." } });
  }

  log("error", "request_failed", { requestId: response.locals.requestId, status, code: error instanceof Error && "code" in error ? error.code : undefined });
  if (status === 503) {
    return response.status(503).json({ error: { code: "UNAVAILABLE", message: "Service temporarily unavailable." } });
  }
  return response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error." } });
}
