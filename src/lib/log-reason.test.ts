import { describe, expect, it } from "vitest";
import { reason } from "./log-reason";

describe("reason", () => {
  it("is the database's message for an error that has a cause, never Drizzle's own message with its values", () => {
    const error = new Error("Failed query: insert into x values ($1)", { cause: new Error("connection refused") });
    expect(reason(error)).toBe("connection refused");
  });

  it("is only the name of an error without a cause, so a message with the Customer's words stays out of the log", () => {
    expect(reason(new TypeError("secret words"))).toBe("TypeError");
  });

  it("is a fixed text for anything that is not an Error", () => {
    expect(reason("secret words")).toBe("unknown error");
  });
});
