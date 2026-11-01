"use client";

import React, { useState, useEffect } from "react";
import {
  adminSkipDelivery,
  adminRescheduleDelivery,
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
  CheckCircle2,
  Info,
  ArrowRight,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";

interface AdminManageDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string | null;
  customerName?: string | null;
  customerMobile?: string | null;
  initialMode?: "SKIP" | "RESCHEDULE";
  initialDeliveryDate?: string | null;
  onSuccess?: (message: string) => void;
}

function getTomorrowDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function getDayAfterTomorrowDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

export function AdminManageDeliveryModal({
  isOpen,
  onClose,
  customerId,
  customerName,
  customerMobile,
  initialMode = "SKIP",
  initialDeliveryDate,
  onSuccess,
}: AdminManageDeliveryModalProps) {
  const [mode, setMode] = useState<"SKIP" | "RESCHEDULE">(initialMode);

  // Skip Form State
  const [skipDate, setSkipDate] = useState<string>("");
  const [skipNote, setSkipNote] = useState<string>("");

  // Reschedule Form State
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [rescheduleNote, setRescheduleNote] = useState<string>("");

  // Common UI State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tomorrow = getTomorrowDateString();

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode || "SKIP");
      const defaultDate = initialDeliveryDate || tomorrow;
      setSkipDate(defaultDate);
      setFromDate(defaultDate);
      setToDate(initialDeliveryDate ? getTomorrowDateString() === initialDeliveryDate ? getDayAfterTomorrowDateString() : getTomorrowDateString() : getDayAfterTomorrowDateString());
      setSkipNote("");
      setRescheduleNote("");
      setError(null);
    }
  }, [isOpen, initialMode, initialDeliveryDate, tomorrow]);

  if (!customerId) return null;

  const isSkipValid =
    Boolean(skipDate) &&
    skipDate >= tomorrow &&
    skipNote.trim().length >= 3 &&
    skipNote.trim().length <= 1000;

  const isRescheduleValid =
    Boolean(fromDate) &&
    Boolean(toDate) &&
    fromDate >= tomorrow &&
    toDate >= tomorrow &&
    fromDate !== toDate &&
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
      onSuccess?.(res.message || `Delivery on ${skipDate} successfully skipped.`);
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
        setError("Both the current delivery date and target date must be in the future.");
        return;
      }
      if (fromDate === toDate) {
        setError("The new date must be different from the current date.");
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
      onSuccess?.(res.message || `Delivery rescheduled from ${fromDate} to ${toDate}.`);
      onClose();
    } catch (err: unknown) {
      console.error("Failed to reschedule delivery:", err);
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Failed to reschedule delivery.";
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
                {mode === "SKIP" ? "Skip Customer Delivery" : "Reschedule Customer Delivery"}
              </DialogTitle>
              <DialogDescription className="text-xs font-bold text-[#5C5647]">
                Admin immediate action — visible to customer with your note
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
            <span>Reschedule</span>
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

        {error && (
          <div className="flex items-start gap-2 rounded-[8px] border-2 border-black bg-[#FFD9D0] p-3 text-xs font-black text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000]">
            <AlertTriangle className="h-4 w-4 shrink-0 stroke-[2.5] mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* MODE 1: SKIP FORM */}
        {mode === "SKIP" && (
          <form onSubmit={handleSkipSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                Delivery Date to Skip <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                min={tomorrow}
                value={skipDate}
                onChange={(e) => setSkipDate(e.target.value)}
                required
                className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
              />
              <span className="text-[11px] font-mono text-[#5C5647] block">
                Must be a scheduled future delivery date (tomorrow or later).
              </span>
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
                • Marks the delivery as <strong>SKIPPED</strong> with <strong>actionBy: ADMIN</strong>.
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

        {/* MODE 2: RESCHEDULE FORM */}
        {mode === "RESCHEDULE" && (
          <form onSubmit={handleRescheduleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                  Current Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  min={tomorrow}
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  required
                  className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
                />
                <span className="text-[10px] font-mono text-[#5C5647] block">
                  Existing scheduled delivery
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-[#1A1A1A] block">
                  New Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  min={tomorrow}
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  required
                  className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold font-mono text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none"
                />
                <span className="text-[10px] font-mono text-[#5C5647] block">
                  Target future date (must have no conflict)
                </span>
              </div>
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
                value={rescheduleNote}
                onChange={(e) => setRescheduleNote(e.target.value)}
                placeholder="e.g. Moved due to customer phone request, road maintenance, special distribution day..."
                maxLength={1000}
                rows={3}
                required
                className="w-full rounded-[8px] border-2 border-black bg-white p-2.5 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] focus:outline-none placeholder:text-[#5C5647]/60"
              />
              <span className="text-[10px] font-mono text-[#5C5647] block text-right">
                {rescheduleNote.length} / 1000 characters
              </span>
            </div>

            <div className="rounded-[8px] border border-black/40 bg-[#FAF7EC] p-3 text-[11px] text-[#5C5647] space-y-1">
              <div className="font-black text-[#1A1A1A] uppercase flex items-center gap-1">
                <Info className="h-3.5 w-3.5" />
                <span>How this works:</span>
              </div>
              <p>
                • Moves the <strong>SAME delivery record</strong> to the new date (no duplicate delivery created).
              </p>
              <p>
                • Sets <strong>rescheduledFrom: {fromDate || "original date"}</strong> and preserves delivery ID.
              </p>
              <p>
                • Updates the <strong>existing warehouse dispatch order date</strong> to match.
              </p>
              <p>
                • Customer will clearly see the rescheduled date and original date with your reason.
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
                    <span>Rescheduling Delivery...</span>
                  </>
                ) : (
                  <>
                    <CalendarClock className="h-4 w-4 stroke-[2.5]" />
                    <span>Confirm Reschedule</span>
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
