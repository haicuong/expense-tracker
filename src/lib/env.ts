import "server-only";
import zod from "zod";

const envSchema = zod.object({
  DATABASE_URL: zod.url(),
  DATABASE_URL_UNPOOLED: zod.url(),
  NODE_ENV: zod
    .enum(["development", "test", "production"])
    .default("development"),
});

const env = envSchema.parse(process.env);
export default env;
