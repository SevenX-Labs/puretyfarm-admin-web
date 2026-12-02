"use client";

import React, { useState, useEffect } from "react";
import {
  AdminOrder,
  OrderStatus,
  PaymentStatus,
} from "@/types/order";
import {
  fetchOrderDetail,
  updateOrderStatus,
  settleOrder,
  canCompleteOrder,
  ORDER_STATE_MACHINE,
} from "@/services/order-service";
import { CompleteOrderModal } from "./complete-order-modal";
import { AdminManageDeliveryModal } from "@/components/plans/admin-manage-delivery-modal";
import { CalendarX, CalendarClock } from "lucide-react";
import { getCachedData } from "@/lib/cache";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Package,
  Calendar,
  MapPin,
  Phone,
  Mail,
  Receipt,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  Truck,
  ShieldAlert,
  Loader2,
  PackageCheck,
  Wallet,
} from "lucide-react";
import {
  formatDate,
  formatPaise,
  formatDeliveryDateOrLabel,
  formatDeliveryWindowOrLabel,
} from "@/lib/utils";

interface OrderDetailSheetProps {
  orderId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdated?: (updatedOrder: AdminOrder) => void;
}

export function OrderDetailSheet({
  orderId,
  isOpen,
  onClose,
  onStatusUpdated,
}: OrderDetailSheetProps) {
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [deliveryModalMode, setDeliveryModalMode] = useState<"SKIP" | "RESCHEDULE" | null>(null);

  useEffect(() => {
    let isMounted = true;
    const runAsync = async () => {
      await Promise.resolve();
      if (!isMounted) return;

      if (isOpen && orderId) {
        setError(null);
        setActionSuccess(null);
        setIsCompleteModalOpen(false);

        // 0ms instant display from cache if available
        const cached = getCachedData<AdminOrder>(`order:${orderId}`);
        if (cached) {
          setOrder(cached);
          setIsLoading(false);
        } else {
          setIsLoading(true);
        }

        fetchOrderDetail(orderId, {
          onFreshData: (fresh) => {
            if (isMounted && fresh) {
              setOrder(fresh);
              setIsLoading(false);
            }
          },
        })
          .then((fresh) => {
            if (isMounted && fresh) {
              setOrder(fresh);
            }
          })
          .catch((err: unknown) => {
            if (isMounted && !cached) {
              const msg = err instanceof Error ? err.message : "Failed to load order details.";
              setError(msg);
            }
          })
          .finally(() => {
            if (isMounted) {
              setIsLoading(false);
            }
          });
      } else if (!isOpen) {
        setOrder(null);
        setError(null);
        setActionSuccess(null);
        setIsCompleteModalOpen(false);
      }
    };

    runAsync();

    return () => {
      isMounted = false;
    };
  }, [isOpen, orderId]);

  const handleTransitionStatus = async (targetStatus: OrderStatus) => {
    if (!order) return;
    setIsUpdatingStatus(true);
    setError(null);
    setActionSuccess(null);

    try {
      const res = await updateOrderStatus(order.id, targetStatus);
      // Keep the customer block (and its wallet balance) the list gave us; the
      // status response carries the order only.
      const updated: AdminOrder = {
        ...order,
        ...(res.order || { status: targetStatus, updatedAt: new Date().toISOString() }),
        customer: {
          ...order.customer,
          ...(res.settlement?.balanceAfterPaise != null
            ? { walletBalancePaise: res.settlement.balanceAfterPaise }
            : {}),
        },
      };
      setOrder(updated);
      onStatusUpdated?.(updated);

      const settlement = res.settlement;
      if (settlement?.outcome === "INSUFFICIENT_BALANCE") {
        // Delivered, but not paid: say so plainly rather than as a success.
        setError(
          `Delivery recorded, but the wallet could not cover it. Customer ${settlement.customerId} · ` +
            `Order ${settlement.orderNumber} · Needs ${formatPaise(settlement.requiredPaise)} · ` +
            `Wallet ${formatPaise(settlement.availableBalancePaise)} · Short by ${formatPaise(settlement.shortfallPaise)}. ` +
            `Add funds to the customer's wallet, then settle the charge.`
        );
      } else if (settlement?.outcome === "SETTLED" && settlement.requiredPaise) {
        setActionSuccess(
          `Order marked delivered. ${formatPaise(settlement.requiredPaise)} charged to the wallet.`
        );
        setTimeout(() => setActionSuccess(null), 4000);
      } else {
        setActionSuccess(`Order successfully transitioned to ${targetStatus}.`);
        setTimeout(() => setActionSuccess(null), 4000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update order status.";
      setError(msg);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSettle = async () => {
    if (!order) return;
    setIsUpdatingStatus(true);
    setError(null);
    setActionSuccess(null);

    try {
      const res = await settleOrder(order.id);
      const updated: AdminOrder = {
        ...order,
        ...res.order,
        customer: {
          ...order.customer,
          ...(res.settlement?.balanceAfterPaise != null
            ? { walletBalancePaise: res.settlement.balanceAfterPaise }
            : {}),
        },
      };
      setOrder(updated);
      onStatusUpdated?.(updated);
      setActionSuccess(
        `Outstanding charge settled. ${formatPaise(res.settlement?.requiredPaise ?? updated.totalPaise)} charged to the wallet.`
      );
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to settle the delivery charge.";
      setError(msg);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCompleted = (updated: AdminOrder, message: string) => {
    setOrder(updated);
    setError(null);
    setActionSuccess(message);
    onStatusUpdated?.(updated);
    setTimeout(() => setActionSuccess(null), 4000);
  };

  const getOrderStatusBadgeClass = (status: OrderStatus) => {
    switch (status) {
      case "COMPLETED":
        return "bg-[#8FD694] text-[#1A1A1A] border-2 border-black font-black";
      case "DELIVERED":
        return "bg-[#B8E8B8] text-[#1A1A1A] border-2 border-black font-black";
      case "OUT_FOR_DELIVERY":
      case "PROCESSING":
        return "bg-[#FFDF58] text-[#1A1A1A] border-2 border-black font-black";
      case "CONFIRMED":
        return "bg-[#B8E8B8] text-[#1A1A1A] border-2 border-black font-black";
      case "PENDING":
        return "bg-[#D8CEF6] text-[#1A1A1A] border-2 border-black font-black";
      case "CANCELLED":
      case "FAILED":
        return "bg-[#FF8E72] text-[#1A1A1A] border-2 border-black font-black";
      default:
        return "bg-white text-[#1A1A1A] border-2 border-black font-bold";
    }
  };

  const getPaymentStatusBadgeClass = (status: PaymentStatus) => {
    switch (status) {
      case "PAID":
        return "bg-[#B8E8B8] text-[#1A1A1A] border border-black font-mono font-bold";
      case "PENDING":
        return "bg-[#FFDF58] text-[#1A1A1A] border border-black font-mono font-bold";
      case "FAILED":
      case "REFUNDED":
      case "PARTIALLY_REFUNDED":
        return "bg-[#FF8E72] text-[#1A1A1A] border border-black font-mono font-bold";
      default:
        return "bg-white text-[#1A1A1A] border border-black font-mono";
    }
  };

  // A per-delivery order is paid only once its delivery is settled, so its own
  // payment status is shown. Only a plan paid upfront is always "PAID".
  const isPerDelivery = order?.billingModel === "PER_DELIVERY";
  const isPrepaidPlan = order
    ? !isPerDelivery &&
      order.orderType !== "PRODUCT" &&
      Boolean(order.planType && ["BUY_ONCE", "SEVEN_DAY_TRIAL", "MONTHLY"].includes(order.planType))
    : false;
  const displayPaymentStatus: PaymentStatus =
    order && isPrepaidPlan ? "PAID" : order?.paymentStatus || "PENDING";
  const isOutstanding = order?.settlementStatus === "OUTSTANDING";
  const walletBalancePaise = order?.customer?.walletBalancePaise;
  const expectedPaise = order?.expectedAmountPaise ?? order?.totalPaise ?? 0;
  const outstandingShortfallPaise =
    isOutstanding && walletBalancePaise != null
      ? Math.max(0, expectedPaise - walletBalancePaise)
      : 0;

  const paymentBadge = isPerDelivery
    ? order?.settlementStatus === "SETTLED" || order?.paymentStatus === "PAID"
      ? { label: "PAID", className: "bg-[#B8E8B8] text-[#14532D] border border-black font-mono font-bold" }
      : isOutstanding
      ? { label: "OUTSTANDING", className: "bg-[#FF8E72] text-[#991B1B] border border-black font-mono font-bold" }
      : ["CANCELLED", "FAILED"].includes(order?.status || "")
      ? { label: "NOT CHARGED", className: "bg-stone-100 text-[#5C5647] border border-black font-mono font-bold" }
      : walletBalancePaise != null && walletBalancePaise >= expectedPaise
      ? { label: "WALLET FUNDED", className: "bg-[#B8E8B8] text-[#14532D] border border-black font-mono font-bold" }
      : walletBalancePaise != null && walletBalancePaise < expectedPaise
      ? { label: "WALLET SHORT", className: "bg-[#FFDF58] text-[#854D0E] border border-black font-mono font-bold" }
      : { label: "PER DELIVERY", className: "bg-[#FAF7EC] text-[#5C5647] border border-black font-mono font-bold" }
    : {
        label: displayPaymentStatus,
        className: getPaymentStatusBadgeClass(displayPaymentStatus),
      };

  // COMPLETED is driven by its own confirmed action below, so it is filtered
  // out of the one-click transition hub.
  const allowedTransitions = (
    order ? ORDER_STATE_MACHINE[order.status] || [] : []
  ).filter((target) => target !== "COMPLETED");
  const canComplete = order ? canCompleteOrder(order) : false;
  const isTerminal = allowedTransitions.length === 0 && !canComplete;
  const isDelivered = order?.status === "DELIVERED";
  const canMarkDelivered = order
    ? !["DELIVERED", "COMPLETED", "CANCELLED", "FAILED"].includes(order.status) &&
      order.planDelivery?.status !== "SKIPPED"
    : false;

  // Format delivery address snapshot nicely
  const addressSnap = order?.addressSnapshot || {};
  const formattedAddressLines = [
    [addressSnap.houseNumber, addressSnap.buildingName].filter(Boolean).join(", "),
    [addressSnap.streetName, addressSnap.landmark].filter(Boolean).join(" • Near "),
    [addressSnap.area, addressSnap.city].filter(Boolean).join(", "),
    [addressSnap.state, addressSnap.pincode].filter(Boolean).join(" - "),
  ].filter((line) => line && line.trim().length > 0);

  return (
    <>
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full min-w-0 sm:max-w-md md:max-w-xl p-0 overflow-x-hidden overflow-y-auto bg-[#FAF7EC] border-l-2 border-black shadow-[-5px_0px_0px_0px_#000000]"
      >
        {/* Header Strip */}
        <div className="p-3 sm:p-5 border-b-2 border-black bg-white">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-2 pr-10 sm:justify-between sm:pr-12">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="rounded-[6px] border-2 border-black bg-white px-2.5 py-1 text-xs font-mono font-black text-[#1A1A1A] shadow-[1.5px_1.5px_0px_0px_#000000]">
                  {order?.orderNumber || "ORDER"}
                </span>
                {order && (
                  <span
                    className={`rounded-[6px] px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider ${getOrderStatusBadgeClass(
                      order.status
                    )}`}
                  >
                    {order.status.replace(/_/g, " ")}
                  </span>
                )}
              </div>

              {order && (
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`rounded-[6px] px-2 py-0.5 text-[10px] uppercase ${paymentBadge.className}`}
                  >
                    Payment: {paymentBadge.label}
                  </span>
                </div>
              )}
            </div>

            <SheetTitle className="mt-2 pr-8 text-lg font-black uppercase tracking-tight text-[#1A1A1A] sm:mt-3 sm:pr-0 sm:text-xl">
              Order Dispatch Snapshot
            </SheetTitle>
            <SheetDescription className="text-xs font-bold text-[#5C5647]">
              Order items, customer address, and delivery status updates.
            </SheetDescription>
          </SheetHeader>
        </div>

        {/* Content Body */}
        <div className="min-w-0 space-y-3 p-3 sm:space-y-5 sm:p-5">
          {isLoading && !order ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-16 bg-[#E5E0D8] rounded-[10px] border-2 border-black/30" />
              <div className="h-32 bg-[#E5E0D8] rounded-[10px] border-2 border-black/30" />
              <div className="h-44 bg-[#E5E0D8] rounded-[10px] border-2 border-black/30" />
            </div>
          ) : error && !order ? (
            <div className="rounded-[10px] border-2 border-black bg-[#FFD9D0] p-4 text-xs font-black text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 stroke-[2.5]" />
              <span>{error}</span>
            </div>
          ) : order ? (
            <>
              {/* Feedback Alert Banners */}
              {actionSuccess && (
                <div className="flex items-center gap-2 rounded-[10px] border-2 border-black bg-[#B8E8B8] p-3 text-xs font-black text-[#1A1A1A] shadow-[2.5px_2.5px_0px_0px_#000000]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 stroke-[3]" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 rounded-[10px] border-2 border-black bg-[#FFD9D0] p-3 text-xs font-black text-[#1A1A1A] shadow-[2.5px_2.5px_0px_0px_#000000]">
                  <AlertTriangle className="h-4 w-4 shrink-0 stroke-[2.5]" />
                  <span>{error}</span>
                </div>
              )}

              {/* 1. DELIVERY FULFILLMENT ACTION */}
              <div className="min-w-0 space-y-3 rounded-[14px] border-2 border-black bg-white p-3 shadow-[4px_4px_0px_0px_#000000] sm:p-4">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Truck className="h-4 w-4 text-[#1A1A1A] stroke-[2.5]" />
                    <span className="text-[11px] font-black uppercase text-[#1A1A1A] sm:text-xs">
                      Delivery Fulfillment
                    </span>
                  </div>
                  <span className="w-fit rounded-[6px] border border-black/20 bg-[#FAF7EC] px-2 py-0.5 text-[10px] font-mono font-bold text-[#5C5647]">
                    Current Status: {order.status.replace(/_/g, " ")}
                  </span>
                </div>

                {isTerminal ? (
                  <div className="rounded-[10px] border-2 border-black bg-[#FAF7EC] p-3 text-xs font-bold text-[#5C5647] flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[#1A1A1A]" />
                    <span>Terminal status reached ({order.status}). No further modifications permitted.</span>
                  </div>
                ) : isDelivered ? (
                  <div className="space-y-3">
                    <div className="rounded-[10px] border-2 border-black bg-[#B8E8B8] p-3 text-xs font-black text-[#1A1A1A] flex items-center gap-2 shadow-[2px_2px_0px_0px_#000000]">
                      <CheckCircle2 className="h-4 w-4 text-[#1A1A1A] stroke-[3]" />
                      <span>Order marked as Delivered</span>
                    </div>

                    {canComplete && !isOutstanding && (
                      <div className="space-y-2 border-t-2 border-black/10 pt-2">
                        <span className="block text-[11px] font-black uppercase tracking-wider text-[#5C5647]">
                          Close Out:
                        </span>
                        <button
                          type="button"
                          disabled={isUpdatingStatus || isCompleteModalOpen}
                          onClick={() => setIsCompleteModalOpen(true)}
                          className="inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-normal rounded-[8px] border-2 border-black bg-[#8FD694] px-3.5 py-2 text-left text-xs font-black uppercase leading-tight tracking-wider text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] transition-all hover:bg-[#79c97f] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60"
                        >
                          <PackageCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                          Mark as Completed
                        </button>
                      </div>
                    )}
                  </div>
                ) : canMarkDelivered ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleTransitionStatus("DELIVERED")}
                      className="w-full sm:w-auto rounded-[10px] border-2 border-black bg-[#8FD694] hover:bg-[#79c97f] px-4 py-2.5 text-xs font-black uppercase leading-tight tracking-wider shadow-[3px_3px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center justify-center gap-2 text-[#1A1A1A]"
                    >
                      {isUpdatingStatus ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
                      ) : (
                        <Truck className="h-3.5 w-3.5 stroke-[2.5]" />
                      )}
                      <span>Mark as Delivered</span>
                    </button>
                    <p className="text-[10px] font-bold text-[#5C5647]">
                      Directly marks doorstep delivery. No intermediate processing stages required.
                      {isPerDelivery &&
                        ` ${formatPaise(expectedPaise)} will be charged to the customer's wallet.`}
                    </p>
                  </div>
                ) : null}

                {/* Wallet billing for this delivery */}
                {isPerDelivery && (
                  <div className="space-y-2 border-t-2 border-black/10 pt-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#5C5647]">
                      <Wallet className="h-3.5 w-3.5 stroke-[2.5]" />
                      Wallet Billing (charged per delivery)
                    </span>
                    <div className="grid grid-cols-1 gap-2 text-xs font-bold min-[420px]:grid-cols-2">
                      <div>
                        <span className="block text-[10px] font-black uppercase text-[#5C5647]">
                          {order.settlementStatus === "SETTLED" ? "Amount Charged" : "Expected Charge"}
                        </span>
                        <span className="font-mono text-sm font-black text-[#1A1A1A]">
                          {formatPaise(
                            order.settlementStatus === "SETTLED"
                              ? order.chargedAmountPaise ?? expectedPaise
                              : expectedPaise
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-black uppercase text-[#5C5647]">
                          Wallet Balance
                        </span>
                        <span className="font-mono text-sm font-black text-[#1A1A1A]">
                          {walletBalancePaise != null ? formatPaise(walletBalancePaise) : "Not available"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-black uppercase text-[#5C5647]">
                          Charge Status
                        </span>
                        <span className="font-mono text-sm font-black text-[#1A1A1A]">
                          {order.settlementStatus === "SETTLED"
                            ? "Charged"
                            : isOutstanding
                            ? "Outstanding"
                            : "Not charged yet"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-black uppercase text-[#5C5647]">
                          Delivered At
                        </span>
                        <span className="font-mono text-sm font-black text-[#1A1A1A]">
                          {order.deliveredAt ? formatDate(order.deliveredAt) : "Not delivered yet"}
                        </span>
                      </div>
                    </div>

                    {isOutstanding && (
                      <div className="space-y-2 rounded-[10px] border-2 border-black bg-[#FFD9D0] p-3 text-xs font-bold text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000]">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 stroke-[2.5]" />
                          <span>
                            Delivered, but the wallet could not cover the charge. Customer{" "}
                            <span className="font-mono">{order.customer?.id}</span> · Needs{" "}
                            {formatPaise(expectedPaise)}
                            {walletBalancePaise != null && (
                              <>
                                {" "}· Wallet {formatPaise(walletBalancePaise)} · Short by{" "}
                                {formatPaise(outstandingShortfallPaise)}
                              </>
                            )}
                            . Add funds to the wallet, then settle.
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={handleSettle}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border-2 border-black bg-[#FFDF58] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] transition-all hover:bg-[#ebd052] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60"
                        >
                          {isUpdatingStatus ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
                          ) : (
                            <Wallet className="h-3.5 w-3.5 stroke-[2.5]" />
                          )}
                          Settle Charge
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {order.status === "COMPLETED" && order.completedAt && (
                  <div className="flex items-center gap-2 rounded-[10px] border-2 border-black bg-[#FAF7EC] p-2.5 text-[11px] font-bold text-[#1A1A1A]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />
                    <span>Completed on {formatDate(order.completedAt)}</span>
                  </div>
                )}
              </div>

              {/* 2. DELIVERY TIMING & PLAN INFO */}
              <div className="min-w-0 space-y-2.5 rounded-[14px] border-2 border-black bg-white p-3 shadow-[4px_4px_0px_0px_#000000] sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-black/10 pb-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-black uppercase text-[#1A1A1A] sm:text-xs">
                    <Calendar className="h-3.5 w-3.5 stroke-[2.5]" />
                    Delivery Schedule & Plan
                  </span>
                  <span className="rounded-[6px] border border-black bg-[#FFDF58] px-2 py-0.5 text-[10px] font-mono font-bold text-[#1A1A1A]">
                    {order.orderType === "PRODUCT" || !order.planType
                      ? "PRODUCT ORDER"
                      : order.planType.replace(/_/g, " ")}
                  </span>
                </div>

                <p className="text-[10px] font-bold text-[#5C5647]">
                  Snapshot taken when this order was created — not the plan&apos;s
                  current settings.
                </p>

                <div className="grid grid-cols-1 gap-3 pt-1 text-xs font-bold min-[420px]:grid-cols-2">
                  <div>
                    <span className="text-[10px] font-black uppercase text-[#5C5647] block">
                      Target Delivery Date
                    </span>
                    <span className="break-words font-mono text-sm font-black text-[#1A1A1A]">
                      {formatDeliveryDateOrLabel(order.deliveryDate)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black uppercase text-[#5C5647] block">
                      Delivery Window
                    </span>
                    <span className="break-words font-mono text-sm font-black text-[#1A1A1A]">
                      {formatDeliveryWindowOrLabel(
                        order.deliveryStartTime,
                        order.deliveryEndTime,
                        "Window not set"
                      )}
                    </span>
                  </div>
                </div>

                {/* Audit Details on PlanDelivery if Skipped or Rescheduled */}
                {order.planDelivery?.rescheduledFrom && (
                  <div className="mt-2 rounded-[8px] border-2 border-black bg-[#E0F2FE] p-2.5 text-xs font-bold text-[#0369A1] shadow-[2px_2px_0px_0px_#000000]">
                    <div className="flex items-center gap-1.5 font-black uppercase">
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>Rescheduled from {order.planDelivery.rescheduledFrom}</span>
                    </div>
                    {order.planDelivery.adminNote && (
                      <p className="mt-1 text-[11px] font-mono text-[#1A1A1A]">
                        Reason: &ldquo;{order.planDelivery.adminNote}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {order.planDelivery?.status === "SKIPPED" && (
                  <div className="mt-2 rounded-[8px] border-2 border-black bg-[#FFE7E1] p-2.5 text-xs font-bold text-[#991B1B] shadow-[2px_2px_0px_0px_#000000]">
                    <div className="flex items-center gap-1.5 font-black uppercase">
                      <CalendarX className="h-3.5 w-3.5" />
                      <span>Skipped</span>
                    </div>
                    {order.planDelivery.adminNote && (
                      <p className="mt-1 text-[11px] font-mono text-[#1A1A1A]">
                        Reason: &ldquo;{order.planDelivery.adminNote}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Quick Admin Actions for future scheduled deliveries */}
                {(order.status === "PENDING" || order.status === "CONFIRMED") && order.customer?.id && (
                  <div className="pt-2 border-t border-black/10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryModalMode("SKIP")}
                      className="flex-1 rounded-[8px] border-2 border-black bg-white hover:bg-[#FFD9D0] py-1.5 px-2.5 text-xs font-black uppercase text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <CalendarX className="h-3.5 w-3.5" />
                      <span>Skip Delivery</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryModalMode("RESCHEDULE")}
                      className="flex-1 rounded-[8px] border-2 border-black bg-white hover:bg-[#BAE6FD] py-1.5 px-2.5 text-xs font-black uppercase text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>Reschedule</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 3. CUSTOMER & DELIVERY ADDRESS SNAPSHOT CARD */}
              <div className="min-w-0 space-y-3 rounded-[14px] border-2 border-black bg-white p-3 shadow-[4px_4px_0px_0px_#000000] sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-black/10 pb-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-black uppercase text-[#1A1A1A] sm:text-xs">
                    <MapPin className="h-3.5 w-3.5 stroke-[2.5]" />
                    Delivery Address Snapshot
                  </span>
                  <span className="text-[10px] font-mono text-[#5C5647]">
                    Saved Order
                  </span>
                </div>

                {/* Customer Contact */}
                <div className="min-w-0 space-y-1 rounded-[10px] border border-black/20 bg-[#FAF7EC] p-3 text-xs font-bold">
                  <div className="font-black text-sm text-[#1A1A1A]">
                    {order.customer?.name || "Customer"}
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5C5647]">
                    <span className="flex items-center gap-1 font-mono">
                      <Phone className="h-3 w-3 stroke-[2]" />
                      {order.customer?.mobile || "No phone"}
                    </span>
                    {order.customer?.email && (
                      <span className="flex min-w-0 items-center gap-1 break-all">
                        <Mail className="h-3 w-3 stroke-[2]" />
                        {order.customer.email}
                      </span>
                    )}
                  </div>
                </div>

                {/* Explicit Address Snapshot Breakdown */}
                <div className="grid grid-cols-2 gap-2 text-xs font-bold pt-1">
                  <div className="rounded-[8px] border border-black/15 bg-white p-2">
                    <span className="text-[10px] uppercase text-[#5C5647] block font-mono">House / Flat</span>
                    <span className="break-words text-xs font-bold text-[#1A1A1A]">
                      {addressSnap.houseNumber || "—"}
                    </span>
                  </div>
                  <div className="rounded-[8px] border border-black/15 bg-white p-2">
                    <span className="text-[10px] uppercase text-[#5C5647] block font-mono">Building / Society</span>
                    <span className="break-words text-xs font-bold text-[#1A1A1A]">
                      {addressSnap.buildingName || "—"}
                    </span>
                  </div>
                  <div className="rounded-[8px] border border-black/15 bg-white p-2">
                    <span className="text-[10px] uppercase text-[#5C5647] block font-mono">Street / Landmark</span>
                    <span className="break-words text-xs font-bold text-[#1A1A1A]">
                      {[addressSnap.streetName, addressSnap.landmark].filter(Boolean).join(" • ") || "—"}
                    </span>
                  </div>
                  <div className="rounded-[8px] border border-black/15 bg-white p-2">
                    <span className="text-[10px] uppercase text-[#5C5647] block font-mono">Area</span>
                    <span className="break-words text-xs font-bold text-[#1A1A1A]">
                      {addressSnap.area || "—"}
                    </span>
                  </div>
                  <div className="rounded-[8px] border border-black/15 bg-white p-2">
                    <span className="text-[10px] uppercase text-[#5C5647] block font-mono">City / State</span>
                    <span className="break-words text-xs font-bold text-[#1A1A1A]">
                      {[addressSnap.city || "Raipur", addressSnap.state || "Chhattisgarh"].filter(Boolean).join(", ")}
                    </span>
                  </div>
                  <div className="rounded-[8px] border border-black/15 bg-white p-2">
                    <span className="text-[10px] uppercase text-[#5C5647] block font-mono">Pincode</span>
                    <span className="break-words text-xs font-mono font-black text-[#1A1A1A]">
                      {addressSnap.pincode || "—"}
                    </span>
                  </div>
                </div>

                {/* Formatted Full Destination */}
                {formattedAddressLines.length > 0 && (
                  <div className="border-t border-black/10 pt-2 space-y-0.5">
                    <span className="text-[10px] font-black uppercase text-[#5C5647] block">
                      Full Destination Line:
                    </span>
                    <p className="break-words text-xs font-bold leading-snug text-[#1A1A1A]">
                      {formattedAddressLines.join(", ")}
                    </p>
                  </div>
                )}
              </div>

              {/* 4. LINE ITEMS SNAPSHOT TABLE */}
              <div className="min-w-0 space-y-3 rounded-[14px] border-2 border-black bg-white p-3 shadow-[4px_4px_0px_0px_#000000] sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-black/10 pb-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-black uppercase text-[#1A1A1A] sm:text-xs">
                    <Package className="h-3.5 w-3.5 stroke-[2.5]" />
                    Line Items Snapshot
                  </span>
                  <span className="font-mono text-xs font-bold text-[#5C5647]">
                    {order.items?.length || 0} Item(s)
                  </span>
                </div>

                <div className="overflow-x-auto border-2 border-black rounded-[8px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAF7EC] text-[#1A1A1A] uppercase text-[10px] font-black tracking-wider border-b-2 border-black">
                      <tr>
                        <th className="py-2 px-3 border-r-2 border-black">Product Snapshot</th>
                        <th className="py-2 px-2 border-r-2 border-black text-center">Qty</th>
                        <th className="py-2 px-2 border-r-2 border-black text-right">Unit Price</th>
                        <th className="py-2 px-3 text-right">Item Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y border-black bg-white">
                      {order.items && order.items.length > 0 ? (
                        order.items.map((item, idx) => (
                          <tr key={idx} className="hover:bg-[#FAF7EC]/50">
                            <td className="py-2.5 px-3 border-r-2 border-black font-black text-[#1A1A1A]">
                              {item.productNameSnapshot}
                            </td>
                            <td className="py-2.5 px-2 border-r-2 border-black text-center font-mono font-bold text-[#1A1A1A]">
                              {item.quantity}
                            </td>
                            <td className="py-2.5 px-2 border-r-2 border-black text-right font-mono font-bold text-[#1A1A1A]">
                              ₹{Math.round(item.unitPricePaise / 100)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-black text-[#1A1A1A]">
                              ₹{Math.round(item.totalPaise / 100)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-3 px-3 text-center text-xs font-bold text-[#5C5647]">
                            Standard Daily Milk Bottle (1 Unit)
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 5. FINANCIAL BREAKDOWN CARD */}
              <div className="min-w-0 space-y-2.5 rounded-[14px] border-2 border-black bg-white p-3 shadow-[4px_4px_0px_0px_#000000] sm:p-4">
                <span className="text-xs font-black uppercase text-[#1A1A1A] flex items-center gap-1.5 border-b border-black/10 pb-2">
                  <Receipt className="h-3.5 w-3.5 stroke-[2.5]" />
                  Financial Breakdown
                </span>

                <div className="space-y-1.5 text-xs font-bold">
                  <div className="flex justify-between text-[#5C5647]">
                    <span>Subtotal</span>
                    <span className="font-mono font-black text-[#1A1A1A]">
                      ₹{Math.round(order.subtotalPaise / 100)}
                    </span>
                  </div>

                  {order.discountPaise > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discounts</span>
                      <span className="font-mono font-black">
                        - ₹{Math.round(order.discountPaise / 100)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-[#5C5647]">
                    <span>Delivery Fee</span>
                    <span className="font-mono font-black text-[#1A1A1A]">
                      {order.deliveryFeePaise === 0 ? "FREE" : `₹${Math.round(order.deliveryFeePaise / 100)}`}
                    </span>
                  </div>

                  {order.taxPaise > 0 && (
                    <div className="flex justify-between text-[#5C5647]">
                      <span>Taxes</span>
                      <span className="font-mono font-black text-[#1A1A1A]">
                        ₹{Math.round(order.taxPaise / 100)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between pt-2 border-t-2 border-black text-sm">
                    <span className="font-black uppercase text-[#1A1A1A]">Grand Total</span>
                    <span className="font-mono font-black text-lg text-[#1A1A1A]">
                      ₹{Math.round(order.totalPaise / 100)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 6. INVOICE METADATA CARD */}
              <div className="min-w-0 space-y-2.5 rounded-[14px] border-2 border-black bg-white p-3 shadow-[4px_4px_0px_0px_#000000] sm:p-4">
                <span className="text-xs font-black uppercase text-[#1A1A1A] flex items-center gap-1.5 border-b border-black/10 pb-2">
                  <FileCheck2 className="h-3.5 w-3.5 stroke-[2.5]" />
                  Invoice Metadata
                </span>

                <div className="grid grid-cols-1 gap-3 pt-1 text-xs font-bold min-[420px]:grid-cols-2">
                  <div>
                    <span className="text-[10px] font-black uppercase text-[#5C5647] block">
                      Invoice Number
                    </span>
                    <span className="font-mono font-black text-sm text-[#1A1A1A]">
                      {order.invoice?.invoiceNumber || "Not Invoiced"}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-black uppercase text-[#5C5647] block">
                      Issued At
                    </span>
                    <span className="font-mono font-bold text-xs text-[#1A1A1A]">
                      {order.invoice?.issuedAt ? formatDate(order.invoice.issuedAt) : "N/A"}
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>

    {/* Sibling of the sheet, not a child: the project keeps confirmation
        dialogs out of the drawer's Radix tree (see the payments page). */}
    <CompleteOrderModal
      order={order}
      isOpen={isCompleteModalOpen}
      onClose={() => setIsCompleteModalOpen(false)}
      onSuccess={handleCompleted}
    />

    {order && order.customer && (
      <AdminManageDeliveryModal
        isOpen={Boolean(deliveryModalMode)}
        onClose={() => setDeliveryModalMode(null)}
        customerId={order.customer.id}
        customerName={order.customer.name}
        customerMobile={order.customer.mobile}
        initialMode={deliveryModalMode || "SKIP"}
        initialDeliveryDate={order.deliveryDate || undefined}
        onSuccess={(msg) => {
          setActionSuccess(msg);
          if (orderId) {
            fetchOrderDetail(orderId, { forceRefresh: true }).then((fresh) => {
              if (fresh) {
                setOrder(fresh);
                onStatusUpdated?.(fresh);
              }
            });
          }
          setTimeout(() => setActionSuccess(null), 4000);
        }}
      />
    )}
    </>
  );
}
