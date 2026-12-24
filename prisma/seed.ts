import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 14) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 14 characters) before seeding.");
  }

  const existing = await prisma.customerUser.findUnique({ where: { email } });
  if (existing) {
    if (existing.role === "ADMIN") {
      console.log("The administrator account already exists; its password was not changed.");
      return;
    }
    throw new Error("This email already belongs to a customer account. Use a dedicated administrator email.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.customerUser.create({
    data: {
      email,
      passwordHash,
      displayName: "Администратор ТМ MiOla",
      role: "ADMIN",
    },
  });
  console.log("The MiOla administrator account has been created in the shared account system.");
}

main().finally(async () => prisma.$disconnect());
