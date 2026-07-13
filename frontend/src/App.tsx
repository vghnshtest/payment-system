import React, { useState } from "react";
import { useQuery, useMutation } from "@apollo/client";
import {
  GET_ACCOUNTS,
  GET_INVOICES,
  GET_TRANSACTIONS,
  CREATE_INVOICE,
  RECORD_PAYMENT,
  REFUND_PAYMENT,
  SEND_INVOICE,
} from "./graphql/queries";

const styles = {
  container: {
    maxWidth: 1200,
    margin: "0 auto",
    padding: "32px 24px",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    color: "#1a1a2e",
    backgroundColor: "#f5f6fa",
    minHeight: "100vh",
  },
  header: {
    fontSize: 28,
    fontWeight: 700,
    marginBottom: 24,
    color: "#1a1a2e",
    letterSpacing: "-0.5px",
  },
  tabBar: {
    display: "flex",
    gap: 4,
    marginBottom: 24,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 4,
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
  },
  tab: (active: boolean) => ({
    flex: 1,
    padding: "10px 20px",
    border: "none",
    borderRadius: 10,
    backgroundColor: active ? "#4a6cf7" : "transparent",
    color: active ? "#fff" : "#64748b",
    fontWeight: active ? 600 : 500,
    fontSize: 14,
    cursor: "pointer",
    transition: "all 0.2s",
  }),
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 24,
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
    marginBottom: 20,
  },
  input: {
    padding: "8px 12px",
    border: "1px solid #e2e8f0",
    borderRadius: 8,
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s",
    backgroundColor: "#f8fafc",
    color: "#1a1a2e",
  },
  select: {
    padding: "8px 12px",
    border: "1px solid #e2e8f0",
    borderRadius: 8,
    fontSize: 14,
    outline: "none",
    backgroundColor: "#f8fafc",
    color: "#1a1a2e",
    cursor: "pointer",
  },
  inputFocus: {
    borderColor: "#4a6cf7",
    boxShadow: "0 0 0 3px rgba(74,108,247,0.1)",
  },
  btn: {
    padding: "8px 16px",
    borderRadius: 8,
    border: "none",
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
    transition: "all 0.15s",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
  },
  btnPrimary: {
    backgroundColor: "#4a6cf7",
    color: "#fff",
  },
  btnSuccess: {
    backgroundColor: "#10b981",
    color: "#fff",
  },
  btnDanger: {
    backgroundColor: "#ef4444",
    color: "#fff",
  },
  btnOutline: {
    backgroundColor: "transparent",
    color: "#64748b",
    border: "1px solid #e2e8f0",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse" as const,
    fontSize: 14,
  },
  th: {
    textAlign: "left" as const,
    padding: "10px 12px",
    borderBottom: "2px solid #e2e8f0",
    color: "#64748b",
    fontWeight: 600,
    fontSize: 12,
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
  },
  td: {
    padding: "10px 12px",
    borderBottom: "1px solid #f1f5f9",
    verticalAlign: "middle" as const,
  },
  statusBadge: (status: string) => ({
    display: "inline-block",
    padding: "3px 10px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
    backgroundColor:
      status === "PAID"
        ? "#d1fae5"
        : status === "DRAFT"
        ? "#fef3c7"
        : status === "OVERDUE"
        ? "#fee2e2"
        : "#dbeafe",
    color:
      status === "PAID"
        ? "#065f46"
        : status === "DRAFT"
        ? "#92400e"
        : status === "OVERDUE"
        ? "#991b1b"
        : "#1e40af",
  }),
  typeBadge: (type: string) => ({
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 600,
    backgroundColor:
      type === "DEBIT" ? "#fee2e2" : "#d1fae5",
    color:
      type === "DEBIT" ? "#991b1b" : "#065f46",
  }),
  amount: (positive: boolean) => ({
    fontFamily: '"SF Mono", "Fira Code", monospace',
    fontSize: 13,
    fontWeight: 600,
    color: positive ? "#065f46" : "#991b1b",
  }),
};

function App() {
  const [tab, setTab] = useState<"invoices" | "accounts" | "ledger">(
    "invoices"
  );

  return (
    <div style={styles.container}>
      <h1 style={styles.header}>Payment Ledger</h1>

      <div style={styles.tabBar}>
        {(["invoices", "accounts", "ledger"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={styles.tab(tab === t)}
          >
            {t === "invoices" && "Invoices"}
            {t === "accounts" && "Accounts"}
            {t === "ledger" && "Ledger"}
          </button>
        ))}
      </div>

      {tab === "accounts" && <AccountsPanel />}
      {tab === "invoices" && <InvoicesPanel />}
      {tab === "ledger" && <LedgerPanel />}
    </div>
  );
}

function formatDollars(cents: number) {
  const abs = Math.abs(cents);
  const formatted = `$${(abs / 100).toFixed(2)}`;
  return cents < 0 ? `-${formatted}` : formatted;
}

function Spinner() {
  return (
    <div style={{ textAlign: "center", padding: 40, color: "#94a3b8" }}>
      Loading...
    </div>
  );
}

function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15,23,42,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "#fff",
          borderRadius: 12,
          padding: 24,
          width: 420,
          maxWidth: "90vw",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "#1a1a2e" }}>
            {title}
          </h3>
          <button
            onClick={onClose}
            style={{
              border: "none",
              background: "none",
              fontSize: 20,
              lineHeight: 1,
              cursor: "pointer",
              color: "#94a3b8",
            }}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AccountsPanel() {
  const { data, loading } = useQuery(GET_ACCOUNTS, {
    fetchPolicy: "cache-and-network",
  });

  if (loading) return <Spinner />;

  return (
    <div>
      <div style={styles.card}>
        <h3
          style={{
            margin: "0 0 16px",
            fontSize: 16,
            fontWeight: 600,
            color: "#1a1a2e",
          }}
        >
          All Accounts
        </h3>
        {(!data?.accounts || data.accounts.length === 0) ? (
          <p style={{ color: "#94a3b8", textAlign: "center", padding: 20 }}>
            No accounts yet.
          </p>
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Name</th>
                <th style={styles.th}>Type</th>
                <th style={{ ...styles.th, textAlign: "right" }}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {data?.accounts.map((a: any) => (
                <tr key={a.id}>
                  <td style={styles.td}>
                    <span style={{ fontWeight: 500 }}>{a.name}</span>
                  </td>
                  <td style={styles.td}>
                    <span style={styles.typeBadge(a.type)}>{a.type}</span>
                  </td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    <span style={styles.amount(a.balance >= 0)}>
                      {formatDollars(a.balance)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function InvoicesPanel() {
  const { data, loading, refetch } = useQuery(GET_INVOICES, {
    fetchPolicy: "cache-and-network",
  });
  const [createInvoice] = useMutation(CREATE_INVOICE);
  const [sendInvoice] = useMutation(SEND_INVOICE);
  const [recordPayment] = useMutation(RECORD_PAYMENT);
  const [refundPayment] = useMutation(REFUND_PAYMENT);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [lineItems, setLineItems] = useState([{ description: "", amount: "" }]);
  const [dueDate, setDueDate] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const [payId, setPayId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payKey, setPayKey] = useState("");
  const [payError, setPayError] = useState<string | null>(null);

  const [refundId, setRefundId] = useState<string | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundKey, setRefundKey] = useState("");
  const [refundError, setRefundError] = useState<string | null>(null);

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setLineItems([{ description: "", amount: "" }]);
    setDueDate("");
    setCreateError(null);
  };

  const openPayModal = (invoiceId: string) => {
    setPayAmount("");
    setPayKey("");
    setPayError(null);
    setPayId(invoiceId);
  };

  const openRefundModal = (invoiceId: string) => {
    setRefundAmount("");
    setRefundKey("");
    setRefundError(null);
    setRefundId(invoiceId);
  };

  const handleCreateInvoice = async () => {
    const validItems = lineItems
      .map((li) => ({ description: li.description.trim(), dollars: parseFloat(li.amount) }))
      .filter((li) => li.description && li.dollars > 0);
    if (validItems.length === 0) {
      setCreateError("Add at least one line item with a description and a positive amount.");
      return;
    }
    if (!dueDate) {
      setCreateError("Due date is required.");
      return;
    }
    try {
      await createInvoice({
        variables: {
          lineItems: validItems.map((li) => ({
            description: li.description,
            amount: Math.round(li.dollars * 100),
          })),
          dueDate: new Date(dueDate).toISOString(),
        },
      });
    } catch (e: any) {
      setCreateError(e.message);
      return;
    }
    closeCreateModal();
    refetch();
  };

  const handleSend = async (id: string) => {
    await sendInvoice({ variables: { id } });
    refetch();
  };

  const handlePay = async (invoiceId: string, remaining: number) => {
    const dollars = parseFloat(payAmount);
    const amount = Math.round(dollars * 100);
    if (!dollars || dollars <= 0) {
      setPayError("Enter a positive amount.");
      return;
    }
    if (amount > remaining) {
      setPayError(`Amount can't exceed the remaining balance (${formatDollars(remaining)}).`);
      return;
    }
    if (!payKey.trim()) {
      setPayError("Idempotency key is required.");
      return;
    }
    try {
      await recordPayment({
        variables: { invoiceId, amount, idempotencyKey: payKey.trim() },
      });
    } catch (e: any) {
      setPayError(e.message);
      return;
    }
    setPayId(null);
    refetch();
  };

  const handleRefund = async (invoiceId: string, maxRefund: number) => {
    const dollars = parseFloat(refundAmount);
    const amount = Math.round(dollars * 100);
    if (!dollars || dollars <= 0) {
      setRefundError("Enter a positive amount.");
      return;
    }
    if (amount > maxRefund) {
      setRefundError(`Amount can't exceed what's been paid (${formatDollars(maxRefund)}).`);
      return;
    }
    if (!refundKey.trim()) {
      setRefundError("Idempotency key is required.");
      return;
    }
    try {
      await refundPayment({
        variables: { invoiceId, amount, idempotencyKey: refundKey.trim() },
      });
    } catch (e: any) {
      setRefundError(e.message);
      return;
    }
    setRefundId(null);
    refetch();
  };

  if (loading) return <Spinner />;

  const payInvoice = data?.invoices.find((i: any) => i.id === payId);
  const payRemaining = payInvoice ? payInvoice.totalAmount - payInvoice.paidAmount : 0;
  const refundInvoice = data?.invoices.find((i: any) => i.id === refundId);

  return (
    <div>
      <div
        style={{
          ...styles.card,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: 16,
            fontWeight: 600,
            color: "#1a1a2e",
          }}
        >
          All Invoices
        </h3>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{ ...styles.btn, ...styles.btnPrimary }}
        >
          + New Invoice
        </button>
      </div>

      <Modal open={showCreateModal} onClose={closeCreateModal} title="Create Invoice">
        {lineItems.map((li, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: 8,
              marginBottom: 8,
              alignItems: "center",
            }}
          >
            <input
              placeholder="Line item description"
              value={li.description}
              onChange={(e) => {
                const next = [...lineItems];
                next[i].description = e.target.value;
                setLineItems(next);
              }}
              style={{ ...styles.input, flex: 1 }}
            />
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="Amount ($)"
              value={li.amount}
              onChange={(e) => {
                const next = [...lineItems];
                next[i].amount = e.target.value;
                setLineItems(next);
              }}
              style={{ ...styles.input, width: 110 }}
            />
            {lineItems.length > 1 && (
              <button
                onClick={() => setLineItems(lineItems.filter((_, j) => j !== i))}
                style={{ ...styles.btn, ...styles.btnDanger }}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        <button
          onClick={() => setLineItems([...lineItems, { description: "", amount: "" }])}
          style={{ ...styles.btn, ...styles.btnOutline, marginBottom: 12 }}
        >
          + Add Item
        </button>
        <div style={{ marginBottom: 12 }}>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            style={{ ...styles.input, width: "100%" }}
          />
        </div>
        {createError && (
          <div style={{ fontSize: 12, color: "#ef4444", marginBottom: 12 }}>
            {createError}
          </div>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={closeCreateModal} style={{ ...styles.btn, ...styles.btnOutline }}>
            Cancel
          </button>
          <button onClick={handleCreateInvoice} style={{ ...styles.btn, ...styles.btnSuccess }}>
            Create Invoice
          </button>
        </div>
      </Modal>

      <Modal open={!!payId} onClose={() => setPayId(null)} title="Record Payment">
        <div style={{ fontSize: 13, color: "#64748b", marginBottom: 12 }}>
          Remaining balance: <strong>{formatDollars(payRemaining)}</strong>
        </div>
        <div style={{ marginBottom: 8 }}>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={payRemaining / 100}
            placeholder="Amount ($)"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            style={{ ...styles.input, width: "100%" }}
          />
        </div>
        <div style={{ marginBottom: 12 }}>
          <input
            placeholder="Idempotency key"
            value={payKey}
            onChange={(e) => setPayKey(e.target.value)}
            style={{ ...styles.input, width: "100%" }}
          />
        </div>
        {payError && (
          <div style={{ fontSize: 12, color: "#ef4444", marginBottom: 12 }}>{payError}</div>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={() => setPayId(null)} style={{ ...styles.btn, ...styles.btnOutline }}>
            Cancel
          </button>
          <button
            onClick={() => payId && handlePay(payId, payRemaining)}
            style={{ ...styles.btn, ...styles.btnSuccess }}
          >
            Submit Payment
          </button>
        </div>
      </Modal>

      <Modal open={!!refundId} onClose={() => setRefundId(null)} title="Record Refund">
        <div style={{ fontSize: 13, color: "#64748b", marginBottom: 12 }}>
          Amount paid so far: <strong>{formatDollars(refundInvoice?.paidAmount ?? 0)}</strong>
        </div>
        <div style={{ marginBottom: 8 }}>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={(refundInvoice?.paidAmount ?? 0) / 100}
            placeholder="Amount ($)"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            style={{ ...styles.input, width: "100%" }}
          />
        </div>
        <div style={{ marginBottom: 12 }}>
          <input
            placeholder="Idempotency key"
            value={refundKey}
            onChange={(e) => setRefundKey(e.target.value)}
            style={{ ...styles.input, width: "100%" }}
          />
        </div>
        {refundError && (
          <div style={{ fontSize: 12, color: "#ef4444", marginBottom: 12 }}>{refundError}</div>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={() => setRefundId(null)} style={{ ...styles.btn, ...styles.btnOutline }}>
            Cancel
          </button>
          <button
            onClick={() => refundId && handleRefund(refundId, refundInvoice?.paidAmount ?? 0)}
            style={{ ...styles.btn, ...styles.btnDanger }}
          >
            Submit Refund
          </button>
        </div>
      </Modal>

      <div style={styles.card}>
        {(!data?.invoices || data.invoices.length === 0) ? (
          <p style={{ color: "#94a3b8", textAlign: "center", padding: 20 }}>
            No invoices yet. Create one above.
          </p>
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Invoice</th>
                <th style={styles.th}>Status</th>
                <th style={{ ...styles.th, textAlign: "right" }}>Total</th>
                <th style={{ ...styles.th, textAlign: "right" }}>Paid</th>
                <th style={styles.th}>Due Date</th>
                <th style={styles.th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.invoices.map((inv: any) => {
                const remaining = inv.totalAmount - inv.paidAmount;
                return (
                <tr key={inv.id}>
                  <td style={styles.td}>
                    <span style={{ fontSize: 12, color: "#94a3b8" }}>
                      #{inv.id.slice(0, 8)}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <span style={styles.statusBadge(inv.status)}>
                      {inv.status}
                    </span>
                  </td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    <span style={{ fontWeight: 600 }}>
                      {formatDollars(inv.totalAmount)}
                    </span>
                  </td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    <span style={styles.amount(inv.paidAmount > 0)}>
                      {formatDollars(inv.paidAmount)}
                    </span>
                    {remaining > 0 && inv.status !== "DRAFT" && (
                      <div style={{ fontSize: 11, color: "#94a3b8" }}>
                        {formatDollars(remaining)} remaining
                      </div>
                    )}
                  </td>
                  <td style={styles.td}>
                    {new Date(inv.dueDate).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td style={styles.td}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {inv.status === "DRAFT" && (
                        <button
                          onClick={() => handleSend(inv.id)}
                          style={{ ...styles.btn, ...styles.btnPrimary }}
                        >
                          Send
                        </button>
                      )}
                      {(inv.status === "SENT" || inv.status === "OVERDUE") && (
                        <button
                          onClick={() => openPayModal(inv.id)}
                          style={{ ...styles.btn, ...styles.btnSuccess }}
                        >
                          Pay
                        </button>
                      )}
                      {inv.status === "PAID" && (
                        <span style={{ fontSize: 13, color: "#10b981" }}>
                          Paid
                        </span>
                      )}
                      {inv.paidAmount > 0 && (
                        <button
                          onClick={() => openRefundModal(inv.id)}
                          style={{ ...styles.btn, ...styles.btnDanger }}
                        >
                          Refund
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function LedgerPanel() {
  const { data, loading } = useQuery(GET_TRANSACTIONS, {
    fetchPolicy: "cache-and-network",
  });

  if (loading) return <Spinner />;

  return (
    <div>
      <div style={styles.card}>
        <h3
          style={{
            margin: "0 0 16px",
            fontSize: 16,
            fontWeight: 600,
            color: "#1a1a2e",
          }}
        >
          Transaction Ledger
        </h3>
        {(!data?.transactions || data.transactions.length === 0) ? (
          <p style={{ color: "#94a3b8", textAlign: "center", padding: 20 }}>
            No transactions yet.
          </p>
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>ID</th>
                <th style={styles.th}>Description</th>
                <th style={styles.th}>Entries</th>
                <th style={styles.th}>Date</th>
              </tr>
            </thead>
            <tbody>
              {data?.transactions.map((txn: any) => (
                <tr key={txn.id}>
                  <td style={styles.td}>
                    <span style={{ fontSize: 12, color: "#94a3b8" }}>
                      #{txn.id.slice(0, 8)}
                    </span>
                  </td>
                  <td style={{ ...styles.td, fontWeight: 500 }}>
                    {txn.description}
                  </td>
                  <td style={styles.td}>
                    {txn.entries.map((e: any) => (
                      <div
                        key={e.id}
                        style={{
                          display: "flex",
                          gap: 8,
                          alignItems: "center",
                          marginBottom: 2,
                        }}
                      >
                        <span style={styles.typeBadge(e.type)}>{e.type}</span>
                        <span style={styles.amount(e.type === "CREDIT")}>
                          {formatDollars(e.type === "DEBIT" ? -e.amount : e.amount)}
                        </span>
                        <span style={{ fontSize: 13, color: "#1a1a2e" }}>
                          {e.account?.name ?? e.accountId.slice(0, 8)}
                        </span>
                      </div>
                    ))}
                  </td>
                  <td style={{ ...styles.td, fontSize: 13, color: "#64748b" }}>
                    {new Date(txn.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default App;
