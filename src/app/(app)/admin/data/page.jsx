"use client";

// Data explorer: look at the records of each table, filter them and export CSV

import clsx from "clsx";
import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Database, Search, Download, ChevronLeft, ChevronRight, Check, Minus } from "lucide-react";
import { get, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { downloadFile } from "@/lib/download";
import { fmtDate } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import ScrollRow from "@/components/ui/ScrollRow";
import Bar from "@/components/ui/Bar";
import DepartmentSelect from "@/components/admin/DepartmentSelect";
import { Table, Td, Tr } from "@/components/admin/Table";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Status words grouped by colour: green, yellow and red
const OK = ["ACTIVE", "APPROVED", "ACCEPTED", "DONE", "VERIFIED", "COMPLETED", "IN_DEVELOPMENT", "SUPERVISOR_ASSIGNED", "FINAL"];
const WAIT = ["PENDING", "SUBMITTED", "IN_PROGRESS", "UPCOMING", "PROPOSAL_SUBMITTED", "SEEKING_SUPERVISOR", "FORMING", "MID", "MID_EVALUATION", "FINAL_EVALUATION", "TODO", "DRAFT"];
const BAD = ["REJECTED", "EXPIRED", "REVISION_REQUIRED", "REVISION_REQUESTED", "CANCELLED"];
// Turns IN_PROGRESS into "In progress"
const pretty = (v) => String(v).toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

// Shows one table cell in the right form for its type
function Cell({ col, value }) {
  if (value == null || value === "") return <span className="text-ink-3">—</span>;
  switch (col.type) {
    case "status": {
      const tone = OK.includes(value) ? "ok" : BAD.includes(value) ? "risk" : WAIT.includes(value) ? "marigold" : "neutral";
      return <Badge tone={tone}>{pretty(value)}</Badge>;
    }
    case "bool":
      return value ? <Check className="h-4 w-4 text-ok" aria-label="Yes" /> : <Minus className="h-4 w-4 text-ink-3" aria-label="No" />;
    case "date":
      return <span className="whitespace-nowrap">{fmtDate(value)}</span>;
    case "percent":
      return (
        <span className="flex min-w-[110px] items-center gap-2">
          <Bar value={value} className="flex-1" />
          <span className="num w-9 text-right text-[13px]">{Math.round(value)}%</span>
        </span>
      );
    case "risk": {
      const pct = Math.round(value * 100);
      return <Badge tone={value >= 0.65 ? "risk" : value >= 0.35 ? "warn" : "ok"}>{pct}%</Badge>;
    }
    case "number":
      return <span className="num">{value}</span>;
    default: {
      const text = String(value);
      return (
        <span className="block max-w-[280px] truncate" title={text.length > 40 ? text : undefined}>
          {text}
        </span>
      );
    }
  }
}

export default function DataExplorerPage() {
  const { user } = useAuth();
  const [table, setTable] = useState("groups");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [departmentId, setDepartmentId] = useState("");

  // Search after the user stops typing
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const dep = departmentId ? { departmentId } : {};
  const tables = useQuery({ queryKey: ["admin", "data", "tables", departmentId], queryFn: () => get("/admin/data", dep) });
  const params = { page, limit: 25, ...(query && { search: query }), ...(filter && { filter }), ...dep };
  const rows = useQuery({ queryKey: ["admin", "data", table, params], queryFn: () => get(`/admin/data/${table}`, params), placeholderData: keepPreviousData });

  // Opens another table and starts from its first page
  function pick(key) {
    setTable(key);
    setFilter("");
    setSearch("");
    setQuery("");
    setPage(1);
  }

  // Downloads the table that is open as a CSV file
  async function exportCsv() {
    const qs = new URLSearchParams({ format: "csv", ...(query && { search: query }), ...(filter && { filter }), ...dep }).toString();
    try {
      await downloadFile(`/admin/data/${table}?${qs}`, `${table}.csv`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const t = rows.data?.table;
  const pg = rows.data?.pagination;

  return (
    <>
      <PageHeader
        title="Data explorer"
        subtitle="A read-only, easy-to-read view of everything stored in the portal. Passwords and AI vectors are never shown."
        actions={
          user.role === "SUPER_ADMIN" && (
            <div className="w-64">
              <DepartmentSelect value={departmentId} onChange={(v) => { setDepartmentId(v); setPage(1); }} placeholder="All departments" />
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        {/* Tables */}
        <ScrollRow as="nav" current={`${table}${tables.isLoading}`} aria-label="Tables" className="gap-2 lg:flex-col">
          {tables.isLoading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)
            : (tables.data?.tables || []).map((x) => (
                <button
                  key={x.key}
                  onClick={() => pick(x.key)}
                  aria-current={table === x.key ? "true" : undefined}
                  className={clsx(
                    "flex shrink-0 items-center justify-between gap-3 rounded-tile border px-3.5 py-2.5 text-left transition-colors",
                    table === x.key ? "border-forest bg-forest text-white" : "border-line bg-surface hover:border-forest/40"
                  )}
                >
                  <span className="flex items-center gap-2.5 text-[14px] font-medium">
                    <Database className={clsx("h-4 w-4", table === x.key ? "text-marigold" : "text-ink-3")} aria-hidden="true" />
                    {x.label}
                  </span>
                  <span className={clsx("num rounded-full px-2 py-0.5 text-[12px]", table === x.key ? "bg-white/15" : "bg-paper text-ink-2")}>{x.count}</span>
                </button>
              ))}
        </ScrollRow>

        {/* Rows */}
        <Panel bodyClassName="p-0">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="min-w-0 flex-1 sm:basis-full 2xl:basis-0">
              <h2 className="text-[17px] font-semibold">{t?.label || "…"}</h2>
              <p className="text-[13px] text-ink-3">{t?.description}</p>
            </div>
            <label className="relative sm:flex-1 2xl:flex-none">
              <span className="sr-only">Search</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="h-10 w-full rounded-tile border border-line-strong bg-surface pl-9 pr-3 text-[14px] placeholder:text-ink-3 focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10 2xl:w-56"
              />
            </label>
            {t?.filter && (
              <select
                aria-label={t.filter.label}
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-tile border border-line-strong bg-surface px-3 text-[14px] focus:border-forest focus:outline-none"
              >
                <option value="">Any {t.filter.label.toLowerCase()}</option>
                {t.filter.options.map((o) => (
                  <option key={o} value={o}>
                    {pretty(o)}
                  </option>
                ))}
              </select>
            )}
            <Button variant="outline" onClick={exportCsv} disabled={!pg?.total}>
              <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
            </Button>
          </div>

          {rows.isLoading ? (
            <div className="p-4">
              <Skeleton className="h-72" />
            </div>
          ) : rows.isError ? (
            <div className="p-4">
              <ErrorState error={rows.error} onRetry={rows.refetch} />
            </div>
          ) : rows.data.rows.length === 0 ? (
            <EmptyState icon={Database} title="No records" text={query || filter ? "Nothing matches this search or filter." : "This table is empty for now."} />
          ) : (
            <div className={clsx("transition-opacity", rows.isFetching && "opacity-60")}>
              <Table head={t.columns.map((c) => c.label)} minWidth={Math.max(640, t.columns.length * 130)}>
                {rows.data.rows.map((r) => (
                  <Tr key={r.id}>
                    {t.columns.map((c, i) => (
                      <Td key={c.key} first={i === 0} last={i === t.columns.length - 1} className={i === 0 ? "font-medium" : undefined}>
                        <Cell col={c} value={r[c.key]} />
                      </Td>
                    ))}
                  </Tr>
                ))}
              </Table>
            </div>
          )}

          {pg && pg.total > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-2">
              <span>
                {(pg.page - 1) * pg.limit + 1}–{Math.min(pg.page * pg.limit, pg.total)} of <span className="num">{pg.total}</span>
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={pg.page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button variant="outline" size="sm" disabled={pg.page >= pg.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
