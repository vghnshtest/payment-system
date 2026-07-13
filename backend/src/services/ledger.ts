import { PrismaClient, AccountType, TransactionEntryType } from "@prisma/client";
import { serializeDates } from "../utils/serialize";

const prisma = new PrismaClient();

export async function createAccount(name: string, type: AccountType) {
  const account = await prisma.account.create({ data: { name, type } });
  return serializeDates(account);
}

export async function getAccounts() {
  const accounts = await prisma.account.findMany({
    include: { entries: true },
    orderBy: { createdAt: "asc" },
  });
  return accounts.map((a) =>
    serializeDates({
      ...a,
      balance: computeBalance(a.type, a.entries),
    })
  );
}

export async function getAccount(id: string) {
  const account = await prisma.account.findUnique({
    where: { id },
    include: { entries: true },
  });
  if (!account) return null;
  return serializeDates({
    ...account,
    balance: computeBalance(account.type, account.entries),
  });
}

export async function getTransactions() {
  const transactions = await prisma.transaction.findMany({
    include: { entries: { include: { account: true } } },
    orderBy: { createdAt: "asc" },
  });
  return transactions.map(serializeDates);
}

export async function getTransaction(id: string) {
  const transaction = await prisma.transaction.findUnique({
    where: { id },
    include: { entries: { include: { account: true } } },
  });
  return transaction ? serializeDates(transaction) : null;
}

export async function recordTransaction(
  description: string,
  debitAccountId: string,
  creditAccountId: string,
  amount: number,
  invoiceId?: string
) {
  if (amount <= 0) {
    throw new Error("Amount must be positive");
  }
  if (debitAccountId === creditAccountId) {
    throw new Error("Debit and credit accounts must be different");
  }

  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.create({
      data: {
        description,
        invoiceId: invoiceId || null,
        entries: {
          create: [
            {
              accountId: debitAccountId,
              amount,
              type: TransactionEntryType.DEBIT,
            },
            {
              accountId: creditAccountId,
              amount,
              type: TransactionEntryType.CREDIT,
            },
          ],
        },
      },
      include: { entries: true },
    });
    return serializeDates(transaction);
  });
}

function computeBalance(
  type: AccountType,
  entries: { amount: number; type: TransactionEntryType }[]
): number {
  const totalDebits = entries
    .filter((e) => e.type === TransactionEntryType.DEBIT)
    .reduce((sum, e) => sum + e.amount, 0);
  const totalCredits = entries
    .filter((e) => e.type === TransactionEntryType.CREDIT)
    .reduce((sum, e) => sum + e.amount, 0);

  switch (type) {
    case AccountType.ASSET:
    case AccountType.EXPENSE:
      return totalDebits - totalCredits;
    case AccountType.LIABILITY:
    case AccountType.EQUITY:
    case AccountType.REVENUE:
      return totalCredits - totalDebits;
  }
}
