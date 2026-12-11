"use server";
import prisma from "@/lib/prisma";
// TODO(cleanup): Use "@/lib/session" path alias for consistency.
import { createSession, deleteSession } from "../lib/session";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "@/lib/auth";
import { LoginSchema, RegisterSchema } from "@/schemas/user";

//TODO: Implement real auth functions
// TODO(prod): Add IP + email rate limiting (e.g., Redis/Upstash) to prevent brute-force attacks.
export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const loginData = LoginSchema.safeParse({ email, password });

  // TODO(prod): Return structured { error, fieldErrors } state instead of throwing (Next.js redacts thrown Server Action messages in production).
  if (!loginData.success) {
    throw new Error("Invalid login data.");
  }

  const user = await prisma.user.findUnique({
    where: { email: loginData.data.email },
  });

  const isPasswordValid = await verifyPassword(
    user?.passwordHash || DUMMY_PASSWORD_HASH,
    loginData.data.password,
  );

  // TODO(prod): Combine "!user || !isPasswordValid" into a single generic "Invalid email or password." response to prevent user enumeration.
  if (!user) {
    throw new Error("User not found.");
  }

  if (!isPasswordValid) {
    throw new Error("Invalid password.");
  }

  await createSession(user.id, user.tokenVersion);
  return { id: user.id, name: user.name, email: user.email };
}

// TODO(prod): Add IP rate limiting on registration.
export async function register(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const registerData = RegisterSchema.safeParse({ name, email, password });

  // TODO(prod): Return structured { error, fieldErrors } state instead of throwing.
  if (!registerData.success) {
    throw new Error("Invalid registration data.");
  }

  const passwordHash = await hashPassword(registerData.data.password);

  // TODO(prod): Catch Prisma P2002 unique constraint error and return a friendly "email already registered" response.
  const user = await prisma.user.create({
    data: {
      name: registerData.data.name,
      email: registerData.data.email,
      passwordHash,
    },
  });

  await createSession(user.id, user.tokenVersion);
  return { id: user.id, name: user.name, email: user.email };
}

export async function logout() {
  await deleteSession();
}
