"use server";
import { createSession, deleteSession } from "@/lib/session";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "@/lib/auth";
import { LoginSchema, RegisterSchema } from "@/schemas/user";
import { LoginActionState, RegisterActionState } from "@/schemas/user";
import zod from "zod";
import {
  getUserForAuth,
  createUser,
  verifySession,
  updateUserTokenVersion,
} from "@/lib/dal";
import { Prisma } from "@/generated/prisma/client";

// TODO(prod): Add IP + email rate limiting (e.g., Redis/Upstash) to prevent brute-force attacks.
export async function login(formData: FormData): Promise<LoginActionState> {
  const raw = {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };

  const parsed = LoginSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid login data.",
      fieldErrors: zod.flattenError(parsed.error).fieldErrors,
    };
  }

  const user = await getUserForAuth(parsed.data.email);

  const isPasswordValid = await verifyPassword(
    user?.passwordHash || DUMMY_PASSWORD_HASH,
    parsed.data.password,
  );

  if (!user || !isPasswordValid) {
    return {
      success: false,
      message: "Invalid email or password.",
    };
  }

  await createSession(user.id, user.tokenVersion);
  return {
    success: true,
    message: "Logged in successfully.",
  };
}

// TODO(prod): Add IP rate limiting on registration.
export async function register(
  formData: FormData,
): Promise<RegisterActionState> {
  const raw = {
    name: String(formData.get("name") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };

  const parsed = RegisterSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid registration data.",
      fieldErrors: zod.flattenError(parsed.error).fieldErrors,
    };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const user = await createUser(
      parsed.data.name,
      parsed.data.email,
      passwordHash,
    );

    await createSession(user.id, user.tokenVersion);
    return {
      success: true,
      message: "Account created successfully.",
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        message: "Email already registered.",
        fieldErrors: { email: ["Email already registered."] },
      };
    }
    throw error;
  }
}

export async function logout() {
  const session = await verifySession();
  if (session) {
    await updateUserTokenVersion(session.userId);
  }
  await deleteSession();
}
