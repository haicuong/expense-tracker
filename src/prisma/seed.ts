import { config as loadDotenv } from "dotenv";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

loadDotenv({ path: [".env.local", ".env"], quiet: true });

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("Missing DATABASE_URL_UNPOOLED or DATABASE_URL");
}

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

/**
 * Returns midnight UTC for `@db.Date` columns; keep day <= 28 to avoid month rollover
 */
function monthDate(monthOffset: number, day: number): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, day),
  );
}

async function seedUser(params: {
  email: string;
  name: string;
  expenses: Array<{
    category: string;
    amountCents: number;
    description: string;
    occurredAt: Date;
  }>;
}) {
  const user = await prisma.user.upsert({
    where: { email: params.email },
    update: {},
    create: {
      email: params.email,
      name: params.name,
      // Replace with a real Argon2id hash in Week 5 when auth is added
      passwordHash: "seed-placeholder-hash",
    },
  });

  const defaultCategories = [
    { name: "Food", description: "Groceries, coffee, and dining out" },
    { name: "Transport", description: "Rideshare, fuel, and transit" },
    {
      name: "Subscriptions",
      description: "Software, streaming, and memberships",
    },
    {
      name: "Utilities",
      description: "Internet, electricity, and phone bills",
    },
  ];

  const categoryMap = new Map<string, number>();

  for (const category of defaultCategories) {
    const saved = await prisma.category.upsert({
      where: { userId_name: { userId: user.id, name: category.name } },
      update: {},
      create: {
        userId: user.id,
        name: category.name,
        description: category.description,
      },
    });
    categoryMap.set(saved.name, saved.id);
  }

  // Idempotency guard: only insert expenses if this user has none yet
  const existingCount = await prisma.expense.count({
    where: { userId: user.id },
  });

  if (existingCount === 0) {
    await prisma.expense.createMany({
      data: params.expenses.map((item) => {
        const categoryId = categoryMap.get(item.category);
        if (!categoryId) {
          throw new Error(`Unknown seed category: ${item.category}`);
        }
        return {
          userId: user.id,
          categoryId,
          amountCents: item.amountCents,
          description: item.description,
          occurredAt: item.occurredAt,
        };
      }),
    });
  }

  return user;
}

async function main() {
  const alice = await seedUser({
    email: "alice@example.com",
    name: "Alice Demo",
    expenses: [
      // Last month (-1)
      {
        category: "Food",
        amountCents: 6450,
        description: "Weekly grocery run",
        occurredAt: monthDate(-1, 4),
      },
      {
        category: "Transport",
        amountCents: 1850,
        description: "Airport rideshare",
        occurredAt: monthDate(-1, 9),
      },
      {
        category: "Subscriptions",
        amountCents: 1599,
        description: "Netflix Standard",
        occurredAt: monthDate(-1, 12),
      },
      {
        category: "Utilities",
        amountCents: 6500,
        description: "Fiber internet bill",
        occurredAt: monthDate(-1, 18),
      },
      {
        category: "Food",
        amountCents: 2400,
        description: "Team lunch",
        occurredAt: monthDate(-1, 22),
      },
      // Current month (0)
      {
        category: "Food",
        amountCents: 575,
        description: "Iced coffee",
        occurredAt: monthDate(0, 1),
      },
      {
        category: "Transport",
        amountCents: 1240,
        description: "Uber downtown",
        occurredAt: monthDate(0, 2),
      },
      {
        category: "Food",
        amountCents: 5230,
        description: "Supermarket groceries",
        occurredAt: monthDate(0, 4),
      },
      {
        category: "Subscriptions",
        amountCents: 1599,
        description: "Netflix Standard",
        occurredAt: monthDate(0, 5),
      },
      {
        category: "Subscriptions",
        amountCents: 2000,
        description: "Cloud hosting credits",
        occurredAt: monthDate(0, 6),
      },
      {
        category: "Utilities",
        amountCents: 6500,
        description: "Fiber internet bill",
        occurredAt: monthDate(0, 7),
      },
      {
        category: "Food",
        amountCents: 1875,
        description: "Ramen dinner",
        occurredAt: monthDate(0, 8),
      },
    ],
  });

  const bob = await seedUser({
    email: "bob@example.com",
    name: "Bob Test",
    expenses: [
      {
        category: "Food",
        amountCents: 3100,
        description: "Bob private lunch",
        occurredAt: monthDate(0, 3),
      },
      {
        category: "Transport",
        amountCents: 4500,
        description: "Bob train pass",
        occurredAt: monthDate(0, 6),
      },
    ],
  });

  console.log(`Seed complete: ${alice.email}, ${bob.email}`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
