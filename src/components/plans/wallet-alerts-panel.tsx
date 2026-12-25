"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  approveCreditDays,
  fetchWalletAlerts,
} from "@/services/plan-delivery-service";
import { WalletAlert } from "@/types/plan-delivery";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { formatCurrency, formatDate } from "@/lib/utils";

/**
 * Monthly customers whose wallet cannot pay for their next delivery. Until an
 * admin approves 2–3 days (or the customer recharges), those deliveries cannot
 * be marked delivered.
 */
export function WalletAlertsPanel({
  onNotice,
}: {
  onNotice: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [alerts, setAlerts] = useState<WalletAlert[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setAlerts(await fetchWalletAlerts());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load low-balance alerts.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request resolves
    void load();
  }, [load]);

  useRealtimeSync(() => void load(), {
    intervalMs: 60000,
    events: ["admin.plans.updated", "admin.wallets.updated", "admin.orders.updated"],
  });

  const approve = async (alert: WalletAlert, days: 2 | 3) => {
    setBusyId(alert.subscriptionId);
    try {
      const res = await approveCreditDays(alert.subscriptionId, days);
      onNotice(
        `Deliveries for ${alert.customerName || alert.customerMobile} approved until ${formatDate(res.creditApprovedUntil)}.`
      );
      await load();
    } catch (err: unknown) {
      onNotice(err instanceof Error ? err.message : "Approval failed.", "error");
    } finally {
      setBusyId(null);
    }
  };

  if (error) {
    return (
      <div role="alert" className="border-2 border-black bg-[#FFD9D0] rounded-[14px] p-3.5 text-xs font-bold">
        {error}
      </div>
    );
  }
  if (alerts.length === 0) return null;

  const waiting = alerts.filter((a) => !a.creditApproved).length;

  return (
    <section
      aria-label="Low wallet balance alerts"
      className="border-2 border-black bg-[#FFF4D6] rounded-[14px] p-3.5 shadow-[3px_3px_0px_0px_#000000]"
    >
      <h2 className="flex items-center gap-2 text-sm font-black text-[#1A1A1A]">
        <AlertTriangle className="h-4 w-4 stroke-[2.5]" />
        Low wallet balance: {waiting} waiting for approval
      </h2>
      <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {alerts.map((a) => (
          <li
            key={a.subscriptionId}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-2 border-black bg-white rounded-[10px] px-3 py-2.5"
          >
            <div className="min-w-0 text-xs text-[#5C5647]">
              <div className="font-black text-[#1A1A1A]">
                {a.customerName || "Customer"} · {a.customerMobile}
              </div>
              <div>
                Next delivery {formatDate(a.nextDeliveryDate)} ({formatCurrency(a.nextDeliveryPaise / 100)}) ·
                Wallet {formatCurrency(a.walletBalancePaise / 100)}
                {a.outstandingPaise > 0 && ` · Dues ${formatCurrency(a.outstandingPaise / 100)}`}
              </div>
              <div className="font-bold text-[#7F1D1D]">
                Recharge needed for the month: {formatCurrency(a.shortfallPaise / 100)}
              </div>
            </div>
            {a.creditApproved && a.creditApprovedUntil ? (
              <span className="shrink-0 text-xs font-black text-[#14532D]">
                Approved until {formatDate(a.creditApprovedUntil)}
              </span>
            ) : (
              <div className="flex shrink-0 gap-2">
                {([2, 3] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => approve(a, days)}
                    className="bg-[#FFDF58] hover:bg-[#FFD84D] text-[#1A1A1A] font-black text-xs px-3 py-2 border-2 border-black rounded-[8px] cursor-pointer disabled:opacity-50"
                  >
                    Approve {days} days
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
