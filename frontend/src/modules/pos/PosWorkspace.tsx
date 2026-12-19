"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, Banknote, BarChart3, Calculator, Check, ClipboardList, CreditCard, Printer, RefreshCw, Search, Settings2, ShoppingCart, Wallet, X } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, CurrentOrganization } from "@/types/auth";
import styles from "./PosWorkspace.module.scss";

type Tab = "overview" | "register" | "checkout" | "sales" | "returns" | "reports" | "receipt";
type Branch = { id: string; code: string; name: string; status: string; isHeadquarters?: boolean };
type Session = { id: string; status: "open" | "closed"; openingFloat: string; countedCash?: string | null; expectedCash?: string | null; cashDifference?: string | null; openedAt: string; closedAt?: string | null; cashierId?: string };
type Product = { id: string; sku: string; name: string; sellingPrice: string | number; quantityAvailable: string | number; unitAbbreviation: string; trackInventory: boolean };
type Sale = { id: string; saleNumber: string; status: string; currency: string; subtotal: string; discountTotal: string; taxTotal: string; total: string; returnedTotal: string; changeDue: string; customerName?: string | null; customerPhone?: string | null; completedAt: string };
type SaleDetail = Sale & { lines: { id: string; productId: string; sku: string; productName: string; quantity: string; unitPrice: string; discountAmount: string; lineTotal: string; returnedQuantity: string }[]; payments: { id: string; method: string; amount: string; reference?: string | null; status: string }[]; returns: ReturnRecord[]; cashier?: { firstName: string; lastName: string }; organization?: { name: string; address?: string }; branch?: { name: string; address?: string }; receiptSettings?: ReceiptSettings | null };
type ReturnRecord = { id: string; returnNumber: string; saleId: string; saleNumber: string; status: string; reason: string; refundMethod: string; refundTotal: string; createdAt: string; cashierFirstName?: string; cashierLastName?: string };
type ReceiptSettings = { displayName?: string | null; address?: string | null; phone?: string | null; email?: string | null; website?: string | null; logoUrl?: string | null; footer?: string | null; showTaxBreakdown: boolean };
type PageData<T> = { items: T[]; pagination: { page: number; limit: number; total: number } };
type Envelope<T> = ApiEnvelope<T>;
const money = (v: string | number | null | undefined, currency: string) => new Intl.NumberFormat("en-KE", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(v || 0));
const qty = (v: string | number | null | undefined) => Number(v || 0).toLocaleString("en-KE", { maximumFractionDigits: 3 });
const date = (v?: string | null) => v ? new Date(v).toLocaleString() : "—";
const errorText = (e: unknown) => e instanceof Error ? e.message : "The request could not be completed.";
const query = (v: Record<string, string | undefined>) => { const p = new URLSearchParams(); Object.entries(v).forEach(([k, x]) => { if (x) p.set(k, x); }); return p.toString() ? `?${p}` : ""; };

export default function PosWorkspace({ organization }: { organization: CurrentOrganization }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState(organization.headquarters?.id || "");
  const [session, setSession] = useState<Session | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [selectedSale, setSelectedSale] = useState<SaleDetail | null>(null);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [report, setReport] = useState<any>(null);
  const [cashiers, setCashiers] = useState<any[]>([]);
  const [reconciliation, setReconciliation] = useState<any>(null);
  const [receiptSettings, setReceiptSettings] = useState<ReceiptSettings>({ showTaxBreakdown: true });
  const [search, setSearch] = useState("");
  const [saleSearch, setSaleSearch] = useState("");
  const [returnSearch, setReturnSearch] = useState("");
  const [cart, setCart] = useState<{ product: Product; quantity: number; discountAmount: number }[]>([]);
  const [payments, setPayments] = useState<{ method: "cash" | "mpesa" | "card" | "other"; amount: string; reference: string }[]>([{ method: "cash", amount: "", reference: "" }]);
  const [customer, setCustomer] = useState({ customerName: "", customerPhone: "", customerEmail: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<"open" | "close" | "cash" | "void" | "return" | "session" | null>(null);
  const [openingFloat, setOpeningFloat] = useState("0");
  const [countedCash, setCountedCash] = useState("0");
  const [reason, setReason] = useState("");
  const [cashMovement, setCashMovement] = useState({ movementType: "cash_in", amount: "", reason: "" });
  const [returnForm, setReturnForm] = useState({ reason: "", refundMethod: "cash", refundReference: "", registerSessionId: "" });
  const [returnLines, setReturnLines] = useState<Record<string, { quantity: string; restock: boolean }>>({});
  const [reportDates, setReportDates] = useState({ from: "", to: "" });
  const currency = organization.defaultCurrency || "KES";
  const total = useMemo(() => cart.reduce((sum, item) => sum + Math.max(0, Number(item.product.sellingPrice) * item.quantity - item.discountAmount), 0), [cart]);
  const nonCash = payments.filter((p) => p.method !== "cash").reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const cashAmount = payments.filter((p) => p.method === "cash").reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const dueCash = Math.max(0, total - nonCash);
  const change = Math.max(0, cashAmount - dueCash);
  const base = `/api/pos/branches/${branchId}`;
  const dates = query({ from: reportDates.from ? new Date(`${reportDates.from}T00:00:00`).toISOString() : undefined, to: reportDates.to ? new Date(`${reportDates.to}T23:59:59`).toISOString() : undefined });

  const loadBranches = useCallback(async () => {
    try {
      const result = await apiRequest<Envelope<{ branches: Branch[] }>>("/api/organization-admin/branches");
      setBranches(result.data.branches.filter((b) => b.status === "active"));
      if (!branchId && result.data.branches[0]) setBranchId(result.data.branches[0].id);
    } catch {
      if (organization.headquarters) { setBranches([{ ...organization.headquarters, status: "active", isHeadquarters: true }]); if (!branchId) setBranchId(organization.headquarters.id); }
    }
  }, [branchId, organization.headquarters]);
  const loadCore = useCallback(async () => {
    if (!branchId) return;
    setLoading(true); setError("");
    try {
      const [current, recent, returnData, settings] = await Promise.all([
        apiRequest<Envelope<{ session: Session | null }>>(`${base}/register/current`),
        apiRequest<Envelope<PageData<Sale>>>(`${base}/sales?limit=8`),
        apiRequest<Envelope<PageData<ReturnRecord>>>(`${base}/returns?limit=8`).catch(() => null),
        apiRequest<Envelope<{ settings: ReceiptSettings | null }>>(`${base}/receipt-settings`).catch(() => null),
      ]);
      setSession(current.data.session); setSales(recent.data.items);
      if (returnData) setReturns(returnData.data.items);
      if (settings?.data.settings) setReceiptSettings(settings.data.settings);
    } catch (e) { setError(errorText(e)); } finally { setLoading(false); }
  }, [base, branchId]);
  useEffect(() => { void loadBranches(); }, [loadBranches]);
  useEffect(() => { void loadCore(); }, [loadCore]);

  const loadProducts = async (term = search) => {
    const result = await apiRequest<Envelope<{ products: Product[] }>>(`${base}/products${query({ q: term, limit: "50" })}`);
    setProducts(result.data.products);
  };
  const loadSales = async () => {
    const result = await apiRequest<Envelope<PageData<Sale>>>(`${base}/sales${query({ q: saleSearch, limit: "100" })}`);
    setSales(result.data.items);
  };
  const loadReturns = async () => {
    const result = await apiRequest<Envelope<PageData<ReturnRecord>>>(`${base}/returns${query({ q: returnSearch, limit: "100" })}`);
    setReturns(result.data.items);
  };
  const loadReports = async () => {
    const [s, c, r] = await Promise.all([
      apiRequest<Envelope<any>>(`${base}/reports/sales${dates}`),
      apiRequest<Envelope<{ cashiers: any[] }>>(`${base}/reports/cashiers${dates}`),
      apiRequest<Envelope<any>>(`${base}/reconciliation/payments${dates}`),
    ]);
    setReport(s.data); setCashiers(c.data.cashiers); setReconciliation(r.data);
  };
  const run = async (fn: () => Promise<void>, success?: string) => {
    setBusy(true); setError(""); setNotice("");
    try { await fn(); if (success) setNotice(success); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const openRegister = () => run(async () => {
    const result = await apiRequest<Envelope<{ session: Session }>>(`${base}/register/open`, { method: "POST", body: JSON.stringify({ openingFloat: Number(openingFloat) }) });
    setSession(result.data.session); setModal(null);
  }, "Register opened.");
  const closeRegister = () => run(async () => {
    if (!session) return;
    const result = await apiRequest<Envelope<{ session: Session }>>(`${base}/register/${session.id}/close`, { method: "POST", body: JSON.stringify({ countedCash: Number(countedCash) }) });
    setSession(result.data.session); setModal(null);
  }, "Register closed.");
  const submitCashMovement = () => run(async () => {
    if (!session) return;
    await apiRequest(`${base}/register/${session.id}/cash-movements`, { method: "POST", body: JSON.stringify({ ...cashMovement, amount: Number(cashMovement.amount) }) });
    setModal(null); setCashMovement({ movementType: "cash_in", amount: "", reason: "" }); await loadCore();
  }, "Cash movement recorded.");
  const checkout = () => run(async () => {
    if (!session) throw new Error("Open a register session before checkout.");
    const payload = {
      registerSessionId: session.id, ...customer,
      items: cart.map((x) => ({ productId: x.product.id, quantity: x.quantity, discountAmount: x.discountAmount })),
      payments: payments.filter((p) => Number(p.amount) > 0).map((p) => ({ method: p.method, amount: Number(p.amount), ...(p.reference ? { reference: p.reference } : {}) })),
    };
    const result = await apiRequest<Envelope<{ sale: Sale }>>(`${base}/checkout`, { method: "POST", body: JSON.stringify(payload) });
    const detail = await apiRequest<Envelope<{ sale: SaleDetail }>>(`${base}/sales/${result.data.sale.id}`);
    setSelectedSale(detail.data.sale); setCart([]); setCustomer({ customerName: "", customerPhone: "", customerEmail: "", notes: "" }); setPayments([{ method: "cash", amount: "", reference: "" }]); await loadCore(); setTab("sales");
  }, "Sale completed.");
  const viewSale = async (id: string) => run(async () => {
    const result = await apiRequest<Envelope<{ sale: SaleDetail }>>(`${base}/sales/${id}`);
    setSelectedSale(result.data.sale);
  });
  const voidSale = (sale: Sale) => run(async () => {
    await apiRequest(`${base}/sales/${sale.id}/void`, { method: "POST", body: JSON.stringify({ reason }) });
    setModal(null); setReason(""); setSelectedSale(null); await loadSales();
  }, "Sale voided and stock restored.");
  const createReturn = () => run(async () => {
    if (!selectedSale || !session) throw new Error("An open register session is required to create a return.");
    const items = selectedSale.lines.filter((line) => Number(returnLines[line.id]?.quantity || 0) > 0).map((line) => ({ saleLineId: line.id, quantity: Number(returnLines[line.id].quantity), restock: returnLines[line.id].restock }));
    if (!items.length) throw new Error("Enter a return quantity for at least one sale line.");
    await apiRequest(`${base}/sales/${selectedSale.id}/returns`, { method: "POST", body: JSON.stringify({ ...returnForm, registerSessionId: session.id, items }) });
    setModal(null); setReturnLines({}); await loadReturns(); await viewSale(selectedSale.id);
  }, "Return submitted for approval.");
  const decideReturn = (item: ReturnRecord, decision: "approve" | "reject") => run(async () => {
    await apiRequest(`${base}/returns/${item.id}/decision`, { method: "POST", body: JSON.stringify({ decision, ...(decision === "approve" && item.refundMethod === "cash" && session ? { registerSessionId: session.id } : {}) }) });
    await loadReturns(); if (selectedSale) await viewSale(selectedSale.id);
  }, `Return ${decision === "approve" ? "approved" : "rejected"}.`);
  const saveSettings = () => run(async () => {
    await apiRequest(`${base}/receipt-settings`, { method: "PUT", body: JSON.stringify(receiptSettings) });
  }, "Receipt settings saved.");
  const openSessionDetail = (id: string) => run(async () => {
    const result = await apiRequest<Envelope<{ detail: any }>>(`${base}/register/sessions/${id}`);
    setSessions([result.data.detail]); setModal("session");
  });

  const addProduct = (product: Product) => setCart((old) => {
    const found = old.find((x) => x.product.id === product.id);
    return found ? old.map((x) => x.product.id === product.id ? { ...x, quantity: x.quantity + 1 } : x) : [...old, { product, quantity: 1, discountAmount: 0 }];
  });
  const updateCart = (id: string, field: "quantity" | "discountAmount", value: number) => setCart((old) => old.map((x) => x.product.id === id ? { ...x, [field]: Math.max(0, value) } : x));
  const setPayment = (index: number, patch: Partial<(typeof payments)[number]>) => setPayments((old) => old.map((p, i) => i === index ? { ...p, ...patch } : p));
  const addPayment = () => setPayments((old) => old.length < 5 ? [...old, { method: "mpesa", amount: "", reference: "" }] : old);

  const exportSales = () => {
    const rows = [["Sale","Status","Customer","Total","Refunded","Date"], ...sales.map((s) => [s.saleNumber,s.status,s.customerName || "",s.total,s.returnedTotal,s.completedAt])];
    const csv = rows.map((row) => row.map((v) => `"${String(v ?? "").replaceAll('"','""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "saane-pos-sales.csv"; a.click(); URL.revokeObjectURL(url);
  };
  const printReceipt = () => { if (selectedSale) window.print(); };
  const tabs: { id: Tab; label: string; icon: typeof ShoppingCart }[] = [
    { id: "overview", label: "Overview", icon: BarChart3 }, { id: "register", label: "Register", icon: Wallet },
    { id: "checkout", label: "Checkout", icon: ShoppingCart }, { id: "sales", label: "Sales & receipts", icon: ClipboardList },
    { id: "returns", label: "Returns", icon: RefreshCw }, { id: "reports", label: "Reports", icon: Calculator },
    { id: "receipt", label: "Receipt setup", icon: Settings2 },
  ];

  return <div className={styles.workspace}>
    <div className={styles.heading}><div><div className={styles.eyebrow}>SAANE POINT OF SALE</div><h1>Point of Sale</h1><p>Register operations, checkout, sales, returns and reconciliation.</p></div><div className={styles.headingActions}><label className={styles.branchPicker}>Branch<select value={branchId} onChange={(e) => setBranchId(e.target.value)}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.code}</option>)}</select></label><button className={styles.refreshButton} onClick={() => void loadCore()}><RefreshCw size={14}/> Refresh</button></div></div>
    {error && <div className={styles.alertError}><X size={15}/>{error}<button onClick={() => setError("")}>×</button></div>}
    {notice && <div className={styles.alertSuccess}><Check size={15}/>{notice}<button onClick={() => setNotice("")}>×</button></div>}
    <div className={styles.tabs}>{tabs.map((item) => <button key={item.id} className={`${styles.tab} ${tab === item.id ? styles.tabActive : ""}`} onClick={() => { setTab(item.id); setError(""); if (item.id === "checkout") void loadProducts(""); if (item.id === "sales") void loadSales(); if (item.id === "returns") void loadReturns(); if (item.id === "reports") void run(loadReports); }}>{<item.icon size={14}/ >}{item.label}</button>)}</div>
    {loading ? <div className={styles.loading}><RefreshCw className={styles.spin} size={17}/> Loading POS…</div> : <>
    {tab === "overview" && <><div className={styles.metrics}><div className={styles.metric}><span><Wallet/></span><small>Register</small><b>{session ? "Open" : "Closed"}</b></div><div className={styles.metric}><span><ShoppingCart/></span><small>Recent sales</small><b>{sales.length}</b></div><div className={styles.metric}><span><Banknote/></span><small>Latest sale</small><b>{sales[0] ? money(sales[0].total,currency) : money(0,currency)}</b></div><div className={styles.metric}><span><RefreshCw/></span><small>Recent returns</small><b>{returns.length}</b></div></div><section className={styles.panel}><div className={styles.panelHead}><div><h2>Register status</h2><p>{session ? `Opened ${date(session.openedAt)}` : "No active register session for this branch."}</p></div>{session ? <button className={styles.primaryButton} onClick={() => setModal("close")}>Close register</button> : <button className={styles.primaryButton} onClick={() => setModal("open")}>Open register</button>}</div>{session && <div className={styles.actionRow}><button className={styles.secondaryButton} onClick={() => setModal("cash")}>Record cash movement</button><button className={styles.secondaryButton} onClick={() => setTab("checkout")}>Start checkout</button></div>}</section><section className={styles.panel}><div className={styles.panelHead}><div><h2>Recent sales</h2><p>Latest transactions for this branch.</p></div><button className={styles.textButton} onClick={() => setTab("sales")}>View all</button></div><SalesTable sales={sales} currency={currency} onView={viewSale}/></section></>}
    {tab === "register" && <><section className={styles.panel}><div className={styles.panelHead}><div><h2>Cash register</h2><p>Manage the active cashier session and cash movements.</p></div>{session ? <span className={styles.statusActive}>Session open</span> : <button className={styles.primaryButton} onClick={() => setModal("open")}>Open register</button>}</div>{session ? <div className={styles.sessionGrid}><div><small>Opening float</small><b>{money(session.openingFloat,currency)}</b></div><div><small>Opened</small><b>{date(session.openedAt)}</b></div><div><small>Cashier session</small><b>Active</b></div><div className={styles.actionRow}><button className={styles.secondaryButton} onClick={() => setModal("cash")}>Cash in / out</button><button className={styles.primaryButton} onClick={() => setModal("close")}>Close & reconcile</button></div></div> : <p className={styles.empty}>Open a register session to start accepting sales.</p>}</section><section className={styles.panel}><div className={styles.panelHead}><div><h2>Register sessions</h2><p>Recent sessions and cash reconciliation details.</p></div><button className={styles.secondaryButton} onClick={() => void run(async () => { const r=await apiRequest<Envelope<PageData<any>>>(`${base}/register/sessions?limit=50`); setSessions(r.data.items); })}>Load sessions</button></div><div className={styles.tableWrap}><table><thead><tr><th>Cashier</th><th>Status</th><th>Opening float</th><th>Opened</th><th/></tr></thead><tbody>{sessions.filter((x) => x.session).map((x) => <tr key={x.session.id}><td>{x.cashierFirstName} {x.cashierLastName}</td><td>{x.session.status}</td><td>{money(x.session.openingFloat,currency)}</td><td>{date(x.session.openedAt)}</td><td><button className={styles.smallButton} onClick={() => void openSessionDetail(x.session.id)}>Details</button></td></tr>)}</tbody></table>{!sessions.length && <p className={styles.empty}>Load register sessions to view history.</p>}</div></section></>}
    {tab === "checkout" && <div className={styles.checkoutGrid}><section className={styles.panel}><div className={styles.panelHead}><div><h2>Find products</h2><p>Search active products available for POS.</p></div><button className={styles.secondaryButton} onClick={() => void run(() => loadProducts())}><RefreshCw size={13}/></button></div><div className={styles.search}><Search size={15}/><input value={search} placeholder="Search by product name or SKU" onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void run(() => loadProducts()); }}/><button onClick={() => void run(() => loadProducts())}>Search</button></div><div className={styles.productGrid}>{products.map((p) => <button className={styles.productCard} key={p.id} onClick={() => addProduct(p)}><b>{p.name}</b><small>{p.sku} · {p.trackInventory ? `${qty(p.quantityAvailable)} ${p.unitAbbreviation} available` : "Not stock tracked"}</small><strong>{money(p.sellingPrice,currency)}</strong></button>)}</div></section><section className={styles.panel}><div className={styles.panelHead}><div><h2>Current sale</h2><p>{session ? "Ready to checkout." : "Open a register session first."}</p></div><span className={styles.status}>{cart.length} lines</span></div>{cart.map((item) => <div className={styles.cartLine} key={item.product.id}><div><b>{item.product.name}</b><small>{money(item.product.sellingPrice,currency)} each</small></div><label>Qty<input type="number" min="0.001" step="0.001" value={item.quantity} onChange={(e) => updateCart(item.product.id,"quantity",Number(e.target.value))}/></label><label>Discount<input type="number" min="0" step="0.01" value={item.discountAmount} onChange={(e) => updateCart(item.product.id,"discountAmount",Number(e.target.value))}/></label><button className={styles.iconButton} onClick={() => setCart((old) => old.filter((x) => x.product.id !== item.product.id))}><X size={14}/></button></div>)}{!cart.length && <p className={styles.empty}>Select products to add them to this sale.</p>}<div className={styles.customerGrid}><input placeholder="Customer name (optional)" value={customer.customerName} onChange={(e) => setCustomer({...customer,customerName:e.target.value})}/><input placeholder="Phone" value={customer.customerPhone} onChange={(e) => setCustomer({...customer,customerPhone:e.target.value})}/><input placeholder="Email" value={customer.customerEmail} onChange={(e) => setCustomer({...customer,customerEmail:e.target.value})}/></div><div className={styles.totalLine}><span>Subtotal before discounts</span><b>{money(cart.reduce((s,x)=>s+Number(x.product.sellingPrice)*x.quantity,0),currency)}</b></div><div className={styles.totalLine}><span>Sale total</span><strong>{money(total,currency)}</strong></div><div className={styles.panelHead}><h3>Payments</h3><button className={styles.textButton} onClick={addPayment} disabled={payments.length>=5}>+ Split payment</button></div>{payments.map((p,i)=><div className={styles.paymentRow} key={i}><select value={p.method} onChange={(e)=>setPayment(i,{method:e.target.value as any})}><option value="cash">Cash</option><option value="mpesa">M-Pesa</option><option value="card">Card</option><option value="other">Other</option></select><input type="number" min="0" step="0.01" placeholder="Amount" value={p.amount} onChange={(e)=>setPayment(i,{amount:e.target.value})}/><input placeholder="Reference (optional)" value={p.reference} onChange={(e)=>setPayment(i,{reference:e.target.value})}/>{payments.length>1&&<button className={styles.iconButton} onClick={()=>setPayments(old=>old.filter((_,n)=>n!==i))}><X size={13}/></button>}</div>)}<div className={styles.totalLine}><span>Cash change due</span><b>{money(change,currency)}</b></div><button className={styles.primaryButton} disabled={!session||!cart.length||busy||payments.every(p=>Number(p.amount)<=0)} onClick={()=>void checkout()}><CreditCard size={15}/> Complete sale</button>{!session&&<p className={styles.helper}>Open a register session before completing a sale.</p>}</section></div>}
    {tab === "sales" && <section className={styles.panel}><div className={styles.panelHead}><div><h2>Sales history</h2><p>Search, inspect, print and manage completed sales.</p></div><button className={styles.secondaryButton} onClick={exportSales}>Export CSV</button></div><div className={styles.search}><Search size={15}/><input value={saleSearch} placeholder="Sale number, customer, phone or payment reference" onChange={(e)=>setSaleSearch(e.target.value)} onKeyDown={(e)=>e.key==="Enter"&&void run(loadSales)}/><button onClick={()=>void run(loadSales)}>Search</button></div><SalesTable sales={sales} currency={currency} onView={viewSale}/>{selectedSale&&<div className={styles.detailPanel}><div className={styles.panelHead}><div><h2>{selectedSale.saleNumber}</h2><p>{date(selectedSale.completedAt)} · {selectedSale.status}</p></div><div className={styles.actionRow}><button className={styles.secondaryButton} onClick={printReceipt}><Printer size={13}/> Print receipt</button>{selectedSale.status==="completed"&&<><button className={styles.secondaryButton} onClick={()=>{setReason("");setModal("void");}}>Void sale</button><button className={styles.primaryButton} onClick={()=>{setReturnLines(Object.fromEntries(selectedSale.lines.map(l=>[l.id,{quantity:"",restock:true}])));setReturnForm({...returnForm,reason:"",registerSessionId:session?.id||""});setModal("return");}}>Return items</button></>}</div></div><div className={styles.tableWrap}><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Discount</th><th>Total</th></tr></thead><tbody>{selectedSale.lines.map(l=><tr key={l.id}><td>{l.productName}<small>{l.sku}</small></td><td>{qty(l.quantity)}</td><td>{money(l.unitPrice,currency)}</td><td>{money(l.discountAmount,currency)}</td><td>{money(l.lineTotal,currency)}</td></tr>)}</tbody></table></div><div className={styles.totalLine}><span>Total / refunded</span><b>{money(selectedSale.total,currency)} / {money(selectedSale.returnedTotal,currency)}</b></div><h3>Payments</h3>{selectedSale.payments.map(p=><div className={styles.simpleRow} key={p.id}><span>{p.method.toUpperCase()} {p.reference&&`· ${p.reference}`}</span><b>{money(p.amount,currency)}</b></div>)}{selectedSale.returns.length>0&&<><h3>Returns</h3>{selectedSale.returns.map(r=><div className={styles.simpleRow} key={r.id}><span>{r.returnNumber} · {r.status}</span><b>{money(r.refundTotal,currency)}</b></div>)}</>}</div>}</section>}
    {tab === "returns" && <section className={styles.panel}><div className={styles.panelHead}><div><h2>Returns & refunds</h2><p>Review return requests and approve or reject pending requests.</p></div><button className={styles.refreshButton} onClick={()=>void run(loadReturns)}><RefreshCw size={13}/> Refresh</button></div><div className={styles.search}><Search size={15}/><input placeholder="Return or sale number" value={returnSearch} onChange={(e)=>setReturnSearch(e.target.value)} onKeyDown={(e)=>e.key==="Enter"&&void run(loadReturns)}/><button onClick={()=>void run(loadReturns)}>Search</button></div><div className={styles.tableWrap}><table><thead><tr><th>Return</th><th>Sale</th><th>Reason</th><th>Method</th><th>Refund</th><th>Status</th><th>Action</th></tr></thead><tbody>{returns.map(r=><tr key={r.id}><td><b>{r.returnNumber}</b><small>{date(r.createdAt)}</small></td><td>{r.saleNumber}</td><td className={styles.reason}>{r.reason}</td><td>{r.refundMethod}</td><td>{money(r.refundTotal,currency)}</td><td><span className={styles.status}>{r.status}</span></td><td>{r.status==="pending"&&<div className={styles.actionRow}><button className={styles.smallButton} disabled={r.refundMethod==="cash"&&!session} onClick={()=>void run(()=>decideReturn(r,"approve"))}>Approve</button><button className={styles.smallButton} onClick={()=>void run(()=>decideReturn(r,"reject"))}>Reject</button></div>}</td></tr>)}</tbody></table>{!returns.length&&<p className={styles.empty}>No return records found.</p>}</div>{!session&&<p className={styles.helper}>Cash refunds require an open register session to approve.</p>}</section>}
    {tab === "reports" && <><section className={styles.panel}><div className={styles.panelHead}><div><h2>POS reporting</h2><p>Internal sales, cashier and payment reconciliation summaries.</p></div><div className={styles.dateFilters}><label>From<input type="date" value={reportDates.from} onChange={(e)=>setReportDates({...reportDates,from:e.target.value})}/></label><label>To<input type="date" value={reportDates.to} onChange={(e)=>setReportDates({...reportDates,to:e.target.value})}/></label><button className={styles.primaryButton} onClick={()=>void run(loadReports)}>Run report</button></div></div>{report&&<><div className={styles.metrics}>{Object.entries(report.summary||{}).map(([k,v])=><div className={styles.metric} key={k}><small>{k.replace(/[A-Z]/g," $&")}</small><b>{typeof v==="number"?v:money(String(v),currency)}</b></div>)}</div><h3>Cashier performance</h3><div className={styles.tableWrap}><table><thead><tr><th>Cashier</th><th>Sales</th><th>Voids</th><th>Gross</th><th>Discounts</th><th>Refunds</th><th>Net</th><th>Cash difference</th></tr></thead><tbody>{cashiers.map((c:any)=><tr key={c.cashierId}><td>{c.firstName} {c.lastName}</td><td>{c.saleCount}</td><td>{c.voidCount}</td><td>{money(c.gross,currency)}</td><td>{money(c.discounts,currency)}</td><td>{money(c.refunds,currency)}</td><td>{money(c.net,currency)}</td><td>{money(c.sessions.cashDifference,currency)}</td></tr>)}</tbody></table></div></>}</section>{reconciliation&&<section className={styles.panel}><div className={styles.panelHead}><div><h2>Payment reconciliation</h2><p>{reconciliation.note}</p></div></div><div className={styles.tableWrap}><table><thead><tr><th>Method</th><th>Captured payments</th><th>Refunds</th><th>Net</th></tr></thead><tbody>{(["cash","mpesa","card","other"] as const).map(k=><tr key={k}><td>{k.toUpperCase()}</td><td>{money(reconciliation.payments[k],currency)}</td><td>{money(reconciliation.refunds[k],currency)}</td><td>{money(reconciliation.netByMethod[k],currency)}</td></tr>)}</tbody></table></div><p className={styles.helper}>Reconciliation reflects SAANE POS records only; it does not verify transactions with M-Pesa, banks or card processors.</p></section>}</>}
    {tab === "receipt" && <section className={styles.panel}><div className={styles.panelHead}><div><h2>Receipt settings</h2><p>Configure the branch details displayed on printed receipts.</p></div><button className={styles.primaryButton} onClick={()=>void run(saveSettings)}>Save settings</button></div><div className={styles.settingsGrid}>{([["displayName","Display name"],["address","Address"],["phone","Phone"],["email","Email"],["website","Website"],["logoUrl","Logo URL"],["footer","Footer message"]] as const).map(([key,label])=><label key={key}>{label}{key==="address"||key==="footer"?<textarea rows={3} value={receiptSettings[key]||""} onChange={(e)=>setReceiptSettings({...receiptSettings,[key]:e.target.value})}/>:<input value={receiptSettings[key]||""} onChange={(e)=>setReceiptSettings({...receiptSettings,[key]:e.target.value})}/>}</label>)}<label className={styles.checkLabel}><input type="checkbox" checked={receiptSettings.showTaxBreakdown} onChange={(e)=>setReceiptSettings({...receiptSettings,showTaxBreakdown:e.target.checked})}/> Show tax breakdown</label></div></section>}
    </>}
    {modal&&<div className={styles.modalBackdrop}><div className={styles.modal}><div className={styles.modalHead}><h2>{modal==="open"?"Open register":modal==="close"?"Close register":modal==="cash"?"Cash movement":modal==="void"?"Void sale":modal==="return"?"Create return": "Register session details"}</h2><button className={styles.iconButton} onClick={()=>setModal(null)}><X size={16}/></button></div>
      {modal==="open"&&<div className={styles.formGrid}><label>Opening float ({currency})<input type="number" min="0" step="0.01" value={openingFloat} onChange={(e)=>setOpeningFloat(e.target.value)}/></label><button className={styles.primaryButton} onClick={()=>void openRegister()} disabled={busy}>Open register</button></div>}
      {modal==="close"&&<div className={styles.formGrid}><label>Counted cash ({currency})<input type="number" min="0" step="0.01" value={countedCash} onChange={(e)=>setCountedCash(e.target.value)}/></label><p className={styles.helper}>The backend calculates expected cash and the cash difference.</p><button className={styles.primaryButton} onClick={()=>void closeRegister()} disabled={busy}>Close session</button></div>}
      {modal==="cash"&&<div className={styles.formGrid}><label>Movement<select value={cashMovement.movementType} onChange={(e)=>setCashMovement({...cashMovement,movementType:e.target.value})}><option value="cash_in">Cash in</option><option value="cash_out">Cash out</option></select></label><label>Amount<input type="number" min="0.01" step="0.01" value={cashMovement.amount} onChange={(e)=>setCashMovement({...cashMovement,amount:e.target.value})}/></label><label>Reason<input value={cashMovement.reason} onChange={(e)=>setCashMovement({...cashMovement,reason:e.target.value})}/></label><button className={styles.primaryButton} onClick={()=>void submitCashMovement()} disabled={busy}>Record movement</button></div>}
      {modal==="void"&&<div className={styles.formGrid}><p>Only completed cash-only sales can be voided. Stock will be restored by the backend.</p><label>Reason<textarea value={reason} onChange={(e)=>setReason(e.target.value)}/></label><button className={styles.primaryButton} onClick={()=>selectedSale&&void voidSale(selectedSale)} disabled={busy||reason.trim().length<3}>Confirm void</button></div>}
      {modal==="return"&&selectedSale&&<div className={styles.formGrid}><label>Reason<input value={returnForm.reason} onChange={(e)=>setReturnForm({...returnForm,reason:e.target.value})}/></label><label>Refund method<select value={returnForm.refundMethod} onChange={(e)=>setReturnForm({...returnForm,refundMethod:e.target.value})}><option value="cash">Cash</option><option value="mpesa">M-Pesa</option><option value="card">Card</option><option value="other">Other</option></select></label><label>Refund reference<input value={returnForm.refundReference} onChange={(e)=>setReturnForm({...returnForm,refundReference:e.target.value})}/></label>{selectedSale.lines.map(l=><div className={styles.returnLine} key={l.id}><b>{l.productName}</b><small>Sold {qty(l.quantity)} · already returned {qty(l.returnedQuantity)}</small><label>Return quantity<input type="number" min="0" max={Number(l.quantity)-Number(l.returnedQuantity)} step="0.001" value={returnLines[l.id]?.quantity||""} onChange={(e)=>setReturnLines({...returnLines,[l.id]:{...returnLines[l.id],quantity:e.target.value}})}/></label><label><input type="checkbox" checked={returnLines[l.id]?.restock??true} onChange={(e)=>setReturnLines({...returnLines,[l.id]:{...returnLines[l.id],restock:e.target.checked}})}/> Restock</label></div>)}<button className={styles.primaryButton} onClick={()=>void createReturn()} disabled={busy||returnForm.reason.trim().length<3}>Submit return for approval</button></div>}
      {modal==="session"&&sessions[0]&&<><pre className={styles.sessionPre}>{JSON.stringify(sessions[0],null,2)}</pre><button className={styles.secondaryButton} onClick={()=>setModal(null)}>Close</button></>}
    </div></div>}
    {selectedSale&&<div className={styles.printOnly}><h2>{selectedSale.receiptSettings?.displayName||selectedSale.organization?.name||organization.name}</h2><p>{selectedSale.receiptSettings?.address||selectedSale.branch?.address||""}</p><h3>Receipt {selectedSale.saleNumber}</h3><p>{date(selectedSale.completedAt)} · {selectedSale.cashier?.firstName} {selectedSale.cashier?.lastName}</p>{selectedSale.lines.map(l=><p key={l.id}>{l.productName} × {qty(l.quantity)} — {money(l.lineTotal,currency)}</p>)}<hr/><b>Total: {money(selectedSale.total,currency)}</b><p>{selectedSale.receiptSettings?.footer}</p></div>}
  </div>;
}

function SalesTable({ sales, currency, onView }: { sales: Sale[]; currency: string; onView: (id: string) => void }) {
  return <div className={styles.tableWrap}><table><thead><tr><th>Sale</th><th>Customer</th><th>Status</th><th>Total</th><th>Refunded</th><th>Date</th><th/></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td><b>{s.saleNumber}</b></td><td>{s.customerName||"Walk-in"}<small>{s.customerPhone}</small></td><td><span className={styles.status}>{s.status}</span></td><td>{money(s.total,currency)}</td><td>{money(s.returnedTotal,currency)}</td><td>{date(s.completedAt)}</td><td><button className={styles.smallButton} onClick={()=>onView(s.id)}>Details</button></td></tr>)}</tbody></table>{!sales.length&&<p className={styles.empty}>No sales found.</p>}</div>;
}
