import "server-only";
import env from "@/lib/env";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const secret = env.SESSION_SECRET;
export const SESSION_COOKIE_NAME = "session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

async function signToken(
  userId: number,
  tokenVersion: number,
  expiresAt: Date,
) {
  return await new SignJWT({ userId, tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(secret);
}

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret);

    if (
      typeof payload.userId !== "number" ||
      typeof payload.tokenVersion !== "number"
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      tokenVersion: payload.tokenVersion,
    };
  } catch {
    return null;
  }
}

export async function createSession(userId: number, tokenVersion: number) {
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  const token = await signToken(userId, tokenVersion, expiresAt);

  (await cookies()).set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

export async function deleteSession() {
  await clearCookie();
}

async function clearCookie() {
  (await cookies()).delete({ name: SESSION_COOKIE_NAME, path: "/" });
}
