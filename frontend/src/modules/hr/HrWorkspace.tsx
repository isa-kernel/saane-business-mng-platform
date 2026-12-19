"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Activity, AlertTriangle, BriefcaseBusiness, CalendarDays, Check, ChevronDown, Clock3, FileText, HeartPulse, Plus, RefreshCw, Search, Settings2, Users, Wallet, X } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { ApiEnvelope, CurrentOrganization } from "@/types/auth";
import styles from "./HrWorkspace.module.scss";

type Tab = "overview" | "employees" | "attendance" | "shifts" | "leave" | "payroll" | "setup" | "reports";
type Branch = { id: string; code: string; name: string; status: string; isHeadquarters?: boolean };
type Employee = { id: string; branchId: string; employeeNumber: string; departmentId?: string | null; jobTitleId?: string | null; firstName: string; lastName: string; email?: string | null; phone?: string | null; employmentType: string; employmentStatus: string; hireDate: string; notes?: string | null };
type Department = { id: string; code: string; name: string; description?: string | null; isActive: boolean };
type JobTitle = { id: string; code: string; title: string; description?: string | null; isActive: boolean };
type Contract = { id: string; contractType: string; startDate: string; endDate?: string | null; basicSalary: string | number; currency: string; payFrequency: string; status: string };
type PayComponent = { id: string; code: string; name: string; componentType: "earning" | "deduction"; isTaxable: boolean; isActive: boolean };
type Shift = { id: string; code: string; name: string; startTime: string; endTime: string; breakMinutes: number; isActive: boolean };
type Attendance = { attendance: { id: string; employeeId: string; workDate: string; status: string; clockIn?: string | null; clockOut?: string | null; notes?: string | null }; employeeNumber: string; firstName: string; lastName: string };
type LeaveType = { id: string; code: string; name: string; annualAllowance: string | number; isPaid: boolean; requiresApproval: boolean; isActive: boolean };
type LeaveRequest = { request: { id: string; employeeId: string; leaveTypeId: string; startDate: string; endDate: string; daysRequested: string | number; status: string; reason?: string | null; decisionReason?: string | null }; employeeNumber: string; firstName: string; lastName: string; leaveType: string };
type PayrollRun = { id: string; runNumber: string; periodStart: string; periodEnd: string; paymentDate: string; currency: string; employeeCount: number; grossTotal: string | number; deductionTotal: string | number; netTotal: string | number; status: string };
type PayrollDetail = { run: PayrollRun; lines: { id: string; employeeNumber: string; employeeName: string; basicPay: string; earningsTotal: string; deductionsTotal: string; grossPay: string; netPay: string; components: { componentName: string; componentType: string; amount: string }[] }[] };
type Dashboard = { activeEmployees: number; pendingLeaveRequests: number; openPayrollRuns: number };
type ApiPage<T> = { items: T[]; total?: number; page?: number; limit?: number };
type Balance = { balance: { allocatedDays: string | number; usedDays: string | number; leaveYear: number }; leaveType: string; isPaid: boolean };

const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "overview", label: "Overview", icon: Activity }, { id: "employees", label: "Employees", icon: Users },
  { id: "attendance", label: "Attendance", icon: Clock3 }, { id: "shifts", label: "Shifts", icon: CalendarDays },
  { id: "leave", label: "Leave", icon: HeartPulse }, { id: "payroll", label: "Payroll", icon: Wallet },
  { id: "setup", label: "HR setup", icon: Settings2 }, { id: "reports", label: "Reports", icon: FileText },
];
const today = () => new Date().toISOString().slice(0, 10);
const dateText = (value?: string | null) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-KE") : "—";
const money = (value: string | number | null | undefined, currency = "KES") => new Intl.NumberFormat("en-KE", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value || 0));
const messageOf = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";
const statusClass = (value: string) => value.toLowerCase().replaceAll("_", "-");

export default function HrWorkspace({ organization }: { organization: CurrentOrganization }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState(organization.headquarters?.id || "");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [jobTitles, setJobTitles] = useState<JobTitle[]>([]);
  const [components, setComponents] = useState<PayComponent[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<PayrollRun[]>([]);
  const [payrollDetail, setPayrollDetail] = useState<PayrollDetail | null>(null);
  const [employeeDetail, setEmployeeDetail] = useState<Employee | null>(null);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [report, setReport] = useState<{ attendance: { status: string; count: number }[]; payroll: { currency: string; gross: string; deductions: string; net: string }[] } | null>(null);
  const [search, setSearch] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(today());
  const [reportFrom, setReportFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [reportTo, setReportTo] = useState(today());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<"employee" | "contract" | "component" | "assignComponent" | "department" | "jobTitle" | "attendance" | "shift" | "assignShift" | "leaveType" | "leaveRequest" | "leaveBalance" | "payroll" | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [employeeForm, setEmployeeForm] = useState({ employeeNumber: "", firstName: "", lastName: "", email: "", phone: "", departmentId: "", jobTitleId: "", employmentType: "permanent", hireDate: today(), notes: "" });
  const [contractForm, setContractForm] = useState({ contractType: "permanent", startDate: today(), endDate: "", basicSalary: "", currency: organization.defaultCurrency || "KES", payFrequency: "monthly", notes: "" });
  const [departmentForm, setDepartmentForm] = useState({ code: "", name: "", description: "" });
  const [jobTitleForm, setJobTitleForm] = useState({ code: "", title: "", description: "" });
  const [componentForm, setComponentForm] = useState({ code: "", name: "", componentType: "earning" as "earning" | "deduction", isTaxable: false });
  const [assignComponentForm, setAssignComponentForm] = useState({ componentId: "", amount: "", effectiveFrom: today(), effectiveTo: "" });
  const [attendanceForm, setAttendanceForm] = useState({ employeeId: "", workDate: today(), status: "present", notes: "" });
  const [shiftForm, setShiftForm] = useState({ code: "", name: "", startTime: "08:00", endTime: "17:00", breakMinutes: "60" });
  const [assignShiftForm, setAssignShiftForm] = useState({ employeeId: "", shiftId: "", workDate: today() });
  const [leaveTypeForm, setLeaveTypeForm] = useState({ code: "", name: "", annualAllowance: "21", isPaid: true, requiresApproval: true });
  const [leaveRequestForm, setLeaveRequestForm] = useState({ employeeId: "", leaveTypeId: "", startDate: today(), endDate: today(), daysRequested: "1", reason: "" });
  const [leaveBalanceForm, setLeaveBalanceForm] = useState({ employeeId: "", leaveTypeId: "", leaveYear: String(new Date().getFullYear()), allocatedDays: "21" });
  const [payrollForm, setPayrollForm] = useState({ periodStart: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`, periodEnd: today(), paymentDate: today(), currency: organization.defaultCurrency || "KES" });

  const activeBranches = useMemo(() => branches.filter((item) => item.status === "active"), [branches]);
  const branchName = activeBranches.find((item) => item.id === branchId)?.name || "Select branch";
  const activeEmployees = useMemo(() => employees.filter((item) => item.employmentStatus === "active"), [employees]);

  const loadBase = useCallback(async () => {
    const [branchResult, deptResult, titleResult, componentResult, leaveTypeResult] = await Promise.all([
      apiRequest<ApiEnvelope<{ branches: Branch[] }>>("/api/organization-admin/branches").catch(() => ({ data: { branches: organization.headquarters ? [{ ...organization.headquarters, status: "active", isHeadquarters: true }] : [] } } as ApiEnvelope<{ branches: Branch[] }>)),
      apiRequest<ApiEnvelope<Department[]>>("/api/hr/departments"),
      apiRequest<ApiEnvelope<JobTitle[]>>("/api/hr/job-titles"),
      apiRequest<ApiEnvelope<PayComponent[]>>("/api/hr/pay-components"),
      apiRequest<ApiEnvelope<LeaveType[]>>("/api/hr/leave-types"),
    ]);
    setBranches(branchResult.data.branches);
    setDepartments(deptResult.data);
    setJobTitles(titleResult.data);
    setComponents(componentResult.data);
    setLeaveTypes(leaveTypeResult.data);
    const preferred = branchResult.data.branches.find((item) => item.id === branchId && item.status === "active") || branchResult.data.branches.find((item) => item.isHeadquarters && item.status === "active") || branchResult.data.branches.find((item) => item.status === "active");
    if (preferred && preferred.id !== branchId) setBranchId(preferred.id);
  }, [branchId, organization.headquarters]);

  const loadBranch = useCallback(async (id: string) => {
    if (!id) return;
    const [dash, employeeResult, shiftResult, attendanceResult, payrollResult] = await Promise.all([
      apiRequest<ApiEnvelope<Dashboard>>(`/api/hr/branches/${id}/dashboard`),
      apiRequest<ApiEnvelope<ApiPage<Employee>>>(`/api/hr/branches/${id}/employees?limit=100&page=1${search ? `&q=${encodeURIComponent(search)}` : ""}`),
      apiRequest<ApiEnvelope<{ shifts: Shift[] }>>(`/api/hr/branches/${id}/shifts`),
      apiRequest<ApiEnvelope<Attendance[]>>(`/api/hr/branches/${id}/attendance?limit=100&page=1&from=${attendanceDate}&to=${attendanceDate}`),
      apiRequest<ApiEnvelope<PayrollRun[]>>(`/api/hr/branches/${id}/payroll?limit=100&page=1`),
    ]);
    setDashboard(dash.data); setEmployees(employeeResult.data.items); setShifts(shiftResult.data.shifts);
    setAttendance(attendanceResult.data); setPayrollRuns(payrollResult.data);
  }, [attendanceDate, search]);

  const loadLeave = useCallback(async () => {
    const result = await apiRequest<ApiEnvelope<LeaveRequest[]>>("/api/hr/leave-requests?limit=100&page=1");
    setLeaveRequests(result.data);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try { await loadBase(); if (branchId) await loadBranch(branchId); await loadLeave(); }
    catch (reason) { setError(messageOf(reason)); }
    finally { setLoading(false); }
  }, [loadBase, loadBranch, loadLeave, branchId]);

  useEffect(() => {
    if (!loading) return;
    void Promise.resolve().then(() => reload());
  }, [reload, loading]);

  useEffect(() => {
    if (!branchId) return;
    void Promise.resolve()
      .then(() => loadBranch(branchId))
      .catch((reason) => setError(messageOf(reason)));
  }, [branchId, loadBranch]);

  async function run(action: () => Promise<unknown>, success: string, refresh = true) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); setNotice(success); if (refresh) { await loadBase(); if (branchId) await loadBranch(branchId); await loadLeave(); } }
    catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  }

  function openEmployee(employee?: Employee) {
    setEditingEmployee(employee || null);
    setEmployeeForm(employee ? { employeeNumber: employee.employeeNumber, firstName: employee.firstName, lastName: employee.lastName, email: employee.email || "", phone: employee.phone || "", departmentId: employee.departmentId || "", jobTitleId: employee.jobTitleId || "", employmentType: employee.employmentType, hireDate: employee.hireDate, notes: employee.notes || "" } : { employeeNumber: "", firstName: "", lastName: "", email: "", phone: "", departmentId: "", jobTitleId: "", employmentType: "permanent", hireDate: today(), notes: "" });
    setModal("employee");
  }
  async function saveEmployee(event: FormEvent) {
    event.preventDefault();
    const body = { ...employeeForm, email: employeeForm.email || null, phone: employeeForm.phone || null, departmentId: employeeForm.departmentId || null, jobTitleId: employeeForm.jobTitleId || null, notes: employeeForm.notes || null };
    await run(() => apiRequest(`/api/hr/${editingEmployee ? `employees/${editingEmployee.id}` : `branches/${branchId}/employees`}`, { method: editingEmployee ? "PATCH" : "POST", body: JSON.stringify(editingEmployee ? { ...body, employeeNumber: undefined, hireDate: undefined } : body) }), editingEmployee ? "Employee updated." : "Employee created.");
    setModal(null);
  }
  async function openEmployeeDetail(employee: Employee) {
    setBusy(true); setError("");
    try {
      const [contractResult, balanceResult] = await Promise.all([
        apiRequest<ApiEnvelope<Contract[]>>(`/api/hr/employees/${employee.id}/contracts`),
        apiRequest<ApiEnvelope<Balance[]>>(`/api/hr/employees/${employee.id}/leave-balances?year=${new Date().getFullYear()}`).catch(() => ({ success: false, data: [] })),
      ]);
      setEmployeeDetail(employee); setContracts(contractResult.data); setBalances(balanceResult.data);
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  }
  async function createContract(event: FormEvent) {
    event.preventDefault(); if (!employeeDetail) return;
    await run(() => apiRequest(`/api/hr/employees/${employeeDetail.id}/contracts`, { method: "POST", body: JSON.stringify({ ...contractForm, basicSalary: Number(contractForm.basicSalary), endDate: contractForm.endDate || null, notes: contractForm.notes || null }) }), "Employment contract created.");
    const result = await apiRequest<ApiEnvelope<Contract[]>>(`/api/hr/employees/${employeeDetail.id}/contracts`); setContracts(result.data); setModal(null);
  }
  async function createPayComponent(event: FormEvent) {
    event.preventDefault(); await run(() => apiRequest("/api/hr/pay-components", { method: "POST", body: JSON.stringify(componentForm) }), "Pay component created."); setModal(null);
  }
  async function assignPayComponent(event: FormEvent) {
    event.preventDefault(); if (!employeeDetail) return;
    await run(() => apiRequest(`/api/hr/employees/${employeeDetail.id}/pay-components`, { method: "POST", body: JSON.stringify({ ...assignComponentForm, amount: Number(assignComponentForm.amount), effectiveTo: assignComponentForm.effectiveTo || null }) }), "Pay component assigned."); setModal(null);
  }
  async function saveDepartment(event: FormEvent) { event.preventDefault(); await run(() => apiRequest("/api/hr/departments", { method: "POST", body: JSON.stringify(departmentForm) }), "Department created."); setModal(null); }
  async function saveJobTitle(event: FormEvent) { event.preventDefault(); await run(() => apiRequest("/api/hr/job-titles", { method: "POST", body: JSON.stringify(jobTitleForm) }), "Job title created."); setModal(null); }
  async function saveAttendance(event: FormEvent) { event.preventDefault(); await run(() => apiRequest(`/api/hr/branches/${branchId}/attendance`, { method: "POST", body: JSON.stringify({ ...attendanceForm, notes: attendanceForm.notes || null }) }), "Attendance recorded."); setModal(null); }
  async function clock(action: "clock-in" | "clock-out", employeeId: string) { await run(() => apiRequest(`/api/hr/branches/${branchId}/attendance/${action}`, { method: "POST", body: JSON.stringify({ employeeId, workDate: today() }) }), action === "clock-in" ? "Employee clocked in." : "Employee clocked out."); }
  async function saveShift(event: FormEvent) { event.preventDefault(); await run(() => apiRequest(`/api/hr/branches/${branchId}/shifts`, { method: "POST", body: JSON.stringify({ ...shiftForm, breakMinutes: Number(shiftForm.breakMinutes) }) }), "Shift created."); setModal(null); }
  async function assignShift(event: FormEvent) { event.preventDefault(); await run(() => apiRequest(`/api/hr/branches/${branchId}/shifts/assign`, { method: "POST", body: JSON.stringify(assignShiftForm) }), "Shift assigned."); setModal(null); }
  async function saveLeaveType(event: FormEvent) { event.preventDefault(); await run(() => apiRequest("/api/hr/leave-types", { method: "POST", body: JSON.stringify({ ...leaveTypeForm, annualAllowance: Number(leaveTypeForm.annualAllowance) }) }), "Leave type created."); setModal(null); }
  async function requestLeave(event: FormEvent) { event.preventDefault(); await run(() => apiRequest("/api/hr/leave-requests", { method: "POST", body: JSON.stringify({ ...leaveRequestForm, daysRequested: Number(leaveRequestForm.daysRequested), reason: leaveRequestForm.reason || null }) }), "Leave request created."); setModal(null); }
  async function setLeaveBalance(event: FormEvent) { event.preventDefault(); await run(() => apiRequest("/api/hr/leave-balances", { method: "PUT", body: JSON.stringify({ ...leaveBalanceForm, leaveYear: Number(leaveBalanceForm.leaveYear), allocatedDays: Number(leaveBalanceForm.allocatedDays) }) }), "Leave balance saved."); setModal(null); }
  async function decideLeave(requestId: string, decision: "approve" | "reject") {
    const reason = decision === "reject" ? window.prompt("Reason for rejection (optional):") || "" : "";
    await run(() => apiRequest(`/api/hr/leave-requests/${requestId}/decision`, { method: "POST", body: JSON.stringify({ decision, reason: reason || undefined }) }), `Leave request ${decision === "approve" ? "approved" : "rejected"}.`);
  }
  async function createPayroll(event: FormEvent) { event.preventDefault(); await run(() => apiRequest(`/api/hr/branches/${branchId}/payroll`, { method: "POST", body: JSON.stringify({ ...payrollForm }) }), "Payroll run generated."); setModal(null); }
  async function openPayroll(run: PayrollRun) {
    setBusy(true); setError("");
    try { const result = await apiRequest<ApiEnvelope<PayrollDetail>>(`/api/hr/branches/${branchId}/payroll/${run.id}`); setPayrollDetail(result.data); }
    catch (reason) { setError(messageOf(reason)); } finally { setBusy(false); }
  }
  async function payrollAction(action: "submit" | "approve" | "pay" | "cancel") {
    if (!payrollDetail) return;
    const labels = { submit: "submit this payroll run", approve: "approve this payroll run", pay: "mark this payroll as paid", cancel: "cancel this payroll run" };
    if (!window.confirm(`Are you sure you want to ${labels[action]}?`)) return;
    await run(async () => {
      await apiRequest(`/api/hr/branches/${branchId}/payroll/${payrollDetail.run.id}/${action}`, { method: "POST" });
      const result = await apiRequest<ApiEnvelope<PayrollDetail>>(`/api/hr/branches/${branchId}/payroll/${payrollDetail.run.id}`);
      setPayrollDetail(result.data);
    }, `Payroll ${({ submit: "submitted", approve: "approved", pay: "marked paid", cancel: "cancelled" } as const)[action]}.`);
  }
  async function loadReports() {
    setBusy(true); setError("");
    try { const result = await apiRequest<ApiEnvelope<typeof report>>(`/api/hr/branches/${branchId}/reports?from=${reportFrom}&to=${reportTo}`); setReport(result.data); }
    catch (reason) { setError(messageOf(reason)); } finally { setBusy(false); }
  }

  const currency = organization.defaultCurrency || "KES";
  const employeeName = (employee: Employee) => `${employee.firstName} ${employee.lastName}`;
  const renderError = error && <div className={styles.alertError}><AlertTriangle size={16} />{error}<button onClick={() => setError("")} aria-label="Dismiss"><X size={15} /></button></div>;
  const renderNotice = notice && <div className={styles.alertSuccess}><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>;

  if (loading) return <div className={styles.loading}><RefreshCw className={styles.spin} size={17} />Loading HR workspace…</div>;

  return <div className={styles.workspace}>
    <div className={styles.heading}>
      <div><div className={styles.eyebrow}>SAANE BUSINESS PLATFORM / PEOPLE OPERATIONS</div><h1>People & HR</h1><p>Employee records, attendance, leave management and payroll operations.</p></div>
      <div className={styles.headingActions}>
        <label className={styles.branchPicker}><span>Branch</span><select value={branchId} onChange={(event) => { setBranchId(event.target.value); setEmployeeDetail(null); setPayrollDetail(null); }}>{activeBranches.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select><ChevronDown size={14} /></label>
        <button className={styles.refreshButton} onClick={() => void reload()} disabled={busy}><RefreshCw size={15} /> Refresh</button>
      </div>
    </div>
    {renderError}{renderNotice}
    <div className={styles.tabs}>{tabs.map((item) => { const Icon = item.icon; return <button key={item.id} className={`${styles.tab} ${tab === item.id ? styles.tabActive : ""}`} onClick={() => setTab(item.id)}><Icon size={14} />{item.label}</button>; })}</div>

    {tab === "overview" && <>
      <div className={styles.metrics}>
        <Metric label="Active employees" value={dashboard?.activeEmployees ?? activeEmployees.length} icon={<Users />} />
        <Metric label="Pending leave requests" value={dashboard?.pendingLeaveRequests ?? 0} icon={<CalendarDays />} warn={!!dashboard?.pendingLeaveRequests} />
        <Metric label="Open payroll runs" value={dashboard?.openPayrollRuns ?? 0} icon={<Wallet />} />
        <Metric label="Current branch" value={branchName} icon={<BriefcaseBusiness />} />
      </div>
      <div className={styles.overviewGrid}>
        <section className={styles.panel}><PanelHead title="Recent employees" subtitle="Latest employee records in this branch" /><DataTable headers={["Employee", "Department", "Status"]} empty="No employees found.">{employees.slice(0, 6).map((employee) => <tr key={employee.id}><td><b>{employeeName(employee)}</b><small>{employee.employeeNumber}</small></td><td>{departments.find((d) => d.id === employee.departmentId)?.name || "—"}</td><td><Status value={employee.employmentStatus} /></td></tr>)}</DataTable></section>
        <section className={styles.panel}><PanelHead title="Pending leave" subtitle="Requests awaiting a decision" /><DataTable headers={["Employee", "Leave", "Dates"]} empty="No leave requests.">{leaveRequests.filter((item) => item.request.status === "pending").slice(0, 6).map((item) => <tr key={item.request.id}><td><b>{item.firstName} {item.lastName}</b><small>{item.employeeNumber}</small></td><td>{item.leaveType}</td><td>{dateText(item.request.startDate)} – {dateText(item.request.endDate)}</td></tr>)}</DataTable></section>
      </div>
    </>}

    {tab === "employees" && <>
      <div className={styles.sectionIntro}><div><h2>Employee directory</h2><p>Create and manage employee profiles, contracts and compensation assignments.</p></div><button className={styles.primaryButton} onClick={() => openEmployee()}><Plus size={14} /> Add employee</button></div>
      <div className={styles.toolbar}><label className={styles.search}><Search size={15} /><input placeholder="Search name, number or email…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className={styles.helper}>{employees.length} employees loaded</span></div>
      <section className={styles.panel}><DataTable headers={["Employee", "Department / title", "Employment", "Hire date", "Status", "Actions"]} empty="No employees found.">{employees.map((employee) => <tr key={employee.id}><td><b>{employeeName(employee)}</b><small>{employee.employeeNumber} · {employee.email || employee.phone || "No contact"}</small></td><td>{departments.find((d) => d.id === employee.departmentId)?.name || "—"}<small>{jobTitles.find((j) => j.id === employee.jobTitleId)?.title || "—"}</small></td><td>{employee.employmentType.replaceAll("_", " ")}</td><td>{dateText(employee.hireDate)}</td><td><Status value={employee.employmentStatus} /></td><td><div className={styles.rowActions}><button className={styles.smallButton} onClick={() => void openEmployeeDetail(employee)}>View</button><button className={styles.smallButton} onClick={() => openEmployee(employee)}>Edit</button>{employee.employmentStatus === "active" && <><button className={styles.smallButton} onClick={() => void clock("clock-in", employee.id)}>Clock in</button><button className={styles.smallButton} onClick={() => void clock("clock-out", employee.id)}>Clock out</button></>}{employee.employmentStatus !== "terminated" && <button className={styles.smallButton} onClick={() => void run(() => apiRequest(`/api/hr/employees/${employee.id}`, { method: "PATCH", body: JSON.stringify({ employmentStatus: employee.employmentStatus === "active" ? "on_leave" : "active" }) }), "Employee status updated.")}>{employee.employmentStatus === "active" ? "Set leave" : "Activate"}</button>}</div></td></tr>)}</DataTable></section>
    </>}

    {tab === "attendance" && <>
      <div className={styles.sectionIntro}><div><h2>Attendance & time</h2><p>Daily attendance records and clock-in / clock-out actions.</p></div><div className={styles.actionRow}><input className={styles.inlineInput} type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} /><button className={styles.primaryButton} onClick={() => { setAttendanceForm({ employeeId: activeEmployees[0]?.id || "", workDate: attendanceDate, status: "present", notes: "" }); setModal("attendance"); }}><Plus size={14} /> Record attendance</button></div></div>
      <section className={styles.panel}><DataTable headers={["Employee", "Date", "Status", "Clock in", "Clock out", "Actions"]} empty="No attendance records for this date.">{attendance.map((item) => <tr key={item.attendance.id}><td><b>{item.firstName} {item.lastName}</b><small>{item.employeeNumber}</small></td><td>{dateText(item.attendance.workDate)}</td><td><Status value={item.attendance.status} /></td><td>{item.attendance.clockIn ? new Date(item.attendance.clockIn).toLocaleTimeString() : "—"}</td><td>{item.attendance.clockOut ? new Date(item.attendance.clockOut).toLocaleTimeString() : "—"}</td><td><div className={styles.rowActions}><button className={styles.smallButton} onClick={() => void clock("clock-in", item.attendance.employeeId)}>Clock in</button><button className={styles.smallButton} onClick={() => void clock("clock-out", item.attendance.employeeId)}>Clock out</button></div></td></tr>)}</DataTable></section>
      <p className={styles.helper}>Clock actions apply to today&apos;s date. Use “Record attendance” to enter or correct a historical date.</p>
    </>}

    {tab === "shifts" && <>
      <div className={styles.sectionIntro}><div><h2>Shift scheduling</h2><p>Configure branch shifts and assign active employees to dates.</p></div><div className={styles.actionRow}><button className={styles.secondaryButton} onClick={() => { setAssignShiftForm({ employeeId: activeEmployees[0]?.id || "", shiftId: shifts[0]?.id || "", workDate: today() }); setModal("assignShift"); }}>Assign shift</button><button className={styles.primaryButton} onClick={() => setModal("shift")}><Plus size={14} /> New shift</button></div></div>
      <section className={styles.panel}><DataTable headers={["Shift", "Hours", "Break", "Status"]} empty="No shifts configured.">{shifts.map((shift) => <tr key={shift.id}><td><b>{shift.name}</b><small>{shift.code}</small></td><td>{shift.startTime} – {shift.endTime}</td><td>{shift.breakMinutes} min</td><td><Status value={shift.isActive ? "active" : "inactive"} /></td></tr>)}</DataTable></section>
    </>}

    {tab === "leave" && <>
      <div className={styles.sectionIntro}><div><h2>Leave management</h2><p>Leave types, employee requests, balances and approvals.</p></div><div className={styles.actionRow}><button className={styles.secondaryButton} onClick={() => { setLeaveBalanceForm({ employeeId: activeEmployees[0]?.id || "", leaveTypeId: leaveTypes[0]?.id || "", leaveYear: String(new Date().getFullYear()), allocatedDays: "21" }); setModal("leaveBalance"); }}>Set balance</button><button className={styles.secondaryButton} onClick={() => { setLeaveRequestForm({ employeeId: activeEmployees[0]?.id || "", leaveTypeId: leaveTypes[0]?.id || "", startDate: today(), endDate: today(), daysRequested: "1", reason: "" }); setModal("leaveRequest"); }}>New request</button><button className={styles.primaryButton} onClick={() => setModal("leaveType")}><Plus size={14} /> Leave type</button></div></div>
      <div className={styles.overviewGrid}><section className={styles.panel}><PanelHead title="Leave requests" subtitle="Approve or reject pending requests" /><DataTable headers={["Employee", "Type", "Dates", "Days", "Status", "Decision"]} empty="No leave requests.">{leaveRequests.map((item) => <tr key={item.request.id}><td><b>{item.firstName} {item.lastName}</b><small>{item.employeeNumber}</small></td><td>{item.leaveType}</td><td>{dateText(item.request.startDate)} – {dateText(item.request.endDate)}</td><td>{item.request.daysRequested}</td><td><Status value={item.request.status} /></td><td>{item.request.status === "pending" ? <div className={styles.rowActions}><button className={styles.smallButton} onClick={() => void decideLeave(item.request.id, "approve")}>Approve</button><button className={styles.smallButton} onClick={() => void decideLeave(item.request.id, "reject")}>Reject</button></div> : item.request.decisionReason || "—"}</td></tr>)}</DataTable></section>
        <section className={styles.panel}><PanelHead title="Leave types" subtitle="Organization leave policies" /><DataTable headers={["Type", "Allowance", "Paid", "Approval"]} empty="No leave types configured.">{leaveTypes.map((item) => <tr key={item.id}><td><b>{item.name}</b><small>{item.code}</small></td><td>{item.annualAllowance} days</td><td>{item.isPaid ? "Paid" : "Unpaid"}</td><td>{item.requiresApproval ? "Required" : "Not required"}</td></tr>)}</DataTable></section></div>
    </>}

    {tab === "payroll" && <>
      <div className={styles.sectionIntro}><div><h2>Payroll runs</h2><p>Generate payroll from active employees, contracts and assigned pay components.</p></div><button className={styles.primaryButton} onClick={() => setModal("payroll")}><Plus size={14} /> Generate payroll</button></div>
      <section className={styles.panel}><DataTable headers={["Run", "Period", "Employees", "Gross", "Deductions", "Net pay", "Status", "Actions"]} empty="No payroll runs for this branch.">{payrollRuns.map((item) => <tr key={item.id}><td><b>{item.runNumber}</b><small>Payment: {dateText(item.paymentDate)}</small></td><td>{dateText(item.periodStart)} – {dateText(item.periodEnd)}</td><td>{item.employeeCount}</td><td>{money(item.grossTotal, item.currency)}</td><td>{money(item.deductionTotal, item.currency)}</td><td><b>{money(item.netTotal, item.currency)}</b></td><td><Status value={item.status} /></td><td><button className={styles.smallButton} onClick={() => void openPayroll(item)}>Details</button></td></tr>)}</DataTable></section>
      <p className={styles.helper}>Payroll calculations use the configured contract salary and active pay-component assignments. Statutory PAYE, SHIF and NSSF calculations are not automated by this backend.</p>
    </>}

    {tab === "setup" && <>
      <div className={styles.sectionIntro}><div><h2>HR configuration</h2><p>Manage departments, job titles and reusable earning / deduction components.</p></div></div>
      <div className={styles.setupGrid}>
        <section className={styles.panel}><PanelHead title="Departments" subtitle="Organization structure" /><form className={styles.inlineForm} onSubmit={saveDepartment}><input placeholder="Code" required value={departmentForm.code} onChange={(e) => setDepartmentForm({ ...departmentForm, code: e.target.value })} /><input placeholder="Department name" required value={departmentForm.name} onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })} /><button className={styles.primaryButton}><Plus size={13} /> Add</button></form><div className={styles.simpleList}>{departments.map((item) => <div key={item.id}><span><b>{item.name}</b><small>{item.code}</small></span><Status value={item.isActive ? "active" : "inactive"} /></div>)}</div></section>
        <section className={styles.panel}><PanelHead title="Job titles" subtitle="Roles and positions" /><form className={styles.inlineForm} onSubmit={saveJobTitle}><input placeholder="Code" required value={jobTitleForm.code} onChange={(e) => setJobTitleForm({ ...jobTitleForm, code: e.target.value })} /><input placeholder="Job title" required value={jobTitleForm.title} onChange={(e) => setJobTitleForm({ ...jobTitleForm, title: e.target.value })} /><button className={styles.primaryButton}><Plus size={13} /> Add</button></form><div className={styles.simpleList}>{jobTitles.map((item) => <div key={item.id}><span><b>{item.title}</b><small>{item.code}</small></span><Status value={item.isActive ? "active" : "inactive"} /></div>)}</div></section>
        <section className={styles.panel}><PanelHead title="Pay components" subtitle="Earnings and deductions" /><form className={styles.formGrid} onSubmit={createPayComponent}><label>Code<input required value={componentForm.code} onChange={(e) => setComponentForm({ ...componentForm, code: e.target.value })} /></label><label>Name<input required value={componentForm.name} onChange={(e) => setComponentForm({ ...componentForm, name: e.target.value })} /></label><label>Type<select value={componentForm.componentType} onChange={(e) => setComponentForm({ ...componentForm, componentType: e.target.value as "earning" | "deduction" })}><option value="earning">Earning</option><option value="deduction">Deduction</option></select></label><label className={styles.checkLabel}><input type="checkbox" checked={componentForm.isTaxable} onChange={(e) => setComponentForm({ ...componentForm, isTaxable: e.target.checked })} /> Taxable</label><div className={styles.modalActions}><button className={styles.primaryButton}><Plus size={13} /> Create component</button></div></form><div className={styles.simpleList}>{components.map((item) => <div key={item.id}><span><b>{item.name}</b><small>{item.code} · {item.componentType}</small></span><Status value={item.isActive ? "active" : "inactive"} /></div>)}</div></section>
      </div>
    </>}

    {tab === "reports" && <>
      <div className={styles.sectionIntro}><div><h2>HR reports</h2><p>Attendance totals and paid payroll summaries for the selected period.</p></div><div className={styles.actionRow}><input className={styles.inlineInput} type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} /><input className={styles.inlineInput} type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} /><button className={styles.primaryButton} onClick={() => void loadReports()} disabled={busy}>Generate report</button></div></div>
      <div className={styles.overviewGrid}><section className={styles.panel}><PanelHead title="Attendance summary" subtitle="Records grouped by attendance status" /><DataTable headers={["Status", "Records"]} empty="Generate a report to view attendance.">{(report?.attendance || []).map((item) => <tr key={item.status}><td><Status value={item.status} /></td><td>{item.count}</td></tr>)}</DataTable></section><section className={styles.panel}><PanelHead title="Paid payroll summary" subtitle="Totals for payroll runs marked paid" /><DataTable headers={["Currency", "Gross", "Deductions", "Net"]} empty="Generate a report to view paid payroll.">{(report?.payroll || []).map((item) => <tr key={item.currency}><td>{item.currency}</td><td>{money(item.gross, item.currency)}</td><td>{money(item.deductions, item.currency)}</td><td><b>{money(item.net, item.currency)}</b></td></tr>)}</DataTable></section></div>
    </>}

    {modal && <Modal title={modalTitle(modal)} onClose={() => setModal(null)}>
      {modal === "employee" && <form className={styles.formGrid} onSubmit={saveEmployee}>
        {!editingEmployee && <label>Employee number<input required value={employeeForm.employeeNumber} onChange={(e) => setEmployeeForm({ ...employeeForm, employeeNumber: e.target.value })} /></label>}
        <label>First name<input required value={employeeForm.firstName} onChange={(e) => setEmployeeForm({ ...employeeForm, firstName: e.target.value })} /></label><label>Last name<input required value={employeeForm.lastName} onChange={(e) => setEmployeeForm({ ...employeeForm, lastName: e.target.value })} /></label>
        <label>Email<input type="email" value={employeeForm.email} onChange={(e) => setEmployeeForm({ ...employeeForm, email: e.target.value })} /></label><label>Phone<input value={employeeForm.phone} onChange={(e) => setEmployeeForm({ ...employeeForm, phone: e.target.value })} /></label>
        <label>Department<select value={employeeForm.departmentId} onChange={(e) => setEmployeeForm({ ...employeeForm, departmentId: e.target.value })}><option value="">Unassigned</option>{departments.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Job title<select value={employeeForm.jobTitleId} onChange={(e) => setEmployeeForm({ ...employeeForm, jobTitleId: e.target.value })}><option value="">Unassigned</option>{jobTitles.filter((j) => j.isActive).map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</select></label>
        <label>Employment type<select value={employeeForm.employmentType} onChange={(e) => setEmployeeForm({ ...employeeForm, employmentType: e.target.value })}>{["permanent", "contract", "temporary", "casual", "intern"].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        {!editingEmployee && <label>Hire date<input type="date" required value={employeeForm.hireDate} onChange={(e) => setEmployeeForm({ ...employeeForm, hireDate: e.target.value })} /></label>}
        <label className={styles.fullWidth}>Notes<textarea value={employeeForm.notes} onChange={(e) => setEmployeeForm({ ...employeeForm, notes: e.target.value })} /></label>
        <div className={styles.modalActions}><button type="button" className={styles.secondaryButton} onClick={() => setModal(null)}>Cancel</button><button className={styles.primaryButton} disabled={busy}>Save employee</button></div>
      </form>}
      {modal === "contract" && <form className={styles.formGrid} onSubmit={createContract}>
        <label>Contract type<select value={contractForm.contractType} onChange={(e) => setContractForm({ ...contractForm, contractType: e.target.value })}>{["permanent", "fixed_term", "casual", "internship"].map((v) => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}</select></label><label>Basic salary<input required type="number" min="0" step="0.01" value={contractForm.basicSalary} onChange={(e) => setContractForm({ ...contractForm, basicSalary: e.target.value })} /></label>
        <label>Start date<input required type="date" value={contractForm.startDate} onChange={(e) => setContractForm({ ...contractForm, startDate: e.target.value })} /></label><label>End date<input type="date" value={contractForm.endDate} onChange={(e) => setContractForm({ ...contractForm, endDate: e.target.value })} /></label>
        <label>Currency<input required maxLength={3} value={contractForm.currency} onChange={(e) => setContractForm({ ...contractForm, currency: e.target.value.toUpperCase() })} /></label><label>Pay frequency<select value={contractForm.payFrequency} onChange={(e) => setContractForm({ ...contractForm, payFrequency: e.target.value })}>{["monthly", "weekly", "biweekly"].map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className={styles.fullWidth}>Notes<textarea value={contractForm.notes} onChange={(e) => setContractForm({ ...contractForm, notes: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton} disabled={busy}>Create contract</button></div>
      </form>}
      {modal === "assignComponent" && <form className={styles.formGrid} onSubmit={assignPayComponent}>
        <label>Component<select required value={assignComponentForm.componentId} onChange={(e) => setAssignComponentForm({ ...assignComponentForm, componentId: e.target.value })}><option value="">Select component</option>{components.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.componentType})</option>)}</select></label><label>Amount<input required type="number" min="0" step="0.01" value={assignComponentForm.amount} onChange={(e) => setAssignComponentForm({ ...assignComponentForm, amount: e.target.value })} /></label><label>Effective from<input type="date" required value={assignComponentForm.effectiveFrom} onChange={(e) => setAssignComponentForm({ ...assignComponentForm, effectiveFrom: e.target.value })} /></label><label>Effective to<input type="date" value={assignComponentForm.effectiveTo} onChange={(e) => setAssignComponentForm({ ...assignComponentForm, effectiveTo: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Assign component</button></div>
      </form>}
      {modal === "department" && <form className={styles.formGrid} onSubmit={saveDepartment}><label>Code<input required value={departmentForm.code} onChange={(e) => setDepartmentForm({ ...departmentForm, code: e.target.value })} /></label><label>Name<input required value={departmentForm.name} onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })} /></label><label className={styles.fullWidth}>Description<input value={departmentForm.description} onChange={(e) => setDepartmentForm({ ...departmentForm, description: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Create department</button></div></form>}
      {modal === "jobTitle" && <form className={styles.formGrid} onSubmit={saveJobTitle}><label>Code<input required value={jobTitleForm.code} onChange={(e) => setJobTitleForm({ ...jobTitleForm, code: e.target.value })} /></label><label>Title<input required value={jobTitleForm.title} onChange={(e) => setJobTitleForm({ ...jobTitleForm, title: e.target.value })} /></label><label className={styles.fullWidth}>Description<input value={jobTitleForm.description} onChange={(e) => setJobTitleForm({ ...jobTitleForm, description: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Create job title</button></div></form>}
      {modal === "component" && <form className={styles.formGrid} onSubmit={createPayComponent}><label>Code<input required value={componentForm.code} onChange={(e) => setComponentForm({ ...componentForm, code: e.target.value })} /></label><label>Name<input required value={componentForm.name} onChange={(e) => setComponentForm({ ...componentForm, name: e.target.value })} /></label><label>Type<select value={componentForm.componentType} onChange={(e) => setComponentForm({ ...componentForm, componentType: e.target.value as "earning" | "deduction" })}><option value="earning">Earning</option><option value="deduction">Deduction</option></select></label><label className={styles.checkLabel}><input type="checkbox" checked={componentForm.isTaxable} onChange={(e) => setComponentForm({ ...componentForm, isTaxable: e.target.checked })} /> Taxable</label><div className={styles.modalActions}><button className={styles.primaryButton}>Create component</button></div></form>}
      {modal === "attendance" && <form className={styles.formGrid} onSubmit={saveAttendance}><label>Employee<select required value={attendanceForm.employeeId} onChange={(e) => setAttendanceForm({ ...attendanceForm, employeeId: e.target.value })}><option value="">Select employee</option>{activeEmployees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)} · {e.employeeNumber}</option>)}</select></label><label>Date<input required type="date" value={attendanceForm.workDate} onChange={(e) => setAttendanceForm({ ...attendanceForm, workDate: e.target.value })} /></label><label>Status<select value={attendanceForm.status} onChange={(e) => setAttendanceForm({ ...attendanceForm, status: e.target.value })}>{["present", "late", "absent", "half_day", "remote"].map((v) => <option key={v}>{v}</option>)}</select></label><label className={styles.fullWidth}>Notes<input value={attendanceForm.notes} onChange={(e) => setAttendanceForm({ ...attendanceForm, notes: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Save attendance</button></div></form>}
      {modal === "shift" && <form className={styles.formGrid} onSubmit={saveShift}><label>Code<input required value={shiftForm.code} onChange={(e) => setShiftForm({ ...shiftForm, code: e.target.value })} /></label><label>Name<input required value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} /></label><label>Start<input type="time" required value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} /></label><label>End<input type="time" required value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} /></label><label>Break minutes<input type="number" min="0" max="600" value={shiftForm.breakMinutes} onChange={(e) => setShiftForm({ ...shiftForm, breakMinutes: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Create shift</button></div></form>}
      {modal === "assignShift" && <form className={styles.formGrid} onSubmit={assignShift}><label>Employee<select required value={assignShiftForm.employeeId} onChange={(e) => setAssignShiftForm({ ...assignShiftForm, employeeId: e.target.value })}><option value="">Select employee</option>{activeEmployees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)}</option>)}</select></label><label>Shift<select required value={assignShiftForm.shiftId} onChange={(e) => setAssignShiftForm({ ...assignShiftForm, shiftId: e.target.value })}><option value="">Select shift</option>{shifts.filter((s) => s.isActive).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Date<input type="date" required value={assignShiftForm.workDate} onChange={(e) => setAssignShiftForm({ ...assignShiftForm, workDate: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Assign shift</button></div></form>}
      {modal === "leaveType" && <form className={styles.formGrid} onSubmit={saveLeaveType}><label>Code<input required value={leaveTypeForm.code} onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, code: e.target.value })} /></label><label>Name<input required value={leaveTypeForm.name} onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, name: e.target.value })} /></label><label>Annual allowance (days)<input type="number" min="0" step="0.5" value={leaveTypeForm.annualAllowance} onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, annualAllowance: e.target.value })} /></label><label className={styles.checkLabel}><input type="checkbox" checked={leaveTypeForm.isPaid} onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, isPaid: e.target.checked })} /> Paid leave</label><label className={styles.checkLabel}><input type="checkbox" checked={leaveTypeForm.requiresApproval} onChange={(e) => setLeaveTypeForm({ ...leaveTypeForm, requiresApproval: e.target.checked })} /> Requires approval</label><div className={styles.modalActions}><button className={styles.primaryButton}>Create leave type</button></div></form>}
      {modal === "leaveRequest" && <form className={styles.formGrid} onSubmit={requestLeave}><label>Employee<select required value={leaveRequestForm.employeeId} onChange={(e) => setLeaveRequestForm({ ...leaveRequestForm, employeeId: e.target.value })}><option value="">Select employee</option>{activeEmployees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)}</option>)}</select></label><label>Leave type<select required value={leaveRequestForm.leaveTypeId} onChange={(e) => setLeaveRequestForm({ ...leaveRequestForm, leaveTypeId: e.target.value })}><option value="">Select type</option>{leaveTypes.filter((t) => t.isActive).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Start date<input type="date" required value={leaveRequestForm.startDate} onChange={(e) => setLeaveRequestForm({ ...leaveRequestForm, startDate: e.target.value })} /></label><label>End date<input type="date" required value={leaveRequestForm.endDate} onChange={(e) => setLeaveRequestForm({ ...leaveRequestForm, endDate: e.target.value })} /></label><label>Days requested<input type="number" min="0.5" step="0.5" required value={leaveRequestForm.daysRequested} onChange={(e) => setLeaveRequestForm({ ...leaveRequestForm, daysRequested: e.target.value })} /></label><label className={styles.fullWidth}>Reason<input value={leaveRequestForm.reason} onChange={(e) => setLeaveRequestForm({ ...leaveRequestForm, reason: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Submit request</button></div></form>}
      {modal === "leaveBalance" && <form className={styles.formGrid} onSubmit={setLeaveBalance}><label>Employee<select required value={leaveBalanceForm.employeeId} onChange={(e) => setLeaveBalanceForm({ ...leaveBalanceForm, employeeId: e.target.value })}><option value="">Select employee</option>{employees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)}</option>)}</select></label><label>Leave type<select required value={leaveBalanceForm.leaveTypeId} onChange={(e) => setLeaveBalanceForm({ ...leaveBalanceForm, leaveTypeId: e.target.value })}><option value="">Select type</option>{leaveTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Leave year<input type="number" min="2000" max="2200" required value={leaveBalanceForm.leaveYear} onChange={(e) => setLeaveBalanceForm({ ...leaveBalanceForm, leaveYear: e.target.value })} /></label><label>Allocated days<input type="number" min="0" step="0.5" required value={leaveBalanceForm.allocatedDays} onChange={(e) => setLeaveBalanceForm({ ...leaveBalanceForm, allocatedDays: e.target.value })} /></label><div className={styles.modalActions}><button className={styles.primaryButton}>Save balance</button></div></form>}
      {modal === "payroll" && <form className={styles.formGrid} onSubmit={createPayroll}><label>Period start<input type="date" required value={payrollForm.periodStart} onChange={(e) => setPayrollForm({ ...payrollForm, periodStart: e.target.value })} /></label><label>Period end<input type="date" required value={payrollForm.periodEnd} onChange={(e) => setPayrollForm({ ...payrollForm, periodEnd: e.target.value })} /></label><label>Payment date<input type="date" required value={payrollForm.paymentDate} onChange={(e) => setPayrollForm({ ...payrollForm, paymentDate: e.target.value })} /></label><label>Currency<input required maxLength={3} value={payrollForm.currency} onChange={(e) => setPayrollForm({ ...payrollForm, currency: e.target.value.toUpperCase() })} /></label><p className={`${styles.helper} ${styles.fullWidth}`}>The backend generates payroll for active employees with a valid active contract overlapping this period.</p><div className={styles.modalActions}><button className={styles.primaryButton} disabled={busy}>Generate payroll</button></div></form>}
    </Modal>}

    {employeeDetail && <div className={styles.modalBackdrop} onClick={() => setEmployeeDetail(null)}><section className={`${styles.modal} ${styles.detailModal}`} onClick={(e) => e.stopPropagation()}><div className={styles.modalHead}><div><div className={styles.eyebrow}>EMPLOYEE PROFILE</div><h2>{employeeName(employeeDetail)}</h2><p>{employeeDetail.employeeNumber} · {employeeDetail.employmentStatus}</p></div><button className={styles.closeButton} onClick={() => setEmployeeDetail(null)}><X size={18} /></button></div><div className={styles.actionRow}><button className={styles.primaryButton} onClick={() => { setContractForm({ contractType: "permanent", startDate: today(), endDate: "", basicSalary: "", currency, payFrequency: "monthly", notes: "" }); setModal("contract"); }}>Add contract</button><button className={styles.secondaryButton} onClick={() => { setAssignComponentForm({ componentId: components.find((c) => c.isActive)?.id || "", amount: "", effectiveFrom: today(), effectiveTo: "" }); setModal("assignComponent"); }}>Assign pay component</button></div><section className={styles.panel}><PanelHead title="Employment contracts" subtitle="Contract history and salary terms" /><DataTable headers={["Type", "Period", "Basic salary", "Frequency", "Status"]} empty="No contracts recorded.">{contracts.map((item) => <tr key={item.id}><td>{item.contractType}</td><td>{dateText(item.startDate)} – {dateText(item.endDate)}</td><td>{money(item.basicSalary, item.currency)}</td><td>{item.payFrequency}</td><td><Status value={item.status} /></td></tr>)}</DataTable></section><section className={styles.panel}><PanelHead title="Leave balances" subtitle={`${new Date().getFullYear()} allocations`} /><DataTable headers={["Leave type", "Allocated", "Used", "Remaining"]} empty="No leave balances configured.">{balances.map((item, i) => <tr key={`${item.leaveType}-${i}`}><td>{item.leaveType}</td><td>{item.balance.allocatedDays}</td><td>{item.balance.usedDays}</td><td>{Number(item.balance.allocatedDays) - Number(item.balance.usedDays)}</td></tr>)}</DataTable></section></section></div>}

    {payrollDetail && <div className={styles.modalBackdrop} onClick={() => setPayrollDetail(null)}><section className={`${styles.modal} ${styles.detailModal}`} onClick={(e) => e.stopPropagation()}><div className={styles.modalHead}><div><div className={styles.eyebrow}>PAYROLL RUN</div><h2>{payrollDetail.run.runNumber}</h2><p>{dateText(payrollDetail.run.periodStart)} – {dateText(payrollDetail.run.periodEnd)} · <Status value={payrollDetail.run.status} /></p></div><button className={styles.closeButton} onClick={() => setPayrollDetail(null)}><X size={18} /></button></div><div className={styles.metrics}><Metric label="Gross" value={money(payrollDetail.run.grossTotal, payrollDetail.run.currency)} icon={<Wallet />} /><Metric label="Deductions" value={money(payrollDetail.run.deductionTotal, payrollDetail.run.currency)} icon={<Activity />} /><Metric label="Net pay" value={money(payrollDetail.run.netTotal, payrollDetail.run.currency)} icon={<Check />} /></div><div className={styles.actionRow}>{payrollDetail.run.status === "draft" && <button className={styles.primaryButton} onClick={() => void payrollAction("submit")}>Submit</button>}{payrollDetail.run.status === "submitted" && <button className={styles.primaryButton} onClick={() => void payrollAction("approve")}>Approve</button>}{payrollDetail.run.status === "approved" && <button className={styles.primaryButton} onClick={() => void payrollAction("pay")}>Mark paid</button>}{["draft", "submitted"].includes(payrollDetail.run.status) && <button className={styles.secondaryButton} onClick={() => void payrollAction("cancel")}>Cancel run</button>}</div><section className={styles.panel}><PanelHead title="Payroll lines" subtitle={`${payrollDetail.lines.length} employees included`} /><DataTable headers={["Employee", "Basic", "Earnings", "Deductions", "Gross", "Net"]} empty="No payroll lines.">{payrollDetail.lines.map((line) => <tr key={line.id}><td><b>{line.employeeName}</b><small>{line.employeeNumber}</small></td><td>{money(line.basicPay, payrollDetail.run.currency)}</td><td>{money(line.earningsTotal, payrollDetail.run.currency)}</td><td>{money(line.deductionsTotal, payrollDetail.run.currency)}</td><td>{money(line.grossPay, payrollDetail.run.currency)}</td><td><b>{money(line.netPay, payrollDetail.run.currency)}</b></td></tr>)}</DataTable></section></section></div>}
  </div>;
}

function modalTitle(modal: string) {
  const titles: Record<string, string> = { employee: "Employee profile", contract: "Employment contract", component: "Create pay component", assignComponent: "Assign pay component", department: "Create department", jobTitle: "Create job title", attendance: "Record attendance", shift: "Create shift", assignShift: "Assign shift", leaveType: "Create leave type", leaveRequest: "New leave request", leaveBalance: "Set leave balance", payroll: "Generate payroll run" };
  return titles[modal] || "HR details";
}
function Metric({ label, value, icon, warn = false }: { label: string; value: string | number; icon: ReactNode; warn?: boolean }) { return <div className={styles.metric}><span className={`${styles.metricIcon} ${warn ? styles.metricWarn : ""}`}>{icon}</span><div><small>{label}</small><b>{value}</b></div></div>; }
function Status({ value }: { value: string }) { return <span className={`${styles.status} ${styles[`status_${statusClass(value)}`] || ""}`}>{value.replaceAll("_", " ")}</span>; }
function PanelHead({ title, subtitle }: { title: string; subtitle: string }) { return <div className={styles.panelHead}><div><h3>{title}</h3><p>{subtitle}</p></div></div>; }
function DataTable({ headers, children, empty }: { headers: string[]; children: ReactNode; empty: string }) { const rows = Array.isArray(children) ? children : children ? [children] : []; return <div className={styles.tableWrap}><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.length ? children : <tr><td colSpan={headers.length} className={styles.empty}>{empty}</td></tr>}</tbody></table></div>; }
function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className={styles.modalBackdrop} style={{ zIndex: 130 }} onClick={onClose}><section className={styles.modal} onClick={(event) => event.stopPropagation()}><div className={styles.modalHead}><div><div className={styles.eyebrow}>SAANE PEOPLE OPERATIONS</div><h2>{title}</h2></div><button className={styles.closeButton} onClick={onClose}><X size={18} /></button></div>{children}</section></div>; }
