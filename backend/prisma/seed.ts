import { PrismaClient, AccountType } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.account.findFirst();
  if (existing) {
    console.log("Seed already applied, skipping");
    return;
  }

  await prisma.account.createMany({
    data: [
      { name: "System: Clearing", type: AccountType.ASSET },
      { name: "Accounts Receivable", type: AccountType.ASSET },
      { name: "Revenue", type: AccountType.EQUITY },
    ],
  });

  console.log("Seed completed: created system accounts");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
