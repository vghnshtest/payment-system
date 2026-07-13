import { gql } from "@apollo/client";

export const GET_ACCOUNTS = gql`
  query GetAccounts {
    accounts {
      id
      name
      type
      balance
    }
  }
`;

export const GET_INVOICES = gql`
  query GetInvoices {
    invoices {
      id
      dueDate
      status
      totalAmount
      paidAmount
      lineItems {
        id
        description
        amount
      }
      payments {
        id
        amount
        idempotencyKey
        createdAt
      }
      refunds {
        id
        amount
        idempotencyKey
        createdAt
      }
    }
  }
`;

export const GET_TRANSACTIONS = gql`
  query GetTransactions {
    transactions {
      id
      description
      entries {
        id
        accountId
        amount
        type
        account {
          id
          name
        }
      }
      createdAt
    }
  }
`;

export const CREATE_INVOICE = gql`
  mutation CreateInvoice($lineItems: [LineItemInput!]!, $dueDate: String!) {
    createInvoice(lineItems: $lineItems, dueDate: $dueDate) {
      id
      status
      totalAmount
      dueDate
    }
  }
`;

export const RECORD_PAYMENT = gql`
  mutation RecordPayment($invoiceId: ID!, $amount: Int!, $idempotencyKey: String!) {
    recordPayment(invoiceId: $invoiceId, amount: $amount, idempotencyKey: $idempotencyKey) {
      id
      amount
      idempotencyKey
    }
  }
`;

export const SEND_INVOICE = gql`
  mutation SendInvoice($id: ID!) {
    sendInvoice(id: $id) {
      id
      status
    }
  }
`;

export const REFUND_PAYMENT = gql`
  mutation RefundPayment($invoiceId: ID!, $amount: Int!, $idempotencyKey: String!) {
    refundPayment(invoiceId: $invoiceId, amount: $amount, idempotencyKey: $idempotencyKey) {
      id
      amount
      idempotencyKey
    }
  }
`;
