import "server-only";
import zod from "zod";

const envSchema = zod.object({
  DATABASE_URL: zod.url(),
  DATABASE_URL_UNPOOLED: zod.url(),
  SESSION_SECRET: zod
    .base64()
    .refine((val) => atob(val).length === 32, {
      message: "SESSION_SECRET must be a 32-byte Base64 string",
    })
    .transform((val) => Uint8Array.from(atob(val), (c) => c.charCodeAt(0))),
  NODE_ENV: zod
    .enum(["development", "test", "production"])
    .default("development"),
});

const env = envSchema.parse(process.env);
export default env;
