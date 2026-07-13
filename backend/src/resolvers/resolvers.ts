import {
  createAccount,
  getAccounts,
  getAccount,
  getTransactions,
  getTransaction,
  recordTransaction,
} from "../services/ledger";
import {
  createInvoice,
  sendInvoice,
  getInvoices,
  getInvoice,
  recordPayment,
  refundPayment,
} from "../services/invoice";

export const resolvers = {
  Query: {
    accounts: () => getAccounts(),
    account: (_: any, { id }: { id: string }) => getAccount(id),
    transactions: () => getTransactions(),
    transaction: (_: any, { id }: { id: string }) => getTransaction(id),
    invoices: () => getInvoices(),
    invoice: (_: any, { id }: { id: string }) => getInvoice(id),
  },

  Mutation: {
    createAccount: async (
      _: any,
      { name, type }: { name: string; type: string }
    ) => {
      const account = await createAccount(name, type as any);
      return { ...account, balance: 0 };
    },

    recordTransaction: async (
      _: any,
      {
        description,
        debitAccountId,
        creditAccountId,
        amount,
      }: {
        description: string;
        debitAccountId: string;
        creditAccountId: string;
        amount: number;
      }
    ) => {
      return recordTransaction(
        description,
        debitAccountId,
        creditAccountId,
        amount
      );
    },

    createInvoice: async (
      _: any,
      {
        lineItems,
        dueDate,
      }: { lineItems: { description: string; amount: number }[]; dueDate: string }
    ) => {
      return createInvoice(lineItems, dueDate);
    },

    sendInvoice: async (_: any, { id }: { id: string }) => {
      const invoice = await sendInvoice(id);
      return invoice;
    },

    recordPayment: async (
      _: any,
      {
        invoiceId,
        amount,
        idempotencyKey,
      }: { invoiceId: string; amount: number; idempotencyKey: string }
    ) => {
      return recordPayment(invoiceId, amount, idempotencyKey);
    },

    refundPayment: async (
      _: any,
      {
        invoiceId,
        amount,
        idempotencyKey,
      }: { invoiceId: string; amount: number; idempotencyKey: string }
    ) => {
      return refundPayment(invoiceId, amount, idempotencyKey);
    },
  },
};
