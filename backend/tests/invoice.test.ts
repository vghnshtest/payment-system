import { PrismaClient, InvoiceStatus } from "@prisma/client";
import {
  createInvoice,
  sendInvoice,
  getInvoice,
  recordPayment,
  refundPayment,
} from "../src/services/invoice";
import { createAccount, recordTransaction } from "../src/services/ledger";
import { AccountType } from "@prisma/client";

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

describe("Invoice Flow", () => {
  let invoiceId: string;

  test("createInvoice creates a draft invoice with line items", async () => {
    const invoice = await createInvoice(
      [
        { description: "Service A", amount: 5000 },
        { description: "Service B", amount: 3000 },
      ],
      "2026-08-01"
    );

    invoiceId = invoice.id;
    expect(invoice.status).toBe(InvoiceStatus.DRAFT);
    expect(invoice.totalAmount).toBe(8000);
    expect(invoice.lineItems).toHaveLength(2);
  });

  test("sendInvoice transitions from DRAFT to SENT", async () => {
    const invoice = await sendInvoice(invoiceId);
    expect(invoice.status).toBe(InvoiceStatus.SENT);
  });

  test("sendInvoice rejects already sent invoice", async () => {
    await expect(sendInvoice(invoiceId)).rejects.toThrow(
      "Only draft invoices can be sent"
    );
  });

  test("recordPayment applies a partial payment", async () => {
    const payment = await recordPayment(invoiceId, 3000, "idem-1");
    expect(payment.amount).toBe(3000);

    const invoice = await getInvoice(invoiceId);
    expect(invoice!.paidAmount).toBe(3000);
    expect(invoice!.status).toBe(InvoiceStatus.SENT);
  });

  test("recordPayment applies second partial payment to fully pay", async () => {
    const payment = await recordPayment(invoiceId, 5000, "idem-2");
    expect(payment.amount).toBe(5000);

    const invoice = await getInvoice(invoiceId);
    expect(invoice!.paidAmount).toBe(8000);
    expect(invoice!.status).toBe(InvoiceStatus.PAID);
  });

  test("rejects payment on already paid invoice", async () => {
    await expect(
      recordPayment(invoiceId, 100, "idem-overpay")
    ).rejects.toThrow("Invoice is already paid");
  });

  test("idempotency: same key returns existing payment without error", async () => {
    const payment = await recordPayment(invoiceId, 9999, "idem-2");
    expect(payment.amount).toBe(5000);
    expect(payment.idempotencyKey).toBe("idem-2");
  });

  test("overpayment is rejected on unpaid invoice", async () => {
    const inv = await createInvoice(
      [{ description: "Test", amount: 1000 }],
      "2026-10-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 600, "idem-over-1");
    await expect(
      recordPayment(inv.id, 500, "idem-over-2")
    ).rejects.toThrow("Overpayment rejected");
  });
});

describe("Invoice Edge Cases", () => {
  test("createInvoice rejects empty line items", async () => {
    await expect(createInvoice([], "2026-09-01")).rejects.toThrow(
      "Invoice must have at least one line item"
    );
  });

  test("createInvoice rejects negative line item amount", async () => {
    await expect(
      createInvoice(
        [{ description: "Bad", amount: -100 }],
        "2026-09-01"
      )
    ).rejects.toThrow("Line item amounts must be positive");
  });

  test("rejects payment with negative amount", async () => {
    const inv = await createInvoice(
      [{ description: "Test", amount: 1000 }],
      "2026-09-01"
    );
    await expect(
      recordPayment(inv.id, -100, "idem-neg")
    ).rejects.toThrow("Payment amount must be positive");
  });

  test("overdue status is computed for past-due invoices", async () => {
    const pastDue = await createInvoice(
      [{ description: "Old", amount: 1000 }],
      "2025-01-01"
    );
    await sendInvoice(pastDue.id);

    const fetched = await getInvoice(pastDue.id);
    expect(fetched!.status).toBe("OVERDUE");
  });
});

describe("Refunds", () => {
  test("full refund of a fully-paid invoice reverses paidAmount and status", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 1000, "refund-test-pay-1");

    const paid = await getInvoice(inv.id);
    expect(paid!.status).toBe(InvoiceStatus.PAID);
    expect(paid!.paidAmount).toBe(1000);

    const refund = await refundPayment(inv.id, 1000, "refund-test-1");
    expect(refund.amount).toBe(1000);

    const afterRefund = await getInvoice(inv.id);
    expect(afterRefund!.paidAmount).toBe(0);
    expect(afterRefund!.status).toBe(InvoiceStatus.SENT);
  });

  test("partial refund reduces paidAmount but leaves it derivable", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 1000, "refund-test-pay-2");

    await refundPayment(inv.id, 400, "refund-test-2");

    const invoice = await getInvoice(inv.id);
    expect(invoice!.paidAmount).toBe(600);
    expect(invoice!.status).toBe(InvoiceStatus.SENT);
  });

  test("refund exceeding the net amount paid is rejected", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 600, "refund-test-pay-3");

    await expect(
      refundPayment(inv.id, 700, "refund-test-3")
    ).rejects.toThrow("Refund exceeds amount paid");
  });

  test("idempotency: same refund key replayed returns the original refund", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 1000, "refund-test-pay-4");

    const first = await refundPayment(inv.id, 300, "refund-test-4");
    const replay = await refundPayment(inv.id, 9999, "refund-test-4");

    expect(replay.amount).toBe(300);
    expect(replay.idempotencyKey).toBe("refund-test-4");

    const invoice = await getInvoice(inv.id);
    expect(invoice!.paidAmount).toBe(700); // only the first refund applied
  });

  test("refund rejects non-positive amount", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 1000, "refund-test-pay-5");

    await expect(
      refundPayment(inv.id, 0, "refund-test-5")
    ).rejects.toThrow("Refund amount must be positive");
  });

  test("refund creates a balanced reversing transaction", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 1000, "refund-test-pay-6");
    const refund = await refundPayment(inv.id, 1000, "refund-test-6");

    const txn = await prisma.transaction.findUnique({
      where: { id: refund.transactionId },
      include: { entries: true },
    });
    expect(txn!.entries).toHaveLength(2);
    const debit = txn!.entries.find((e) => e.type === "DEBIT")!;
    const credit = txn!.entries.find((e) => e.type === "CREDIT")!;
    expect(debit.amount).toBe(1000);
    expect(credit.amount).toBe(1000);
    expect(debit.accountId).not.toBe(credit.accountId);
  });

  test("can repay after a refund without a false overpayment rejection", async () => {
    const inv = await createInvoice(
      [{ description: "Freight", amount: 1000 }],
      "2026-09-01"
    );
    await sendInvoice(inv.id);
    await recordPayment(inv.id, 1000, "repay-test-pay-1");
    await refundPayment(inv.id, 100, "repay-test-refund-1");

    // Net paid is now 900; repaying the refunded 100 should succeed, not be
    // rejected as an overpayment against the original (un-netted) 1000 paid.
    const repayment = await recordPayment(inv.id, 100, "repay-test-pay-2");
    expect(repayment.amount).toBe(100);

    const invoice = await getInvoice(inv.id);
    expect(invoice!.paidAmount).toBe(1000);
    expect(invoice!.status).toBe(InvoiceStatus.PAID);
  });
});
