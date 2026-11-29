import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

// Better Auth's own endpoints (sign-in, sign-out, session). The instance is built on the first request.
export const { GET, POST } = toNextJsHandler((request) => getAuth().handler(request));
