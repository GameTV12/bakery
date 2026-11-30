import { TelegramError } from "@/lib/telegram";

/**
 * Why something failed, for the log: never the Customer's text, a token, or a SQL statement with its values. A
 * TelegramError's message has the method and Telegram's own description; Drizzle's own message has the statement and
 * its values, so for a database error it is the cause (the database's message) that is logged.
 */
export function reason(error: unknown): string {
  if (error instanceof TelegramError) return error.message;
  if (error instanceof Error && error.cause instanceof Error) return error.cause.message;
  return error instanceof Error ? error.name : "unknown error";
}
