"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Search,
  CalendarDays,
  AlertTriangle,
} from "lucide-react";
import { fetchCustomers } from "@/services/customer-service";
import { fetchCustomerCalendar } from "@/services/report-service";
import {
  CustomerCalendarDay,
  CustomerCalendarResponse,
} from "@/types/reports";

interface CustomerOption {
  id: string;
  name: string;
  mobile: string;
}

interface CustomerDeliveryCalendarProps {
  initialCustomer?: CustomerOption | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getCurrentMonthIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  })
    .format(new Date())
    .slice(0, 7);
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

function getStatusStyle(status: CustomerCalendarDay["status"], hasRescheduledIn: boolean) {
  if (status === "DELIVERED") {
    return {
      bg: "bg-[#B8F2C6]",
      label: "Delivered",
      badge: "bg-[#22C55E] text-white",
    };
  }
  if (status === "SCHEDULED") {
    return {
      bg: hasRescheduledIn ? "bg-[#E9D5FF]" : "bg-[#BAE6FD]",
      label: hasRescheduledIn ? "Rescheduled" : "Scheduled",
      badge: hasRescheduledIn
        ? "bg-[#9333EA] text-white"
        : "bg-[#0284C7] text-white",
    };
  }
  if (status === "SKIPPED") {
    return {
      bg: "bg-[#FED7AA]",
      label: "Skipped",
      badge: "bg-[#EA580C] text-white",
    };
  }
  if (status === "PAUSED") {
    return {
      bg: "bg-[#E5E7EB]",
      label: "Paused",
      badge: "bg-[#4B5563] text-white",
    };
  }
  if (status === "CANCELLED") {
    return {
      bg: "bg-[#FECACA]",
      label: "Cancelled",
      badge: "bg-[#DC2626] text-white",
    };
  }
  if (status === "RESCHEDULED_OUT") {
    return {
      bg: "bg-[#E9D5FF]",
      label: "Moved",
      badge: "bg-[#9333EA] text-white",
    };
  }
  return {
    bg: "bg-[#FAF7EC]",
    label: "",
    badge: "bg-white text-[#5C5647]",
  };
}

export function CustomerDeliveryCalendar({
  initialCustomer,
}: CustomerDeliveryCalendarProps) {
  const [month, setMonth] = useState<string>(() => getCurrentMonthIST());
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(
    initialCustomer ?? null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  const [calendarData, setCalendarData] = useState<CustomerCalendarResponse | null>(null);
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<CustomerCalendarDay | null>(null);

  useEffect(() => {
    if (initialCustomer && initialCustomer.id !== selectedCustomer?.id) {
      setSelectedCustomer(initialCustomer);
      setSelectedDay(null);
    }
  }, [initialCustomer, selectedCustomer?.id]);

  // Load customer options for selector
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingCustomers(true);
      try {
        const res = await fetchCustomers({
          page: 1,
          limit: 30,
          search: searchQuery.trim() || undefined,
        });
        if (cancelled) return;
        const list = (res?.data || []).map((c) => {
          const fullName = c.profile
            ? [c.profile.firstName, c.profile.lastName].filter(Boolean).join(" ").trim()
            : "";
          return {
            id: c.id,
            name: fullName || c.mobile,
            mobile: c.mobile,
          };
        });
        setCustomerOptions(list);
      } catch {
        if (!cancelled) setCustomerOptions([]);
      } finally {
        if (!cancelled) setLoadingCustomers(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const loadCalendar = useCallback(async () => {
    if (!selectedCustomer?.id) return;
    setLoadingCalendar(true);
    setError(null);
    try {
      const data = await fetchCustomerCalendar({
        customerId: selectedCustomer.id,
        month,
      });
      setCalendarData(data);
      setSelectedDay(null);
    } catch (err) {
      setCalendarData(null);
      setError(
        err instanceof Error ? err.message : "Failed to load customer calendar."
      );
    } finally {
      setLoadingCalendar(false);
    }
  }, [selectedCustomer?.id, month]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const leadingEmptyDays = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  }, [month]);

  const handleExportCsv = () => {
    if (!calendarData) return;
    const header = [
      "Date",
      "Status",
      "Quantity (L)",
      "Rescheduled From",
      "Rescheduled To",
      "Action By",
      "Note",
    ];
    const rows = calendarData.days
      .filter((d) => d.events.length > 0)
      .flatMap((d) =>
        d.events.map((ev) => [
          ev.date,
          ev.reportStatus,
          String(ev.quantityLitres),
          ev.rescheduledFrom || "",
          ev.rescheduledTo || "",
          ev.actionBy || "",
          (ev.note || "").replace(/"/g, '""'),
        ])
      );
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${cell}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `delivery-calendar-${calendarData.customer.name.replace(/\s+/g, "-")}-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="border-2 border-black bg-white rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#000000] space-y-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] items-end">
          {/* Customer Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wider font-mono text-[#5C5647] block">
              Select Customer
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5647]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name or mobile..."
                  className="w-full h-10 pl-8 pr-3 rounded-[8px] border-2 border-black bg-[#FAF7EC] text-xs font-bold focus:outline-none"
                />
              </div>
              <select
                value={selectedCustomer?.id || ""}
                onChange={(e) => {
                  const found = customerOptions.find((c) => c.id === e.target.value);
                  setSelectedCustomer(found || null);
                }}
                className="sm:w-64 h-10 px-3 rounded-[8px] border-2 border-black bg-white text-xs font-bold focus:outline-none"
              >
                <option value="">
                  {loadingCustomers ? "Loading customers..." : "Choose a customer..."}
                </option>
                {selectedCustomer &&
                  !customerOptions.some((c) => c.id === selectedCustomer.id) && (
                    <option value={selectedCustomer.id}>
                      {selectedCustomer.name} ({selectedCustomer.mobile})
                    </option>
                  )}
                {customerOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.mobile})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Month Switcher */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider font-mono text-[#5C5647] block">
              Month
            </span>
            <div className="inline-flex items-center border-2 border-black rounded-[8px] bg-[#FAF7EC] overflow-hidden shadow-[2px_2px_0px_0px_#000000]">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="h-10 w-10 flex items-center justify-center hover:bg-[#FFDF58] border-r-2 border-black cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
              </button>
              <span className="px-4 text-xs font-black uppercase tracking-wide whitespace-nowrap">
                {formatMonthLabel(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="h-10 w-10 flex items-center justify-center hover:bg-[#FFDF58] border-l-2 border-black cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Export */}
          <button
            type="button"
            disabled={!calendarData}
            onClick={handleExportCsv}
            className="h-10 px-4 rounded-[8px] border-2 border-black bg-[#FFDF58] hover:bg-[#FFD84D] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black uppercase inline-flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_0px_#000000] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Empty prompt */}
      {!selectedCustomer && (
        <div className="border-2 border-black bg-white rounded-[14px] p-10 text-center shadow-[4px_4px_0px_0px_#000000] space-y-2">
          <CalendarDays className="h-8 w-8 mx-auto stroke-[2.2] text-[#1A1A1A]" />
          <h3 className="text-sm font-black uppercase">
            Select a customer to view their delivery calendar
          </h3>
          <p className="text-xs font-bold text-[#5C5647]">
            See day-by-day delivered, skipped, paused, rescheduled, and cancelled milk deliveries for any month.
          </p>
        </div>
      )}

      {/* Loading */}
      {selectedCustomer && loadingCalendar && (
        <div className="border-2 border-black bg-white rounded-[14px] p-10 flex items-center justify-center gap-2 text-xs font-black uppercase shadow-[4px_4px_0px_0px_#000000]">
          <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" />
          <span>Loading delivery calendar...</span>
        </div>
      )}

      {/* Error */}
      {selectedCustomer && error && !loadingCalendar && (
        <div className="border-2 border-black bg-[#FFD9D0] rounded-[14px] p-4 flex items-center gap-2 text-xs font-black shadow-[4px_4px_0px_0px_#000000]">
          <AlertTriangle className="h-4 w-4 stroke-[2.5]" />
          <span>{error}</span>
        </div>
      )}

      {/* Calendar Content */}
      {calendarData && !loadingCalendar && (
        <>
          {/* Customer Header + Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="border-2 border-black bg-[#B8F2C6] rounded-[12px] p-3 shadow-[3px_3px_0px_0px_#000000]">
              <div className="text-[10px] font-black font-mono uppercase text-[#1A1A1A]">
                Delivered
              </div>
              <div className="text-xl font-black mt-0.5">
                {calendarData.summary.deliveredDays} days
              </div>
              <div className="text-[11px] font-mono font-bold text-[#1A1A1A]/80">
                {calendarData.summary.deliveredLitres} L
              </div>
            </div>
            <div className="border-2 border-black bg-[#BAE6FD] rounded-[12px] p-3 shadow-[3px_3px_0px_0px_#000000]">
              <div className="text-[10px] font-black font-mono uppercase text-[#1A1A1A]">
                Upcoming
              </div>
              <div className="text-xl font-black mt-0.5">
                {calendarData.summary.scheduledDays} days
              </div>
              <div className="text-[11px] font-mono font-bold text-[#1A1A1A]/80">
                {calendarData.summary.scheduledLitres} L
              </div>
            </div>
            <div className="border-2 border-black bg-[#FED7AA] rounded-[12px] p-3 shadow-[3px_3px_0px_0px_#000000]">
              <div className="text-[10px] font-black font-mono uppercase text-[#1A1A1A]">
                Skipped
              </div>
              <div className="text-xl font-black mt-0.5">
                {calendarData.summary.skippedDays} days
              </div>
            </div>
            <div className="border-2 border-black bg-[#E5E7EB] rounded-[12px] p-3 shadow-[3px_3px_0px_0px_#000000]">
              <div className="text-[10px] font-black font-mono uppercase text-[#1A1A1A]">
                Paused
              </div>
              <div className="text-xl font-black mt-0.5">
                {calendarData.summary.pausedDays} days
              </div>
            </div>
            <div className="border-2 border-black bg-[#E9D5FF] rounded-[12px] p-3 shadow-[3px_3px_0px_0px_#000000]">
              <div className="text-[10px] font-black font-mono uppercase text-[#1A1A1A]">
                Rescheduled
              </div>
              <div className="text-xl font-black mt-0.5">
                {calendarData.summary.rescheduledDays} days
              </div>
            </div>
            <div className="border-2 border-black bg-[#FECACA] rounded-[12px] p-3 shadow-[3px_3px_0px_0px_#000000]">
              <div className="text-[10px] font-black font-mono uppercase text-[#1A1A1A]">
                Not Delivered
              </div>
              <div className="text-xl font-black mt-0.5">
                {calendarData.summary.notDeliveredDays} days
              </div>
              <div className="text-[10px] font-mono font-bold text-[#1A1A1A]/80">
                {calendarData.summary.cancelledDays} cancelled
              </div>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="border-2 border-black bg-white rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#000000] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-black">
              <div>
                <h3 className="text-sm font-black uppercase">
                  {calendarData.customer.name}
                </h3>
                <p className="text-[11px] font-mono font-bold text-[#5C5647]">
                  {calendarData.customer.mobile} · {calendarData.customer.areaName}
                  {calendarData.customer.planType ? ` · ${calendarData.customer.planType}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[10px] font-black uppercase">
                <span className="px-2 py-0.5 rounded border border-black bg-[#B8F2C6]">Delivered</span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#BAE6FD]">Scheduled</span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#FED7AA]">Skipped</span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#E5E7EB]">Paused</span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#E9D5FF]">Rescheduled</span>
                <span className="px-2 py-0.5 rounded border border-black bg-[#FECACA]">Cancelled</span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="text-[10px] font-black font-mono uppercase text-[#5C5647] py-1"
                >
                  {day}
                </div>
              ))}

              {Array.from({ length: leadingEmptyDays }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[68px]" />
              ))}

              {calendarData.days.map((day) => {
                const style = getStatusStyle(day.status, day.hasRescheduledIn);
                const isSelected = selectedDay?.date === day.date;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-[68px] p-1.5 rounded-[8px] border-2 text-left flex flex-col justify-between transition-all cursor-pointer ${
                      style.bg
                    } ${
                      isSelected
                        ? "border-black ring-2 ring-[#FFDF58] shadow-[2px_2px_0px_0px_#000000]"
                        : "border-black/70 hover:border-black"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black font-mono">{day.dayOfMonth}</span>
                      {day.totalLitres > 0 && (
                        <span className="text-[10px] font-mono font-bold">
                          {day.totalLitres}L
                        </span>
                      )}
                    </div>
                    {style.label && (
                      <span
                        className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded truncate ${style.badge}`}
                      >
                        {style.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Detail */}
          {selectedDay && (
            <div className="border-2 border-black bg-[#FAF7EC] rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#000000] space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase font-mono">
                  Details for {selectedDay.date}
                </h4>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-[11px] font-black uppercase underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              {selectedDay.events.length === 0 ? (
                <p className="text-xs font-bold text-[#5C5647]">
                  No delivery record on this date.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDay.events.map((ev) => (
                    <div
                      key={ev.rowId}
                      className="border-2 border-black bg-white rounded-[8px] p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-black uppercase">
                          {ev.reportStatus.replace(/_/g, " ")}
                          {ev.isRescheduledIn ? " (Rescheduled In)" : ""}
                        </span>
                        <span className="font-mono font-bold">
                          {ev.quantityLitres} L{ev.orderNumber ? ` · #${ev.orderNumber}` : ""}
                        </span>
                      </div>
                      {(ev.rescheduledFrom || ev.rescheduledTo) && (
                        <div className="font-mono text-[11px] text-[#5C5647]">
                          {ev.rescheduledFrom ? `From: ${ev.rescheduledFrom} ` : ""}
                          {ev.rescheduledTo ? `To: ${ev.rescheduledTo}` : ""}
                        </div>
                      )}
                      {ev.note && (
                        <div className="text-[11px] font-bold text-[#1A1A1A]">
                          Note: {ev.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
