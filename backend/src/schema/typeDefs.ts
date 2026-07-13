import gql from "graphql-tag";

export const typeDefs = gql`
  enum AccountType {
    ASSET
    LIABILITY
    EQUITY
    REVENUE
    EXPENSE
  }

  enum InvoiceStatus {
    DRAFT
    SENT
    PAID
    OVERDUE
  }

  type Account {
    id: ID!
    name: String!
    type: AccountType!
    balance: Int!
    createdAt: String!
  }

  type TransactionEntry {
    id: ID!
    accountId: String!
    account: Account!
    amount: Int!
    type: String!
  }

  type Transaction {
    id: ID!
    description: String!
    invoiceId: String
    entries: [TransactionEntry!]!
    createdAt: String!
  }

  type LineItem {
    id: ID!
    description: String!
    amount: Int!
  }

  type Payment {
    id: ID!
    amount: Int!
    idempotencyKey: String!
    transactionId: String!
    createdAt: String!
  }

  type Refund {
    id: ID!
    amount: Int!
    idempotencyKey: String!
    transactionId: String!
    createdAt: String!
  }

  type Invoice {
    id: ID!
    dueDate: String!
    status: InvoiceStatus!
    totalAmount: Int!
    paidAmount: Int!
    paidAt: String
    lineItems: [LineItem!]!
    payments: [Payment!]!
    refunds: [Refund!]!
    createdAt: String!
  }

  input LineItemInput {
    description: String!
    amount: Int!
  }

  type Query {
    accounts: [Account!]!
    account(id: ID!): Account
    transactions: [Transaction!]!
    transaction(id: ID!): Transaction
    invoices: [Invoice!]!
    invoice(id: ID!): Invoice
  }

  type Mutation {
    createAccount(name: String!, type: AccountType!): Account!
    recordTransaction(
      description: String!
      debitAccountId: ID!
      creditAccountId: ID!
      amount: Int!
    ): Transaction!
    createInvoice(
      lineItems: [LineItemInput!]!
      dueDate: String!
    ): Invoice!
    sendInvoice(id: ID!): Invoice!
    recordPayment(
      invoiceId: ID!
      amount: Int!
      idempotencyKey: String!
    ): Payment!
    refundPayment(
      invoiceId: ID!
      amount: Int!
      idempotencyKey: String!
    ): Refund!
  }
`;
