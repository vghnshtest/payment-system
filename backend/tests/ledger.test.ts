import { PrismaClient, AccountType, TransactionEntryType } from "@prisma/client";
import {
  createAccount,
  recordTransaction,
  getAccount,
  getAccounts,
} from "../src/services/ledger";

const prisma = new PrismaClient();

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`DELETE FROM refunds;`);
  await prisma.$executeRawUnsafe(`DELETE FROM payments;`);
  await prisma.$executeRawUnsafe(`DELETE FROM line_items;`);
  await prisma.$executeRawUnsafe(`DELETE FROM invoices;`);
  await prisma.$executeRawUnsafe(`DELETE FROM transaction_entries;`);
  await prisma.$executeRawUnsafe(`DELETE FROM transactions;`);
  await prisma.$executeRawUnsafe(`DELETE FROM accounts;`);

  await prisma.account.createMany({
    data: [
      { name: "System: Clearing", type: AccountType.ASSET },
      { name: "Accounts Receivable", type: AccountType.ASSET },
      { name: "Revenue", type: AccountType.EQUITY },
    ],
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Ledger", () => {
  test("createAccount creates an account with zero balance", async () => {
    const acct = await createAccount("Test Asset", AccountType.ASSET);
    expect(acct.name).toBe("Test Asset");
    expect(acct.type).toBe(AccountType.ASSET);
  });

  test("getAccount returns computed balance of zero for new account", async () => {
    const acct = await getAccount(
      (await createAccount("Balance Test", AccountType.ASSET)).id
    );
    expect(acct).not.toBeNull();
    expect(acct!.balance).toBe(0);
  });

  test("recordTransaction creates a double-entry transaction", async () => {
    const assetA = await createAccount("Asset A", AccountType.ASSET);
    const equityB = await createAccount("Equity B", AccountType.EQUITY);

    const txn = await recordTransaction(
      "Initial funding",
      assetA.id,
      equityB.id,
      1000
    );

    expect(txn.description).toBe("Initial funding");
    expect(txn.entries).toHaveLength(2);

    const debitEntry = txn.entries.find(
      (e) => e.type === TransactionEntryType.DEBIT
    );
    const creditEntry = txn.entries.find(
      (e) => e.type === TransactionEntryType.CREDIT
    );
    expect(debitEntry).toBeDefined();
    expect(creditEntry).toBeDefined();
    expect(debitEntry!.amount).toBe(1000);
    expect(creditEntry!.amount).toBe(1000);
    expect(debitEntry!.accountId).toBe(assetA.id);
    expect(creditEntry!.accountId).toBe(equityB.id);
  });

  test("double-entry invariant: sum of debits equals sum of credits", async () => {
    const assetA = await createAccount("Asset C", AccountType.ASSET);
    const equityB = await createAccount("Equity D", AccountType.EQUITY);

    const txn = await recordTransaction(
      "Invariant test",
      assetA.id,
      equityB.id,
      500
    );

    const debitSum = txn.entries
      .filter((e) => e.type === TransactionEntryType.DEBIT)
      .reduce((s, e) => s + e.amount, 0);
    const creditSum = txn.entries
      .filter((e) => e.type === TransactionEntryType.CREDIT)
      .reduce((s, e) => s + e.amount, 0);

    expect(debitSum).toBe(creditSum);
  });

  test("balance is derived from transaction log for asset accounts", async () => {
    const asset = await createAccount("Asset E", AccountType.ASSET);
    const equity = await createAccount("Equity F", AccountType.EQUITY);

    await recordTransaction("Deposit 1", asset.id, equity.id, 200);
    await recordTransaction("Deposit 2", asset.id, equity.id, 300);

    const fetched = await getAccount(asset.id);
    expect(fetched!.balance).toBe(500);
  });

  test("balance is derived for liability accounts (credits increase)", async () => {
    const asset = await createAccount("Asset G", AccountType.ASSET);
    const liability = await createAccount(
      "Liability H",
      AccountType.LIABILITY
    );

    await recordTransaction("Borrow", asset.id, liability.id, 1000);

    const fetchedLiability = await getAccount(liability.id);
    expect(fetchedLiability!.balance).toBe(1000);

    const fetchedAsset = await getAccount(asset.id);
    expect(fetchedAsset!.balance).toBe(1000);
  });

  test("rejects transaction with same debit and credit account", async () => {
    const acct = await createAccount("Self", AccountType.ASSET);
    await expect(
      recordTransaction("Invalid", acct.id, acct.id, 100)
    ).rejects.toThrow("Debit and credit accounts must be different");
  });

  test("rejects transaction with negative amount", async () => {
    const a = await createAccount("A", AccountType.ASSET);
    const b = await createAccount("B", AccountType.EQUITY);
    await expect(
      recordTransaction("Negative", a.id, b.id, -100)
    ).rejects.toThrow("Amount must be positive");
  });

  test("rejects transaction with zero amount", async () => {
    const a = await createAccount("A2", AccountType.ASSET);
    const b = await createAccount("B2", AccountType.EQUITY);
    await expect(
      recordTransaction("Zero", a.id, b.id, 0)
    ).rejects.toThrow("Amount must be positive");
  });

  test("getAccounts returns all accounts with balances", async () => {
    const accounts = await getAccounts();
    expect(accounts.length).toBeGreaterThanOrEqual(3);
    accounts.forEach((a) => {
      expect(a).toHaveProperty("balance");
    });
  });
});
