import "server-only";
import { argon2id, hash, verify } from "argon2";

export const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$Z0hLwj2lk+MRR+ZE5FhNfw$R6NSiE9JVTOLrd7vA8lQjOeraY1bAbt2RAbzeicl0yI";

export async function hashPassword(password: string): Promise<string> {
  return hash(password, {
    type: argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return verify(passwordHash, password);
}
