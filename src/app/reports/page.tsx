"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Milk,
  PauseCircle,
  RefreshCw,
  Search,
  SkipForward,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { fetchReportsOverview } from "@/services/report-service";
import {
  AdminReportsOverviewResponse,
  CustomerDeliveryReportRow,
  CustomerReportRowStatus,
  ReportStatusFilter,
} from "@/types/reports";
import { DatePresetFilter } from "@/components/ui/date-preset-filter";
import { DatePreset, getISTDateStr, getTodayIST } from "@/lib/date-filter";
import { Input } from "@/components/ui/input";
import { StatCardSkeleton } from "@/components/ui/stat-card-skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomerDeliveryCalendar } from "@/components/reports/customer-delivery-calendar";
import { cn } from "@/lib/utils";

type ReportTab = "customer" | "milk" | "calendar";

function formatShortDate(dateStr: string): string {
  if (!dateStr) return "-";
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatPlanType(planType: string | null): string {
  if (!planType) return "-";
  if (planType === "MONTHLY") return "Monthly";
  if (planType === "SEVEN_DAY_TRIAL") return "7-Day Trial";
  if (planType === "BUY_ONCE") return "Buy Once";
  return planType;
}

function csvEscape(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
) {
  const lines = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const STATUS_BADGE: Record<
  CustomerReportRowStatus,
  { label: string; className: string }
> = {
  DELIVERED: {
    label: "Delivered",
    className: "bg-emerald-100 text-emerald-900 border-emerald-700",
  },
  SCHEDULED: {
    label: "Pending",
    className: "bg-amber-100 text-amber-900 border-amber-700",
  },
  SKIPPED: {
    label: "Skipped",
    className: "bg-orange-100 text-orange-900 border-orange-700",
  },
  PAUSED: {
    label: "Paused",
    className: "bg-sky-100 text-sky-900 border-sky-700",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-rose-100 text-rose-900 border-rose-700",
  },
  RESCHEDULED_OUT: {
    label: "Rescheduled Out",
    className: "bg-purple-100 text-purple-900 border-purple-700",
  },
};

const STATUS_FILTER_OPTIONS: Array<{
  id: ReportStatusFilter;
  label: string;
}> = [
  { id: "ALL", label: "All" },
  { id: "DELIVERED", label: "Delivered" },
  { id: "SCHEDULED", label: "Pending" },
  { id: "SKIPPED", label: "Skipped" },
  { id: "PAUSED", label: "Paused" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "RESCHEDULED_IN", label: "Rescheduled In" },
  { id: "RESCHEDULED_OUT", label: "Rescheduled Out" },
];

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>("milk");

  // Date & Filters (default TODAY IST)
  const [datePreset, setDatePreset] = useState<DatePreset>("TODAY");
  const [fromDate, setFromDate] = useState<string>(() => getTodayIST());
  const [toDate, setToDate] = useState<string>(() => getTodayIST());
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>("ALL");
  const [areaId, setAreaId] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");

  const [report, setReport] = useState<AdminReportsOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadReports = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchReportsOverview(
          {
            from: fromDate,
            to: toDate,
            status: statusFilter,
            areaId: areaId || undefined,
            search: debouncedSearch || undefined,
          },
          {
            forceRefresh,
            onFreshData: (fresh) => {
              setReport(fresh);
              setLoading(false);
              setRefreshing(false);
            },
          }
        );
        setReport(res);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "Failed to load reports";
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fromDate, toDate, statusFilter, areaId, debouncedSearch]
  );

  useEffect(() => {
    void loadReports(false);
  }, [loadReports]);

  useRealtimeSync(() => loadReports(true), {
    events: [
      "admin.deliveries.updated",
      "admin.orders.updated",
      "admin.plans.updated",
      "admin.customers.updated",
      "admin.dashboard.updated",
    ],
  });

  const handlePresetChange = (
    preset: DatePreset,
    range: { startDate: string; endDate: string }
  ) => {
    setDatePreset(preset);
    if (preset === "ALL" || !range.startDate || !range.endDate) {
      // Backend caps report spans at 93 days; show recent 90 days cleanly
      const today = getTodayIST();
      const d = new Date();
      d.setDate(d.getDate() - 89);
      setFromDate(getISTDateStr(d));
      setToDate(today);
      return;
    }
    setFromDate(range.startDate);
    setToDate(range.endDate);
  };

  const handleExportCustomerCsv = () => {
    if (!report) return;
    const rows = report.customerReport.rows.map((r: CustomerDeliveryReportRow) => [
      r.date,
      r.customerName,
      r.customerMobile,
      r.areaName,
      formatPlanType(r.planType),
      r.quantityLitres,
      STATUS_BADGE[r.reportStatus]?.label || r.reportStatus,
      r.isRescheduledIn ? "Yes" : "No",
      r.rescheduledFrom || "",
      r.rescheduledTo || "",
      r.actionBy || "",
      r.orderNumber || "",
      r.note || "",
    ]);
    downloadCsv(
      `puretyfarm-customer-delivery-report_${report.period.from}_to_${report.period.to}.csv`,
      [
        "Date",
        "Customer Name",
        "Mobile",
        "Area",
        "Plan Type",
        "Quantity (L)",
        "Status",
        "Rescheduled Into Date",
        "Rescheduled From",
        "Rescheduled To",
        "Action By",
        "Order #",
        "Note",
      ],
      rows
    );
  };

  const handleExportMilkCsv = () => {
    if (!report) return;
    const rows = report.milkReport.dailyBreakdown.map((d) => [
      d.date,
      d.activeCustomers,
      d.plannedBaselineLitres,
      d.skippedLitres,
      d.pausedLitres,
      d.cancelledLitres,
      d.rescheduledOutLitres,
      d.rescheduledInLitres,
      d.deliveredLitres,
      d.remainingLitres,
      d.netRequiredLitres,
    ]);
    downloadCsv(
      `puretyfarm-milk-requirement-report_${report.period.from}_to_${report.period.to}.csv`,
      [
        "Date",
        "Active Customers",
        "Planned Baseline (L)",
        "Skipped (L)",
        "Paused (L)",
        "Cancelled (L)",
        "Rescheduled Out (L)",
        "Rescheduled In (L)",
        "Already Delivered (L)",
        "Remaining to Dispatch (L)",
        "Net Required Milk (L)",
      ],
      rows
    );
  };

  const custSummary = report?.customerReport.summary;
  const milkSummary = report?.milkReport.summary;
  const rows = report?.customerReport.rows || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD84D] border-2 border-[#1A1A1A] text-xs font-black uppercase tracking-wider mb-2">
            <BarChart3 className="h-3.5 w-3.5" />
            Operations &amp; Dispatch Reports
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#1A1A1A]">
            Daily Delivery &amp; Milk Requirement
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#5C5346] mt-1">
            Customer-wise delivery status (delivered, skipped, rescheduled, paused) and exact daily farm milk quantity required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              activeTab === "milk"
                ? handleExportMilkCsv()
                : handleExportCustomerCsv()
            }
            disabled={!report || loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-black uppercase tracking-wide rounded-[10px] border-2 border-[#1A1A1A] bg-white hover:bg-[#FAF7EC] shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export {activeTab === "milk" ? "Milk CSV" : "Customer CSV"}
          </button>

          <button
            type="button"
            onClick={() => void loadReports(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-black uppercase tracking-wide rounded-[10px] border-2 border-[#1A1A1A] bg-[#FFD84D] hover:bg-[#F5CA28] shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={cn("h-4 w-4", refreshing && "animate-spin")}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border-2 border-[#1A1A1A] rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#1A1A1A] space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <DatePresetFilter
            activePreset={datePreset}
            startDate={fromDate}
            endDate={toDate}
            includeTomorrow
            onPresetChange={handlePresetChange}
            onRangeChange={(range) => {
              setDatePreset("CUSTOM");
              setFromDate(range.startDate);
              setToDate(range.endDate);
            }}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Area Dropdown */}
            <div className="relative">
              <MapPin className="h-3.5 w-3.5 text-[#5C5346] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="h-9 pl-8 pr-7 rounded-[8px] border-2 border-[#1A1A1A] bg-[#FAF7EC] text-xs font-bold text-[#1A1A1A] focus:outline-none cursor-pointer"
                aria-label="Filter by delivery area"
              >
                <option value="">All Areas</option>
                {(report?.areas || []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-[#5C5346] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search customer, phone, order..."
                className="h-9 pl-8 pr-8 text-xs font-semibold border-2 border-[#1A1A1A] rounded-[8px] bg-[#FAF7EC]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C5346] hover:text-[#1A1A1A] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E0D4] text-xs font-semibold text-[#5C5346]">
          <span>
            Showing period:{" "}
            <strong className="text-[#1A1A1A]">
              {fromDate === toDate
                ? formatShortDate(fromDate)
                : `${formatShortDate(fromDate)} – ${formatShortDate(toDate)}`}
            </strong>{" "}
            {report ? `(${report.period.days} ${report.period.days === 1 ? "day" : "days"})` : ""}
          </span>
          {datePreset === "ALL" && (
            <span className="text-[11px] font-bold text-amber-800">
              Showing trailing 90-day operational window
            </span>
          )}
        </div>
      </div>

      {/* Report Switcher Tabs */}
      <div className="inline-flex flex-wrap rounded-[12px] border-2 border-[#1A1A1A] bg-[#FAF7EC] p-1 shadow-[3px_3px_0px_0px_#1A1A1A] gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("milk")}
          className={cn(
            "px-4 py-2 rounded-[8px] text-xs font-black uppercase tracking-wide inline-flex items-center gap-2 transition cursor-pointer",
            activeTab === "milk"
              ? "bg-[#1A1A1A] text-[#FFD84D]"
              : "text-[#1A1A1A] hover:bg-white"
          )}
        >
          <Milk className="h-4 w-4" />
          Daily Milk Quantity Report
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("customer")}
          className={cn(
            "px-4 py-2 rounded-[8px] text-xs font-black uppercase tracking-wide inline-flex items-center gap-2 transition cursor-pointer",
            activeTab === "customer"
              ? "bg-[#1A1A1A] text-[#FFD84D]"
              : "text-[#1A1A1A] hover:bg-white"
          )}
        >
          <Users className="h-4 w-4" />
          Customer-Wise Delivery Report
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("calendar")}
          className={cn(
            "px-4 py-2 rounded-[8px] text-xs font-black uppercase tracking-wide inline-flex items-center gap-2 transition cursor-pointer",
            activeTab === "calendar"
              ? "bg-[#1A1A1A] text-[#FFD84D]"
              : "text-[#1A1A1A] hover:bg-white"
          )}
        >
          <CalendarDays className="h-4 w-4" />
          Customer Delivery Calendar
        </button>
      </div>

      {/* TAB 3: CUSTOMER-WISE DELIVERY CALENDAR */}
      {activeTab === "calendar" && <CustomerDeliveryCalendar />}

      {/* Error State */}
      {error && (
        <ErrorState
          error={error}
          onRetry={() => void loadReports(true)}
        />
      )}

      {/* TAB 1: DAILY MILK QUANTITY REQUIREMENT REPORT */}
      {!error && activeTab === "milk" && (
        <div className="space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              <StatCardSkeleton count={6} />
            </div>
          ) : milkSummary ? (
            <>
              {/* Visual Quantity Balance Formula */}
              <div className="bg-[#FFF9E6] border-2 border-[#1A1A1A] rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#1A1A1A]">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#5C5346] mb-2">
                  Milk Quantity Calculation
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#1A1A1A]">
                  <span className="px-2.5 py-1 rounded-[8px] bg-white border-2 border-[#1A1A1A]">
                    Planned Baseline: {milkSummary.plannedBaselineLitres} L
                  </span>
                  <span>−</span>
                  <span className="px-2.5 py-1 rounded-[8px] bg-orange-100 border-2 border-orange-700 text-orange-950">
                    Skipped: {milkSummary.skippedLitres} L
                  </span>
                  <span>−</span>
                  <span className="px-2.5 py-1 rounded-[8px] bg-sky-100 border-2 border-sky-700 text-sky-950">
                    Paused: {milkSummary.pausedLitres} L
                  </span>
                  <span>−</span>
                  <span className="px-2.5 py-1 rounded-[8px] bg-rose-100 border-2 border-rose-700 text-rose-950">
                    Cancelled: {milkSummary.cancelledLitres} L
                  </span>
                  <span>−</span>
                  <span className="px-2.5 py-1 rounded-[8px] bg-purple-100 border-2 border-purple-700 text-purple-950">
                    Rescheduled Out: {milkSummary.rescheduledOutLitres} L
                  </span>
                  <span>=</span>
                  <span className="px-3 py-1 rounded-[8px] bg-[#FFD84D] border-2 border-[#1A1A1A] font-black">
                    Net Milk Required: {milkSummary.netRequiredLitres} L
                  </span>
                </div>
              </div>

              {/* 6 Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <div className="bg-[#FFD84D] border-2 border-[#1A1A1A] p-4 rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider">
                      Net Milk Required
                    </span>
                    <Milk className="h-5 w-5" />
                  </div>
                  <div className="text-3xl font-black mt-2">
                    {milkSummary.netRequiredLitres} L
                  </div>
                  <div className="text-xs font-bold text-[#3B3328] mt-1">
                    {milkSummary.activeCustomersCount} active customers
                  </div>
                </div>

                <div className="bg-white border-2 border-[#1A1A1A] p-4 rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                      Already Delivered
                    </span>
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  </div>
                  <div className="text-3xl font-black text-emerald-800 mt-2">
                    {milkSummary.deliveredLitres} L
                  </div>
                  <div className="text-xs font-bold text-[#5C5346] mt-1">
                    {milkSummary.deliveredCustomersCount} customers
                  </div>
                </div>

                <div className="bg-white border-2 border-[#1A1A1A] p-4 rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-900">
                      Remaining Dispatch
                    </span>
                    <Clock className="h-5 w-5 text-amber-700" />
                  </div>
                  <div className="text-3xl font-black text-amber-800 mt-2">
                    {milkSummary.remainingLitres} L
                  </div>
                  <div className="text-xs font-bold text-[#5C5346] mt-1">
                    {milkSummary.remainingCustomersCount} customers pending
                  </div>
                </div>

                <div className="bg-white border-2 border-[#1A1A1A] p-4 rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-orange-900">
                      Skipped Milk
                    </span>
                    <SkipForward className="h-5 w-5 text-orange-700" />
                  </div>
                  <div className="text-3xl font-black text-orange-700 mt-2">
                    {milkSummary.skippedLitres} L
                  </div>
                  <div className="text-xs font-bold text-[#5C5346] mt-1">
                    {milkSummary.skippedCustomersCount} customers skipped
                  </div>
                </div>

                <div className="bg-white border-2 border-[#1A1A1A] p-4 rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-sky-900">
                      Paused Plans
                    </span>
                    <PauseCircle className="h-5 w-5 text-sky-700" />
                  </div>
                  <div className="text-3xl font-black text-sky-800 mt-2">
                    {milkSummary.pausedLitres} L
                  </div>
                  <div className="text-xs font-bold text-[#5C5346] mt-1">
                    {milkSummary.pausedCustomersCount} customers paused
                  </div>
                </div>

                <div className="bg-white border-2 border-[#1A1A1A] p-4 rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-rose-900">
                      Cancelled / Shifted
                    </span>
                    <XCircle className="h-5 w-5 text-rose-700" />
                  </div>
                  <div className="text-3xl font-black text-rose-800 mt-2">
                    {milkSummary.cancelledLitres + milkSummary.rescheduledOutLitres} L
                  </div>
                  <div className="text-xs font-bold text-[#5C5346] mt-1">
                    {milkSummary.cancelledLitres} L cancelled · {milkSummary.rescheduledOutLitres} L moved out
                  </div>
                </div>
              </div>

              {/* Day-by-Day Breakdown Table */}
              <div className="bg-white border-2 border-[#1A1A1A] rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A] overflow-hidden">
                <div className="px-5 py-3.5 border-b-2 border-[#1A1A1A] bg-[#FAF7EC] flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    Day-Wise Milk Quantity Breakdown
                  </h2>
                  <span className="text-xs font-bold text-[#5C5346]">
                    {report?.milkReport.dailyBreakdown.length || 0} day(s)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b-2 border-[#1A1A1A] bg-[#FAF7EC]/60 text-[11px] font-black uppercase tracking-wider text-[#5C5346]">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Active Cust.</th>
                        <th className="py-3 px-4">Baseline (L)</th>
                        <th className="py-3 px-4">Skipped (L)</th>
                        <th className="py-3 px-4">Paused (L)</th>
                        <th className="py-3 px-4">Cancelled (L)</th>
                        <th className="py-3 px-4">Moved Out / In</th>
                        <th className="py-3 px-4">Delivered (L)</th>
                        <th className="py-3 px-4">Remaining (L)</th>
                        <th className="py-3 px-4 bg-[#FFD84D]/50 text-[#1A1A1A]">
                          Net Req. (L)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] text-xs font-semibold">
                      {(report?.milkReport.dailyBreakdown || []).map((d) => (
                        <tr
                          key={d.date}
                          className="hover:bg-[#FAF7EC]/60 transition-colors"
                        >
                          <td className="py-3 px-4 font-bold text-[#1A1A1A] whitespace-nowrap">
                            {formatShortDate(d.date)}
                          </td>
                          <td className="py-3 px-4">{d.activeCustomers}</td>
                          <td className="py-3 px-4">{d.plannedBaselineLitres} L</td>
                          <td className="py-3 px-4 text-orange-700 font-bold">
                            {d.skippedLitres} L
                          </td>
                          <td className="py-3 px-4 text-sky-700 font-bold">
                            {d.pausedLitres} L
                          </td>
                          <td className="py-3 px-4 text-rose-700 font-bold">
                            {d.cancelledLitres} L
                          </td>
                          <td className="py-3 px-4 text-purple-800 whitespace-nowrap">
                            -{d.rescheduledOutLitres} L / +{d.rescheduledInLitres} L
                          </td>
                          <td className="py-3 px-4 text-emerald-700 font-bold">
                            {d.deliveredLitres} L
                          </td>
                          <td className="py-3 px-4 text-amber-700 font-bold">
                            {d.remainingLitres} L
                          </td>
                          <td className="py-3 px-4 bg-[#FFD84D]/25 font-black text-[#1A1A1A]">
                            {d.netRequiredLitres} L
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Area-Wise Breakdown */}
              <div className="bg-white border-2 border-[#1A1A1A] rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A] overflow-hidden">
                <div className="px-5 py-3.5 border-b-2 border-[#1A1A1A] bg-[#FAF7EC] flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    Area-Wise Dispatch Requirement
                  </h2>
                  <span className="text-xs font-bold text-[#5C5346]">
                    {report?.milkReport.areaBreakdown.length || 0} area(s)
                  </span>
                </div>
                {(report?.milkReport.areaBreakdown || []).length === 0 ? (
                  <div className="p-8">
                    <EmptyState
                      title="No area deliveries in this period"
                      description="Try selecting a different date range or clearing area filters."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b-2 border-[#1A1A1A] bg-[#FAF7EC]/60 text-[11px] font-black uppercase tracking-wider text-[#5C5346]">
                          <th className="py-3 px-4">Area</th>
                          <th className="py-3 px-4">Active Customers</th>
                          <th className="py-3 px-4">Delivered (L)</th>
                          <th className="py-3 px-4">Remaining (L)</th>
                          <th className="py-3 px-4">Skipped (L)</th>
                          <th className="py-3 px-4">Paused (L)</th>
                          <th className="py-3 px-4">Cancelled (L)</th>
                          <th className="py-3 px-4 bg-[#FFD84D]/50 text-[#1A1A1A]">
                            Net Req. (L)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E0D4] text-xs font-semibold">
                        {(report?.milkReport.areaBreakdown || []).map((a) => (
                          <tr
                            key={a.areaId || a.areaName}
                            className="hover:bg-[#FAF7EC]/60 transition-colors"
                          >
                            <td className="py-3 px-4 font-bold text-[#1A1A1A]">
                              {a.areaName}
                            </td>
                            <td className="py-3 px-4">{a.activeCustomers}</td>
                            <td className="py-3 px-4 text-emerald-700 font-bold">
                              {a.deliveredLitres} L
                            </td>
                            <td className="py-3 px-4 text-amber-700 font-bold">
                              {a.remainingLitres} L
                            </td>
                            <td className="py-3 px-4 text-orange-700 font-bold">
                              {a.skippedLitres} L
                            </td>
                            <td className="py-3 px-4 text-sky-700 font-bold">
                              {a.pausedLitres} L
                            </td>
                            <td className="py-3 px-4 text-rose-700 font-bold">
                              {a.cancelledLitres} L
                            </td>
                            <td className="py-3 px-4 bg-[#FFD84D]/25 font-black text-[#1A1A1A]">
                              {a.netRequiredLitres} L
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: CUSTOMER-WISE DELIVERY REPORT */}
      {!error && activeTab === "customer" && (
        <div className="space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              <StatCardSkeleton count={6} />
            </div>
          ) : custSummary ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              <div className="bg-white border-2 border-[#1A1A1A] p-3.5 rounded-[12px] shadow-[3px_3px_0px_0px_#1A1A1A]">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900">
                  Delivered
                </span>
                <div className="text-2xl font-black text-emerald-800 mt-1">
                  {custSummary.deliveredCustomers}
                </div>
                <div className="text-[11px] font-bold text-[#5C5346]">
                  {custSummary.deliveredCount} deliveries · {custSummary.deliveredLitres} L
                </div>
              </div>

              <div className="bg-white border-2 border-[#1A1A1A] p-3.5 rounded-[12px] shadow-[3px_3px_0px_0px_#1A1A1A]">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-900">
                  Pending
                </span>
                <div className="text-2xl font-black text-amber-800 mt-1">
                  {custSummary.scheduledCustomers}
                </div>
                <div className="text-[11px] font-bold text-[#5C5346]">
                  {custSummary.scheduledCount} deliveries · {custSummary.scheduledLitres} L
                </div>
              </div>

              <div className="bg-white border-2 border-[#1A1A1A] p-3.5 rounded-[12px] shadow-[3px_3px_0px_0px_#1A1A1A]">
                <span className="text-[10px] font-black uppercase tracking-wider text-orange-900">
                  Skipped
                </span>
                <div className="text-2xl font-black text-orange-700 mt-1">
                  {custSummary.skippedCustomers}
                </div>
                <div className="text-[11px] font-bold text-[#5C5346]">
                  {custSummary.skippedCount} skipped · {custSummary.skippedLitres} L
                </div>
              </div>

              <div className="bg-white border-2 border-[#1A1A1A] p-3.5 rounded-[12px] shadow-[3px_3px_0px_0px_#1A1A1A]">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-900">
                  Rescheduled In
                </span>
                <div className="text-2xl font-black text-purple-800 mt-1">
                  {custSummary.rescheduledInCustomers}
                </div>
                <div className="text-[11px] font-bold text-[#5C5346]">
                  {custSummary.rescheduledInCount} moved in · {custSummary.rescheduledInLitres} L
                </div>
              </div>

              <div className="bg-white border-2 border-[#1A1A1A] p-3.5 rounded-[12px] shadow-[3px_3px_0px_0px_#1A1A1A]">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-900">
                  Rescheduled Out
                </span>
                <div className="text-2xl font-black text-purple-800 mt-1">
                  {custSummary.rescheduledOutCustomers}
                </div>
                <div className="text-[11px] font-bold text-[#5C5346]">
                  {custSummary.rescheduledOutCount} moved out · {custSummary.rescheduledOutLitres} L
                </div>
              </div>

              <div className="bg-white border-2 border-[#1A1A1A] p-3.5 rounded-[12px] shadow-[3px_3px_0px_0px_#1A1A1A]">
                <span className="text-[10px] font-black uppercase tracking-wider text-sky-900">
                  Paused / Cancelled
                </span>
                <div className="text-2xl font-black text-rose-800 mt-1">
                  {custSummary.pausedCustomers + custSummary.cancelledCustomers}
                </div>
                <div className="text-[11px] font-bold text-[#5C5346]">
                  {custSummary.pausedLitres + custSummary.cancelledLitres} L reduced
                </div>
              </div>
            </div>
          ) : null}

          {/* Status Pill Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={cn(
                  "px-3 py-1.5 rounded-[8px] border-2 border-[#1A1A1A] text-xs font-bold transition cursor-pointer",
                  statusFilter === opt.id
                    ? "bg-[#FFD84D] text-[#1A1A1A] shadow-[2px_2px_0px_0px_#1A1A1A]"
                    : "bg-white text-[#5C5346] hover:bg-[#FAF7EC]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Customer-Wise Table */}
          <div className="bg-white border-2 border-[#1A1A1A] rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A] overflow-hidden">
            <div className="px-5 py-3.5 border-b-2 border-[#1A1A1A] bg-[#FAF7EC] flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider">
                Customer Delivery Log ({rows.length})
              </h2>
              <span className="text-xs font-bold text-[#5C5346]">
                {custSummary?.uniqueCustomers ?? 0} unique customer(s) in period
              </span>
            </div>

            {loading ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <TableSkeleton rows={6} columns={7} asTbody />
                </table>
              </div>
            ) : rows.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No customer delivery records match these filters"
                  description="Try changing the date range, clearing status filters, or searching another customer."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#1A1A1A] bg-[#FAF7EC]/60 text-[11px] font-black uppercase tracking-wider text-[#5C5346]">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Area</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Qty</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Action / Reschedule Info</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] text-xs">
                    {rows.map((row) => {
                      const badge = STATUS_BADGE[row.reportStatus];
                      return (
                        <tr
                          key={row.rowId}
                          className="hover:bg-[#FAF7EC]/60 transition-colors"
                        >
                          <td className="py-3 px-4 font-bold whitespace-nowrap text-[#1A1A1A]">
                            {formatShortDate(row.date)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#1A1A1A]">
                              {row.customerName}
                            </div>
                            <div className="text-[11px] font-mono text-[#5C5346]">
                              {row.customerMobile}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#5C5346]">
                            {row.areaName}
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            <div>{formatPlanType(row.planType)}</div>
                            {row.orderNumber && (
                              <div className="text-[10px] font-mono text-[#5C5346]">
                                #{row.orderNumber}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-black text-[#1A1A1A] whitespace-nowrap">
                            {row.quantityLitres} L
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={cn(
                                  "px-2 py-0.5 rounded-[6px] border text-[10px] font-black uppercase tracking-wide",
                                  badge?.className
                                )}
                              >
                                {badge?.label || row.reportStatus}
                              </span>
                              {row.isRescheduledIn && row.rescheduledFrom && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-800 bg-purple-50 border border-purple-300 px-1.5 py-0.5 rounded">
                                  <CalendarClock className="h-3 w-3" />
                                  From {formatShortDate(row.rescheduledFrom)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-[#5C5346]">
                            {row.reportStatus === "RESCHEDULED_OUT" &&
                            row.rescheduledTo ? (
                              <div className="font-bold text-purple-800">
                                Moved to {formatShortDate(row.rescheduledTo)}
                              </div>
                            ) : null}
                            {row.actionBy && (
                              <div className="font-semibold text-[#1A1A1A]">
                                By: {row.actionBy}
                              </div>
                            )}
                            {row.note ? (
                              <div className="line-clamp-2">{row.note}</div>
                            ) : !row.actionBy &&
                              row.reportStatus !== "RESCHEDULED_OUT" ? (
                              <span>—</span>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
