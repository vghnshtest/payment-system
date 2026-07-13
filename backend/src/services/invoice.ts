import { PrismaClient, InvoiceStatus } from "@prisma/client";
import { recordTransaction } from "./ledger";
import { serializeDates } from "../utils/serialize";

const prisma = new PrismaClient();

const SYSTEM_ACCOUNT_NAMES = {
  CLEARING: "System: Clearing",
  ACCOUNTS_RECEIVABLE: "Accounts Receivable",
  REVENUE: "Revenue",
} as const;

export async function getSystemAccounts() {
  const accounts = await prisma.account.findMany({
    where: { name: { in: Object.values(SYSTEM_ACCOUNT_NAMES) } },
  });
  const map = new Map(accounts.map((a) => [a.name, a.id]));
  return map;
}

export async function createInvoice(
  lineItems: { description: string; amount: number }[],
  dueDate: string
) {
  if (!lineItems || lineItems.length === 0) {
    throw new Error("Invoice must have at least one line item");
  }
  for (const item of lineItems) {
    if (item.amount <= 0) {
      throw new Error("Line item amounts must be positive");
    }
  }

  const totalAmount = lineItems.reduce((sum, item) => sum + item.amount, 0);

  const invoice = await prisma.invoice.create({
    data: {
      dueDate: new Date(dueDate),
      totalAmount,
      status: InvoiceStatus.DRAFT,
      lineItems: {
        create: lineItems,
      },
    },
    include: {
      lineItems: true,
      payments: true,
    },
  });
  return serializeDates(invoice);
}

export async function sendInvoice(id: string) {
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status !== InvoiceStatus.DRAFT) {
    throw new Error("Only draft invoices can be sent");
  }
  const sent = await prisma.invoice.update({
    where: { id },
    data: { status: InvoiceStatus.SENT },
    include: { lineItems: true, payments: true },
  });
  return serializeDates(sent);
}

export async function getInvoices() {
  const invoices = await prisma.invoice.findMany({
    include: { lineItems: true, payments: true, refunds: true },
    orderBy: { createdAt: "asc" },
  });
  return invoices.map(enrichInvoice);
}

export async function getInvoice(id: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { lineItems: true, payments: true, refunds: true },
  });
  if (!invoice) return null;
  return enrichInvoice(invoice);
}

export async function recordPayment(
  invoiceId: string,
  amount: number,
  idempotencyKey: string
) {
  if (amount <= 0) {
    throw new Error("Payment amount must be positive");
  }

  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey },
  });
  if (existing) {
    return serializeDates(existing);
  }

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { payments: true, refunds: true, lineItems: true },
    });
    if (!invoice) throw new Error("Invoice not found");
    if (invoice.status === InvoiceStatus.PAID) {
      throw new Error("Invoice is already paid");
    }

    const totalPaid = invoice.payments.reduce((sum, p) => sum + p.amount, 0);
    const totalRefunded = invoice.refunds.reduce((sum, r) => sum + r.amount, 0);
    const currentPaid = totalPaid - totalRefunded;
    if (currentPaid + amount > invoice.totalAmount) {
      throw new Error(
        `Overpayment rejected: would pay ${
          currentPaid + amount
        } but total is ${invoice.totalAmount}`
      );
    }

    const systemAccounts = await getSystemAccounts();
    const clearingId = systemAccounts.get(SYSTEM_ACCOUNT_NAMES.CLEARING);
    const arId = systemAccounts.get(SYSTEM_ACCOUNT_NAMES.ACCOUNTS_RECEIVABLE);
    if (!clearingId || !arId) {
      throw new Error("System accounts not initialized");
    }

    const txn = await tx.transaction.create({
      data: {
        description: `Payment for invoice ${invoiceId}`,
        invoiceId,
        entries: {
          create: [
            {
              accountId: clearingId,
              amount,
              type: "DEBIT",
            },
            {
              accountId: arId,
              amount,
              type: "CREDIT",
            },
          ],
        },
      },
      include: { entries: true },
    });

    const payment = await tx.payment.create({
      data: {
        invoiceId,
        amount,
        idempotencyKey,
        transactionId: txn.id,
      },
    });

    const newPaid = currentPaid + amount;
    if (newPaid >= invoice.totalAmount) {
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.PAID, paidAt: new Date() },
      });
    }

    return serializeDates(payment);
  });
}

export async function refundPayment(
  invoiceId: string,
  amount: number,
  idempotencyKey: string
) {
  if (amount <= 0) {
    throw new Error("Refund amount must be positive");
  }

  const existing = await prisma.refund.findUnique({
    where: { idempotencyKey },
  });
  if (existing) {
    return serializeDates(existing);
  }

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { payments: true, refunds: true },
    });
    if (!invoice) throw new Error("Invoice not found");

    const totalPaid = invoice.payments.reduce((sum, p) => sum + p.amount, 0);
    const totalRefunded = invoice.refunds.reduce((sum, r) => sum + r.amount, 0);
    const netPaid = totalPaid - totalRefunded;

    if (amount > netPaid) {
      throw new Error(
        `Refund exceeds amount paid: tried to refund ${amount} but only ${netPaid} is paid`
      );
    }

    const systemAccounts = await getSystemAccounts();
    const clearingId = systemAccounts.get(SYSTEM_ACCOUNT_NAMES.CLEARING);
    const arId = systemAccounts.get(SYSTEM_ACCOUNT_NAMES.ACCOUNTS_RECEIVABLE);
    if (!clearingId || !arId) {
      throw new Error("System accounts not initialized");
    }

    // Reverses a payment: money leaves Clearing, the customer owes it again (AR increases).
    const txn = await tx.transaction.create({
      data: {
        description: `Refund for invoice ${invoiceId}`,
        invoiceId,
        entries: {
          create: [
            {
              accountId: arId,
              amount,
              type: "DEBIT",
            },
            {
              accountId: clearingId,
              amount,
              type: "CREDIT",
            },
          ],
        },
      },
      include: { entries: true },
    });

    const refund = await tx.refund.create({
      data: {
        invoiceId,
        amount,
        idempotencyKey,
        transactionId: txn.id,
      },
    });

    const newNetPaid = netPaid - amount;
    if (invoice.status === InvoiceStatus.PAID && newNetPaid < invoice.totalAmount) {
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.SENT, paidAt: null },
      });
    }

    return serializeDates(refund);
  });
}

function enrichInvoice(invoice: {
  id: string;
  dueDate: Date;
  status: InvoiceStatus;
  totalAmount: number;
  paidAt: Date | null;
  createdAt: Date;
  lineItems: { id: string; description: string; amount: number }[];
  payments: { id: string; amount: number; idempotencyKey: string; transactionId: string; createdAt: Date }[];
  refunds: { id: string; amount: number; idempotencyKey: string; transactionId: string; createdAt: Date }[];
}) {
  const now = new Date();
  const totalPaid = invoice.payments.reduce((sum, p) => sum + p.amount, 0);
  const totalRefunded = invoice.refunds.reduce((sum, r) => sum + r.amount, 0);
  const paidAmount = totalPaid - totalRefunded;

  let status = invoice.status;
  if (status === InvoiceStatus.SENT && invoice.dueDate < now) {
    status = "OVERDUE" as InvoiceStatus;
  }

  return {
    ...invoice,
    status,
    paidAmount,
    dueDate: invoice.dueDate.toISOString(),
    paidAt: invoice.paidAt?.toISOString() || null,
    createdAt: invoice.createdAt.toISOString(),
    payments: invoice.payments.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
    })),
    refunds: invoice.refunds.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
