import "server-only";
import env from "@/lib/env";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";

const secret = env.SESSION_SECRET;
export const SESSION_COOKIE_NAME = "session";
const SESSION_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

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

// TODO(prod): Wrap session/user lookup in React cache() to deduplicate DB queries within a single render pass.
export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret);

    if (
      typeof payload.userId !== "number" ||
      typeof payload.tokenVersion !== "number"
    ) {
      return null;
    }

    // TODO(prod): Add select: { id: true } (or safe user fields) so passwordHash is not fetched from Postgres.
    const user = await prisma.user.findUnique({
      where: { id: payload.userId, tokenVersion: payload.tokenVersion },
    });

    if (!user) {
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
  const expiresAt = new Date(Date.now() + SESSION_COOKIE_MAX_AGE);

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
  const token = await verifyToken(
    (await cookies()).get(SESSION_COOKIE_NAME)?.value ?? "",
  );
  // TODO(prod): Make logout idempotent — clearCookie() and return cleanly instead of throwing when cookie is missing/expired.
  if (!token) {
    await clearCookie();
    throw new Error("Invalid session.");
  }
  // TODO(prod): Use updateMany with where: { id: token.userId, tokenVersion: token.tokenVersion } to guard against concurrent/replayed revocation.
  await prisma.user.update({
    where: { id: token?.userId },
    data: { tokenVersion: { increment: 1 } },
  });

  await clearCookie();
}

export async function clearCookie() {
  (await cookies()).delete({ name: SESSION_COOKIE_NAME, path: "/" });
}
