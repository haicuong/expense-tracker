import { type ActionState } from "@/types/user";
import * as zod from "zod";

export const NormalizedEmailSchema = zod
  .string()
  .trim()
  .toLowerCase()
  .max(255, "Email must be at most 255 characters long")
  .pipe(zod.email("Invalid email format"));

export const RegisterSchema = zod.object({
  name: zod
    .string()
    .trim()
    .min(1, "Name is required")
    .max(255, "Name must be at most 255 characters long"),
  email: NormalizedEmailSchema,
  password: zod
    .string()
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password must be at most 128 characters long"),
});

export const LoginSchema = zod.object({
  email: NormalizedEmailSchema,
  password: zod
    .string()
    .min(1, "Password is required")
    .max(128, "Password must be at most 128 characters long"),
});

export type RegisterActionState = ActionState<
  keyof zod.infer<typeof RegisterSchema>,
  {
    id: number;
    name: string;
    email: string;
  }
>;
export type LoginActionState = ActionState<
  keyof zod.infer<typeof LoginSchema>,
  {
    id: number;
    name: string;
    email: string;
  }
>;
