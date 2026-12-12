import "server-only";
import { cache } from "react";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { cookies } from "next/headers";
import prisma from "./prisma";

export const getUser = cache(async () => {
  const cookie = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!cookie) {
    return null;
  }

  const session = await verifyToken(cookie);
  if (!session) {
    return null;
  }

  const user = await prisma.user.findUnique({
    select: { id: true, email: true, name: true },
    where: { id: session.userId, tokenVersion: session.tokenVersion },
  });

  return user;
});

export const verifySession = cache(async () => {
  const user = await getUser();

  if (!user) {
    return null;
  }

  return {
    userId: user.id,
  };
});

export const getUserForAuth = cache(async (email: string) => {
  const user = await prisma.user.findUnique({
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      tokenVersion: true,
    },
    where: { email },
  });

  return user;
});

export const createUser = async (
  name: string,
  email: string,
  passwordHash: string,
) => {
  const user = await prisma.user.create({
    select: {
      id: true,
      name: true,
      email: true,
      tokenVersion: true,
    },
    data: {
      name,
      email,
      passwordHash,
    },
  });
  return user;
};

export const updateUserTokenVersion = async (userId: number) => {
  await prisma.user.update({
    select: { id: true },
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
  });
};
