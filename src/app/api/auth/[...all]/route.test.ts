import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { user } from "@/db/schema";
import { POST } from "./route";

// Staff accounts come from the seed. There is no way to make one through the mounted handler.
describe("POST /api/auth/sign-up/email", () => {
  it("is refused and creates no user", async () => {
    const email = "newcomer@bakery8.test";
    const response = await POST(
      new NextRequest("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Newcomer", email, password: "a-long-enough-password" }),
      }),
    );

    // Better Auth answers EMAIL_PASSWORD_SIGN_UP_DISABLED.
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "EMAIL_PASSWORD_SIGN_UP_DISABLED" });
    expect(await getDb().select().from(user).where(eq(user.email, email))).toEqual([]);
  });
});
