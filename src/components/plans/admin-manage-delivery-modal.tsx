"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  adminSkipDelivery,
  adminRescheduleDelivery,
  fetchCustomerDeliveries,
} from "@/services/plan-delivery-service";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  CalendarX,
  CalendarClock,
  AlertTriangle,
  Loader2,
  Info,
  Clock,
  Milk,
  ArrowRight,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";

export interface AdminDeliveryScheduleItem {
  id: string;
  deliveryDate: string; // YYYY-MM-DD
  quantityLitres: number;
  status: string;
  rescheduledFrom?: string | null;
}

interface AdminManageDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string | null;
  customerName?: string | null;
  customerMobile?: string | null;
  initialMode?: "SKIP" | "RESCHEDULE";
  initialDeliveryDate?: string | null;
  deliveries?: AdminDeliveryScheduleItem[];
  planEndDate?: string | null;
  onSuccess?: (message: string) => void;
}

function getTomorrowIST(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

function addDaysIST(baseDateStr: string, days: number): string {
  const parts = baseDateStr.split("-").map(Number);
  const y = parts[0] || new Date().getFullYear();
  const m = parts[1] || 1;
  const d = parts[2] || 1;
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(dt);
}

function formatFriendlyDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

function formatLongDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

export function AdminManageDeliveryModal({
  isOpen,
  onClose,
  customerId,
  customerName,
  customerMobile,
  initialMode = "SKIP",
  initialDeliveryDate,
  deliveries: propDeliveries,
  planEndDate,
  onSuccess,
}: AdminManageDeliveryModalProps) {
  // Unmount content when closed or missing customerId so hooks inside the
  // inner component always run in a fixed order across renders.
  if (!isOpen || !customerId) return null;

  return (
    <AdminManageDeliveryModalContent
      key={`${customerId}:${initialMode}:${initialDeliveryDate || ""}`}
      isOpen={isOpen}
      onClose={onClose}
      customerId={customerId}
      customerName={customerName}
      customerMobile={customerMobile}
      initialMode={initialMode}
      initialDeliveryDate={initialDeliveryDate}
      deliveries={propDeliveries}
      planEndDate={planEndDate}
      onSuccess={onSuccess}
    />
  );
}

interface AdminManageDeliveryModalContentProps
  extends Omit<AdminManageDeliveryModalProps, "customerId"> {
  customerId: string;
}

function getInitialBaseDate(
  deliveries: AdminDeliveryScheduleItem[] | undefined,
  initialDeliveryDate: string | null | undefined,
  tomorrow: string
): string {
  const firstScheduled = (deliveries || [])
    .filter((d) => d.status === "SCHEDULED" && d.deliveryDate >= tomorrow)
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate))[0]?.deliveryDate;
  const initialDateValid =
    initialDeliveryDate && initialDeliveryDate >= tomorrow
      ? initialDeliveryDate
      : null;
  return initialDateValid || firstScheduled || tomorrow;
}

function AdminManageDeliveryModalContent({
  isOpen,
  onClose,
  customerId,
  customerName,
  customerMobile,
  initialMode = "SKIP",
  initialDeliveryDate,
  deliveries: propDeliveries,
  planEndDate,
  onSuccess,
}: AdminManageDeliveryModalContentProps) {
  const tomorrow = useMemo(() => getTomorrowIST(), []);
  const hasPropDeliveries = Boolean(propDeliveries && propDeliveries.length > 0);
  const initialBaseDate = useMemo(
    () => getInitialBaseDate(propDeliveries, initialDeliveryDate, tomorrow),
    [propDeliveries, initialDeliveryDate, tomorrow]
  );

  const [mode, setMode] = useState<"SKIP" | "RESCHEDULE">(initialMode);

  // Deliveries list state (from props or fetched)
  const [deliveriesList, setDeliveriesList] = useState<AdminDeliveryScheduleItem[]>(
    () => propDeliveries || []
  );
  const [fetchedPlanEndDate, setFetchedPlanEndDate] = useState<string | null>(null);
  const [isLoadingDeliveries, setIsLoadingDeliveries] = useState<boolean>(!hasPropDeliveries);
  const [deliveriesFetchError, setDeliveriesFetchError] = useState<string | null>(null);

  // Track whether the admin manually picked dates so async loads never overwrite edits
  const hasEditedDatesRef = useRef(false);

  // Skip Form State
  const [skipDate, setSkipDate] = useState<string>(initialBaseDate);
  const [skipNote, setSkipNote] = useState<string>("");

  // Reschedule Form State
  const [fromDate, setFromDate] = useState<string>(initialBaseDate);
  const [toDate, setToDate] = useState<string>(() => addDaysIST(initialBaseDate, 1));
  const [rescheduleNote, setRescheduleNote] = useState<string>("");

  // Common UI State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch customer deliveries when not supplied by the row
  useEffect(() => {
    if (hasPropDeliveries) return;

    let cancelled = false;

    fetchCustomerDeliveries(customerId)
      .then((res) => {
        if (cancelled) return;
        const loaded = Array.isArray(res?.deliveries) ? res.deliveries : [];
        setDeliveriesList(loaded);
        if (res?.activePlan?.endDate) {
          setFetchedPlanEndDate(res.activePlan.endDate);
        }
        if (!hasEditedDatesRef.current && loaded.length > 0) {
          const base = getInitialBaseDate(loaded, initialDeliveryDate, tomorrow);
          setSkipDate(base);
          setFromDate(base);
          setToDate(addDaysIST(base, 1));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to fetch customer deliveries:", err);
        setDeliveriesFetchError(
          err instanceof ApiError
            ? err.message
            : "Could not load this customer's delivery schedule."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingDeliveries(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [customerId, hasPropDeliveries, initialDeliveryDate, tomorrow]);

  // Filter future scheduled deliveries
  const scheduledDeliveries = useMemo(() => {
    return (deliveriesList || [])
      .filter((d) => d.status === "SCHEDULED" && d.deliveryDate >= tomorrow)
      .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  }, [deliveriesList, tomorrow]);

  // Selected delivery detail
  const selectedRescheduleDelivery = deliveriesList.find((d) => d.deliveryDate === fromDate);
  const selectedSkipDelivery = deliveriesList.find((d) => d.deliveryDate === skipDate);

  // Shift offset in days
  const diffDays = useMemo(() => {
    if (!fromDate || !toDate) return 0;
    const fromTime = new Date(fromDate).getTime();
    const toTime = new Date(toDate).getTime();
    if (Number.isNaN(fromTime) || Number.isNaN(toTime)) return 0;
    return Math.round((toTime - fromTime) / (1000 * 60 * 60 * 24));
  }, [fromDate, toDate]);

  // Deliveries that will be shifted as part of this plan reschedule
  const affectedDeliveries = useMemo(() => {
    return (deliveriesList || [])
      .filter((d) => d.status === "SCHEDULED" && d.deliveryDate >= fromDate)
      .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  }, [deliveriesList, fromDate]);

  const affectedDeliveriesCount = affectedDeliveries.length || 1;
  const effectivePlanEndDate = planEndDate || fetchedPlanEndDate || null;

  // Projected new plan end date
  const projectedPlanEndDate = useMemo(() => {
    if (!effectivePlanEndDate || diffDays === 0) return null;
    return addDaysIST(effectivePlanEndDate, diffDays);
  }, [effectivePlanEndDate, diffDays]);

  // Validation Checks
  const isRescheduleSameDate = Boolean(fromDate && toDate && fromDate === toDate);
  const isReschedulePast = Boolean(
    (fromDate && fromDate < tomorrow) || (toDate && toDate < tomorrow)
  );

  // Backward move collision check with prior deliveries
  const priorDeliveries = useMemo(() => {
    return (deliveriesList || [])
      .filter((d) => d.deliveryDate < fromDate)
      .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  }, [deliveriesList, fromDate]);

  const latestPriorDate = priorDeliveries.length > 0 ? priorDeliveries[priorDeliveries.length - 1].deliveryDate : null;
  const isRescheduleConflict = Boolean(
    diffDays < 0 && latestPriorDate && toDate <= latestPriorDate
  );

  const isSkipValid =
    Boolean(skipDate) &&
    skipDate >= tomorrow &&
    skipNote.trim().length >= 3 &&
    skipNote.trim().length <= 1000;

  const isRescheduleValid =
    Boolean(fromDate) &&
    Boolean(toDate) &&
    !isReschedulePast &&
    !isRescheduleSameDate &&
    !isRescheduleConflict &&
    rescheduleNote.trim().length >= 3 &&
    rescheduleNote.trim().length <= 1000;

  const handleSkipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSkipValid) {
      if (skipDate < tomorrow) {
        setError("Only future deliveries (tomorrow or later) can be skipped.");
        return;
      }
      setError("Please provide a reason note between 3 and 1000 characters.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await adminSkipDelivery(customerId, {
        deliveryDate: skipDate,
        note: skipNote.trim(),
      });
      onSuccess?.(res.message || `Delivery on ${formatFriendlyDate(skipDate)} successfully skipped.`);
      onClose();
    } catch (err: unknown) {
      console.error("Failed to skip delivery:", err);
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Failed to skip delivery.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRescheduleValid) {
      if (fromDate < tomorrow || toDate < tomorrow) {
        setError("Both the current delivery date and target date must be in the future (tomorrow or later).");
        return;
      }
      if (fromDate === toDate) {
        setError("The new date must be different from the current delivery date.");
        return;
      }
      if (isRescheduleConflict && latestPriorDate) {
        setError(`The new date cannot be on or before an existing prior delivery date (${formatFriendlyDate(latestPriorDate)}).`);
        return;
      }
      setError("Please provide a reason note between 3 and 1000 characters.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await adminRescheduleDelivery(customerId, {
        fromDate,
        toDate,
        note: rescheduleNote.trim(),
      });
      onSuccess?.(res.message || `Plan schedule successfully shifted from ${formatFriendlyDate(fromDate)} to ${formatFriendlyDate(toDate)}.`);
      onClose();
    } catch (err: unknown) {
      console.error("Failed to reschedule plan schedule:", err);
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Failed to reschedule plan schedule.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          setError(null);
          onClose();
        }
      }}
    >
      <DialogContent className="border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000000] sm:max-w-lg w-full p-6 max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div
              className={`rounded-[8px] border-2 border-black p-2 shadow-[2px_2px_0px_0px_#000000] ${
                mode === "SKIP" ? "bg-[#FFD9D0]" : "bg-[#BAE6FD]"
              }`}
            >
              {mode === "SKIP" ? (
                <CalendarX className="h-5 w-5 text-[#1A1A1A] stroke-[2.5]" />
              ) : (
                <CalendarClock className="h-5 w-5 text-[#1A1A1A] stroke-[2.5]" />
              )}
            </div>
            <div>
              <DialogTitle className="text-lg font-black uppercase tracking-tight text-[#1A1A1A]">
                {mode === "SKIP" ? "Skip Customer Delivery" : "Reschedule Plan Schedule"}
              </DialogTitle>
              <DialogDescription className="text-xs font-bold text-[#5C5647]">
                {mode === "SKIP"
                  ? "Admin immediate action — visible to customer with your note"
                  : "Shifts all delivery dates and warehouse orders from the selected date onward"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Action Mode Toggle */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-[#FAF7EC] border-2 border-black rounded-[10px] shadow-[2px_2px_0px_0px_#000000]">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setMode("SKIP");
              setError(null);
            }}
            className={`py-2 px-3 rounded-[6px] font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === "SKIP"
                ? "bg-[#FF8E72] text-[#1A1A1A] border-2 border-black shadow-[1.5px_1.5px_0px_0px_#000000]"
                : "text-[#5C5647] hover:text-[#1A1A1A]"
            }`}
          >
            <CalendarX className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Skip Delivery</span>
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setMode("RESCHEDULE");
              setError(null);
            }}
            className={`py-2 px-3 rounded-[6px] font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === "RESCHEDULE"
                ? "bg-[#7DD3FC] text-[#1A1A1A] border-2 border-black shadow-[1.5px_1.5px_0px_0px_#000000]"
                : "text-[#5C5647] hover:text-[#1A1A1A]"
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Reschedule Plan</span>
          </button>
        </div>

        {/* Customer Context Summary */}
        <div className="rounded-[10px] border-2 border-black bg-[#FAF7EC] p-3 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] flex items-center justify-between">
          <div>
            <span className="text-[11px] text-[#5C5647] block uppercase font-mono">Customer</span>
            <span className="font-black text-xs uppercase">{customerName || "Customer"}</span>
          </div>
          {customerMobile && (
            <div className="text-right">
              <span className="text-[11px] text-[#5C5647] block uppercase font-mono">Mobile</span>
              <span className="font-mono font-bold text-xs">{customerMobile}</span>
            </div>
          )}
        </div>

        {(error || deliveriesFetchError) && (
          <div className="flex items-start gap-2 rounded-[8px] border-2 border-black bg-[#FFD9D0] p-3 text-xs font-black text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000]">
            <AlertTriangle className="h-4 w-4 shrink-0 stroke-[2.5] mt-0.5" />
            <span>{error || deliveriesFetchError}</span>
          </div>
        )}

        {isLoadingDeliveries && (
          <div className="flex items-center gap-2 rounded-[8px] border-2 border-black bg-[#FAF7EC] px-3 py-2 text-xs font-bold text-[#5C5647]">
            <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
            <span>Loading customer delivery schedule...</span>
          </div>
        )}

        {!isLoadingDeliveries && !deliveriesFetchError && scheduledDeliveries.length === 0 && (
          <div className="flex items-start gap-2 rounded-[8px] border-2 border-black bg-[#FEF3C7] p-3 text-xs font-bold text-[#1A1A1A]">
            <Info className="h-4 w-4 shrink-0 stroke-[2.5] mt-0.5" />
            <span>
              No upcoming scheduled deliveries found yet. If this plan is pending approval, use{" "}
              <strong>Approve</strong> first to generate the delivery schedule.
            </span>
          </div>
        )}

        {/* MODE 1: SKIP FORM */}
        {mode === "SKIP" && (
          <form onSubmit={handleSkipSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                Scheduled Delivery to Skip <span className="text-red-600">*</span>
              </label>

              {scheduledDeliveries.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    value={skipDate}
                    onChange={(e) => {
                      hasEditedDatesRef.current = true;
                      setSkipDate(e.target.value);
                    }}
                    required
                    className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
                  >
                    {scheduledDeliveries.map((d) => (
                      <option key={d.id} value={d.deliveryDate}>
                        {formatFriendlyDate(d.deliveryDate)} — {d.quantityLitres}L (Scheduled)
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5C5647]">
                    <Milk className="h-3.5 w-3.5" />
                    <span>
                      Selected: <strong>{formatLongDate(skipDate)}</strong> ({selectedSkipDelivery?.quantityLitres ?? 1} Litres)
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <input
                    type="date"
                    min={tomorrow}
                    value={skipDate}
                    onChange={(e) => {
                      hasEditedDatesRef.current = true;
                      setSkipDate(e.target.value);
                    }}
                    required
                    className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
                  />
                  <span className="text-[11px] font-mono text-[#5C5647] block">
                    Must be tomorrow or later.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                  Mandatory Reason / Note <span className="text-red-600">*</span>
                </label>
                <span className="text-[10px] font-mono text-[#5C5647]">
                  Visible to customer
                </span>
              </div>
              <textarea
                value={skipNote}
                onChange={(e) => setSkipNote(e.target.value)}
                placeholder="e.g. Farm holiday, customer requested via phone, severe weather / route suspension..."
                maxLength={1000}
                rows={3}
                required
                className="w-full rounded-[8px] border-2 border-black bg-white p-2.5 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none placeholder:text-[#5C5647]/60"
              />
              <span className="text-[10px] font-mono text-[#5C5647] block text-right">
                {skipNote.length} / 1000 characters
              </span>
            </div>

            <div className="rounded-[8px] border border-black/40 bg-[#FAF7EC] p-3 text-[11px] text-[#5C5647] space-y-1">
              <div className="font-black text-[#1A1A1A] uppercase flex items-center gap-1">
                <Info className="h-3.5 w-3.5" />
                <span>How this works:</span>
              </div>
              <p>
                • Marks the delivery on <strong>{formatFriendlyDate(skipDate)}</strong> as <strong>SKIPPED</strong> with <strong>actionBy: ADMIN</strong>.
              </p>
              <p>
                • Automatically <strong>cancels the linked warehouse dispatch order</strong> if still in warehouse.
              </p>
              <p>
                • Creates an approved audit record that appears in the customer&apos;s app with your note.
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                disabled={isSubmitting || !isSkipValid}
                className="w-full rounded-[8px] border-2 border-black bg-[#FF8E72] hover:bg-[#ff7b5a] disabled:opacity-50 disabled:cursor-not-allowed py-2.5 text-xs font-black uppercase text-[#1A1A1A] shadow-[3px_3px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" />
                    <span>Processing Skip...</span>
                  </>
                ) : (
                  <>
                    <CalendarX className="h-4 w-4 stroke-[2.5]" />
                    <span>Confirm Skip Delivery</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="w-full rounded-[8px] border-2 border-black bg-white py-2 text-xs font-black uppercase text-[#1A1A1A] hover:bg-[#FAF7EC] shadow-[2px_2px_0px_0px_#000000] cursor-pointer text-center"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* MODE 2: RESCHEDULE PLAN FORM */}
        {mode === "RESCHEDULE" && (
          <form onSubmit={handleRescheduleSubmit} className="space-y-4">
            <div className="space-y-3">
              {/* CURRENT SCHEDULED DELIVERY SELECTION */}
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                  Reschedule Starting From <span className="text-red-600">*</span>
                </label>

                {scheduledDeliveries.length > 0 ? (
                  <div className="space-y-1.5">
                    <select
                      value={fromDate}
                      onChange={(e) => {
                        hasEditedDatesRef.current = true;
                        const newFrom = e.target.value;
                        setFromDate(newFrom);
                        if (newFrom === toDate) {
                          setToDate(addDaysIST(newFrom, 1));
                        }
                      }}
                      required
                      className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
                    >
                      {scheduledDeliveries.map((d) => (
                        <option key={d.id} value={d.deliveryDate}>
                          {formatFriendlyDate(d.deliveryDate)} — {d.quantityLitres}L (Scheduled)
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5C5647]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Starting: <strong>{formatLongDate(fromDate)}</strong> ({selectedRescheduleDelivery?.quantityLitres ?? 1} Litres)
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="date"
                      min={tomorrow}
                      value={fromDate}
                      onChange={(e) => {
                        hasEditedDatesRef.current = true;
                        setFromDate(e.target.value);
                      }}
                      required
                      className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
                    />
                    <span className="text-[10px] font-mono text-[#5C5647] block">
                      Starting: {formatFriendlyDate(fromDate)}
                    </span>
                  </div>
                )}
              </div>

              {/* NEW TARGET DATE SELECTION */}
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                  Reschedule To (New Date) <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  min={tomorrow}
                  value={toDate}
                  onChange={(e) => {
                    hasEditedDatesRef.current = true;
                    setToDate(e.target.value);
                  }}
                  required
                  className={`w-full rounded-[8px] border-2 px-3 py-2 text-xs font-bold font-mono shadow-[2px_2px_0px_0px_#000000] focus:outline-none ${
                    isRescheduleSameDate || isRescheduleConflict
                      ? "border-red-600 bg-red-50 text-red-900"
                      : "border-black bg-white text-[#1A1A1A]"
                  }`}
                />

                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-[#1A1A1A]">
                      {toDate ? `📅 Target Date: ${formatLongDate(toDate)}` : "Select a future target date"}
                    </span>
                  </div>

                  {/* Immediate Same Date Warning */}
                  {isRescheduleSameDate && (
                    <div className="rounded-[6px] border border-amber-500 bg-amber-100 p-2 text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>
                        The new date must be different from current date ({formatFriendlyDate(fromDate)}).
                      </span>
                    </div>
                  )}

                  {/* Backward Conflict Warning */}
                  {isRescheduleConflict && latestPriorDate && (
                    <div className="rounded-[6px] border border-red-500 bg-red-100 p-2 text-[11px] font-bold text-red-900 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-700" />
                      <span>
                        Cannot reschedule on or before a prior delivery date ({formatFriendlyDate(latestPriorDate)}).
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* LIVE ENTIRE PLAN SHIFT PREVIEW */}
              {diffDays !== 0 && !isRescheduleSameDate && !isRescheduleConflict && (
                <div className="rounded-[8px] border-2 border-black bg-[#BAE6FD] p-3 text-xs space-y-1.5 shadow-[2px_2px_0px_0px_#000000]">
                  <div className="font-black text-[#1A1A1A] flex items-center gap-1.5 uppercase tracking-wide">
                    <CalendarClock className="h-4 w-4 stroke-[2.5]" />
                    <span>Entire Plan Shift Preview ({diffDays > 0 ? `+${diffDays}` : diffDays} {Math.abs(diffDays) === 1 ? "day" : "days"})</span>
                  </div>
                  <div className="text-[11px] font-bold text-[#1A1A1A] space-y-1">
                    <p className="flex items-center gap-1.5">
                      <span>• Starting delivery:</span>
                      <strong className="font-mono">{formatFriendlyDate(fromDate)}</strong>
                      <ArrowRight className="h-3 w-3 inline" />
                      <strong className="font-mono">{formatFriendlyDate(toDate)}</strong>
                    </p>
                    <p>
                      • <strong>{affectedDeliveriesCount} scheduled deliveries</strong> will move {diffDays > 0 ? "forward" : "backward"} by {Math.abs(diffDays)} {Math.abs(diffDays) === 1 ? "day" : "days"}.
                    </p>
                    <p className="text-[#5C5647]">
                      • All {affectedDeliveriesCount} corresponding warehouse dispatch orders will automatically shift.
                    </p>
                    {projectedPlanEndDate && (
                      <p className="text-[#1A1A1A]">
                        • Plan end date adjusts to <strong>{formatFriendlyDate(projectedPlanEndDate)}</strong>.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* MANDATORY REASON / NOTE */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                  Mandatory Reason / Note <span className="text-red-600">*</span>
                </label>
                <span className="text-[10px] font-mono text-[#5C5647]">
                  Visible to customer
                </span>
              </div>
              <textarea
                value={rescheduleNote}
                onChange={(e) => setRescheduleNote(e.target.value)}
                placeholder="e.g. Plan shifted due to customer request, farm holiday schedule change, route holiday..."
                maxLength={1000}
                rows={3}
                required
                className="w-full rounded-[8px] border-2 border-black bg-white p-2.5 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none placeholder:text-[#5C5647]/60"
              />
              <span className="text-[10px] font-mono text-[#5C5647] block text-right">
                {rescheduleNote.length} / 1000 characters
              </span>
            </div>

            {/* HOW THIS WORKS BOX */}
            <div className="rounded-[8px] border border-black/40 bg-[#FAF7EC] p-3 text-[11px] text-[#5C5647] space-y-1">
              <div className="font-black text-[#1A1A1A] uppercase flex items-center gap-1">
                <Info className="h-3.5 w-3.5" />
                <span>How plan reschedule works:</span>
              </div>
              <p>
                • Reschedules the <strong>entire active plan schedule</strong> starting from <strong>{formatFriendlyDate(fromDate)}</strong>.
              </p>
              <p>
                • Automatically shifts all subsequent {affectedDeliveriesCount} delivery dates and warehouse orders by {diffDays !== 0 ? `${diffDays > 0 ? `+${diffDays}` : diffDays} days` : "the offset"}.
              </p>
              <p>
                • Adjusts the plan end date so the customer receives all deliveries without losing any orders.
              </p>
              <p>
                • Immediately updates both the <strong>Admin Portal</strong> and <strong>Customer App</strong> with your reason.
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                disabled={isSubmitting || !isRescheduleValid}
                className="w-full rounded-[8px] border-2 border-black bg-[#7DD3FC] hover:bg-[#60c5f7] disabled:opacity-50 disabled:cursor-not-allowed py-2.5 text-xs font-black uppercase text-[#1A1A1A] shadow-[3px_3px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" />
                    <span>Rescheduling Entire Plan...</span>
                  </>
                ) : (
                  <>
                    <CalendarClock className="h-4 w-4 stroke-[2.5]" />
                    <span>Confirm Plan Reschedule ({affectedDeliveriesCount} Deliveries)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="w-full rounded-[8px] border-2 border-black bg-white py-2 text-xs font-black uppercase text-[#1A1A1A] hover:bg-[#FAF7EC] shadow-[2px_2px_0px_0px_#000000] cursor-pointer text-center"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
