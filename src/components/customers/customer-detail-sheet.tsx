"use client";

import React, { useState, useEffect, useCallback } from "react";
import { CustomerDetail, MembershipType } from "@/types/customer";
import { fetchCustomerById } from "@/services/customer-service";
import { VipMembershipModal } from "@/components/customers/vip-membership-modal";
import { formatPlanDailyVolume } from "@/lib/utils";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { getCachedData, invalidateCache } from "@/lib/cache";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  MapPin,
  Phone,
  Mail,
  Calendar,
  Milk,
  AlertCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  User,
  RotateCcw,
  Crown,
  ShieldMinus,
  X,
} from "lucide-react";

function WhatsAppIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.664-.698c.969.54 1.861.855 2.796.855 3.18 0 5.767-2.587 5.768-5.766 0-3.18-2.587-5.742-5.768-5.742zm3.376 8.163c-.144.405-.837.774-1.17.824-.312.045-.698.072-2.112-.513-1.636-.677-2.695-2.338-2.776-2.446-.081-.108-.667-.887-.667-1.691 0-.804.423-1.201.573-1.364.15-.163.327-.204.437-.204.11 0 .219.002.315.006.101.005.236-.039.37.283.136.327.464 1.134.505 1.216.041.082.068.177.014.285-.054.108-.082.176-.163.271-.082.096-.172.213-.246.287-.082.082-.167.172-.072.335.095.163.424.7 1.037 1.246.788.7 1.453.916 1.658 1.018.204.102.327.089.449-.054.123-.143.523-.61.663-.82.14-.209.28-.175.469-.105.19.07 1.202.567 1.408.67.206.103.344.153.395.239.051.086.051.499-.093.904z" />
    </svg>
  );
}

interface CustomerDetailSheetProps {
  customerId?: string | null;
  customer?: { id: string } | null;
  isOpen: boolean;
  onClose: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onUpdateCustomer?: (updated: any) => void;
  onMembershipChanged?: () => void;
}

export function CustomerDetailSheet({
  customerId,
  customer: customerProp,
  isOpen,
  onClose,
  onMembershipChanged,
}: CustomerDetailSheetProps) {
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  // VIP modal state
  const [vipModal, setVipModal] = useState<{
    isOpen: boolean;
    targetType: MembershipType;
  }>({ isOpen: false, targetType: "VIP" });

  // Toast state
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  useEffect(() => {
    setImgError(false);
  }, [customer?.profile?.profileImageUrl]);

  const activeId = customerId || customerProp?.id || null;

  const loadCustomer = useCallback(
    async (force = false) => {
      if (!activeId) return;

      if (force) {
        setIsRefreshing(true);
      } else {
        const cached = getCachedData<CustomerDetail>(`customer:${activeId}`);
        if (cached) {
          setCustomer(cached);
          setIsLoading(false);
        } else {
          setIsLoading(true);
        }
      }
      setError(null);

      try {
        const fresh = await fetchCustomerById(activeId, {
          forceRefresh: true,
          onFreshData: (freshData) => {
            if (freshData) {
              setCustomer(freshData);
              setIsLoading(false);
              setIsRefreshing(false);
            }
          },
        });
        if (fresh) {
          setCustomer(fresh);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Failed to load customer details.";
        if (msg.includes("404") || msg.toLowerCase().includes("not found")) {
          invalidateCache(`customer:${activeId}`);
          setCustomer(null);
          setError(msg);
        } else if (!customer) {
          setError(msg);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [activeId, customer]
  );

  useEffect(() => {
    if (isOpen && activeId) {
      loadCustomer(false);
    } else if (!isOpen) {
      setCustomer(null);
      setError(null);
    }
  }, [isOpen, activeId, loadCustomer]);

  useRealtimeSync(
    () => {
      if (isOpen && activeId) {
        loadCustomer(true);
      }
    },
    {
      enabled: isOpen && Boolean(activeId),
      events: [
        "admin.customers.updated",
        "admin.plans.updated",
        "admin.deliveries.updated",
      ],
    }
  );

  const initials = customer?.profile
    ? `${customer.profile.firstName?.[0] || ""}${customer.profile.lastName?.[0] || ""}`.toUpperCase() || "PF"
    : "PF";

  const fullName = customer?.profile
    ? `${customer.profile.firstName} ${customer.profile.lastName}`.trim()
    : null;

  const rawWhatsapp = customer?.profile?.whatsappNumber?.trim();
  const cleanWhatsappDigits = rawWhatsapp ? rawWhatsapp.replace(/\D/g, "") : "";

  const isVip = customer?.profile?.membershipType === "VIP";

  const handleVipSuccess = () => {
    const newType = vipModal.targetType;
    setToastMessage({
      text: `Customer updated to ${newType}.`,
      type: "success",
    });
    loadCustomer(true);
    onMembershipChanged?.();
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl md:max-w-2xl bg-[#FAF7EC] border-l-2 border-[#1A1A1A] p-4 sm:p-6 overflow-y-auto"
      >
        <SheetHeader className="border-b-2 border-[#1A1A1A] pb-4 mb-4 space-y-2.5 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-11">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                title={customer?.id || customerId || "CUSTOMER"}
                className="font-mono text-[11px] font-black uppercase text-[#1A1A1A] bg-[#FFD84D] px-2.5 py-0.5 rounded-[6px] border-2 border-[#1A1A1A] shadow-[1.5px_1.5px_0px_0px_#1A1A1A] truncate max-w-[160px] sm:max-w-[220px]"
              >
                {customer?.id || customerId
                  ? `ID: ${(customer?.id || customerId || "").slice(0, 8)}...`
                  : "CUSTOMER"}
              </span>
              {customer?.counts && (
                <>
                  <span className="bg-white border-2 border-[#1A1A1A] rounded-[6px] px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#1A1A1A] shadow-[1px_1px_0px_0px_#1A1A1A] shrink-0">
                    {customer.counts.addresses} ADDR
                  </span>
                  <span className="bg-[#FFD84D] border-2 border-[#1A1A1A] rounded-[6px] px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#1A1A1A] shadow-[1px_1px_0px_0px_#1A1A1A] shrink-0">
                    {customer.counts.planSelections} PLANS
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => loadCustomer(true)}
              disabled={isLoading || isRefreshing}
              title="Sync fresh customer and plan data"
              aria-label="Sync customer data"
              className="shrink-0 cursor-pointer rounded-[6px] border-2 border-[#1A1A1A] bg-white hover:bg-[#FAF7EC] px-2.5 py-1 font-mono text-[10px] font-black uppercase text-[#1A1A1A] shadow-[1px_1px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all inline-flex items-center gap-1 disabled:opacity-50"
            >
              <RotateCcw className={`h-3 w-3 stroke-[2.5] ${isRefreshing ? "animate-spin" : ""}`} />
              <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
            </button>
          </div>

          <SheetTitle className="text-lg sm:text-xl font-black uppercase tracking-tight text-[#1A1A1A]">
            <span className="flex items-center gap-2 flex-wrap">
              {isLoading ? "Loading Profile..." : fullName || "Profile Incomplete"}
              {!isLoading && isVip && (
                <span className="inline-flex items-center gap-1 bg-[#FFD84D] border-2 border-[#1A1A1A] text-[#1A1A1A] font-mono text-[10px] font-black uppercase px-2 py-0.5 rounded-[6px] shadow-[1.5px_1.5px_0px_0px_#1A1A1A]">
                  <Crown className="h-3 w-3" />
                  VIP
                </span>
              )}
            </span>
          </SheetTitle>
          <SheetDescription className="text-xs font-mono font-bold text-[#5C5647] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 stroke-[2.5] text-[#1A1A1A] shrink-0" />
              <span>{customer?.mobile || "—"}</span>
            </span>
            {customer?.createdAt && (
              <span className="font-mono text-[11px] text-[#5C5647]">
                • Registered: {customer.createdAt.split("T")[0]}
              </span>
            )}
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="space-y-4 py-8">
            <div className="flex flex-col items-center justify-center p-8 bg-white border-2 border-[#1A1A1A] rounded-[14px] shadow-[4px_4px_0px_0px_#1A1A1A]">
              <Loader2 className="h-8 w-8 animate-spin stroke-[3] text-[#1A1A1A] mb-3" />
              <p className="font-mono font-black text-xs uppercase tracking-wider text-[#1A1A1A]">
                Retrieving Customer Data...
              </p>
            </div>
            <div className="h-24 bg-[#E4DFD0] rounded-[12px] border-2 border-[#1A1A1A] animate-pulse shadow-[2px_2px_0px_0px_#1A1A1A]" />
            <div className="h-32 bg-[#E4DFD0] rounded-[12px] border-2 border-[#1A1A1A] animate-pulse shadow-[2px_2px_0px_0px_#1A1A1A]" />
          </div>
        ) : error ? (
          <div className="bg-[#FFD9D0] border-2 border-[#1A1A1A] rounded-[12px] p-4 font-mono text-xs font-bold text-[#1A1A1A] shadow-[4px_4px_0px_0px_#1A1A1A] space-y-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 stroke-[3]" />
              <span className="font-black uppercase">Failed to Load Customer</span>
            </div>
            <p className="text-[11px] leading-relaxed">{error}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (customerId) {
                  setIsLoading(true);
                  setError(null);
                  fetchCustomerById(customerId)
                    .then(setCustomer)
                    .catch((e: unknown) => setError(e instanceof Error ? e.message : "Error"))
                    .finally(() => setIsLoading(false));
                }
              }}
              className="mt-2 text-xs font-black bg-white"
            >
              Retry Fetch
            </Button>
          </div>
        ) : customer ? (
          <div className="space-y-5 py-2">
            {/* Header Avatar & Identity Banner */}
            <div className="flex items-center gap-4 bg-white border-2 border-[#1A1A1A] rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#1A1A1A]">
              {customer.profile?.profileImageUrl && !imgError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={customer.profile.profileImageUrl}
                  alt={fullName || "Customer Avatar"}
                  onError={() => setImgError(true)}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-[10px] border-2 border-[#1A1A1A] object-cover shadow-[2px_2px_0px_0px_#1A1A1A] shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-[10px] border-2 border-[#1A1A1A] bg-[#FFD84D] text-[#1A1A1A] font-black text-xl flex items-center justify-center shadow-[2px_2px_0px_0px_#1A1A1A] shrink-0 font-mono">
                  {initials}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black uppercase text-[#1A1A1A] truncate">
                    {fullName || "Profile Incomplete"}
                  </h3>
                  {isVip && (
                    <span className="inline-flex items-center gap-1 bg-[#FFD84D] border-2 border-[#1A1A1A] text-[#1A1A1A] font-mono text-[10px] font-black uppercase px-2 py-0.5 rounded-[6px] shadow-[1px_1px_0px_0px_#1A1A1A]">
                      <Crown className="h-3 w-3" />
                      VIP
                    </span>
                  )}
                  {!customer.profile && (
                    <span className="bg-[#FFD9D0] text-[#1A1A1A] text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded-[6px] border-2 border-[#1A1A1A]">
                      Incomplete
                    </span>
                  )}
                </div>

                {/* Primary Mobile */}
                <div className="text-xs font-mono font-bold text-[#1A1A1A] flex items-center gap-1.5 mt-0.5">
                  <Phone className="h-3 w-3 stroke-[2.5]" />
                  <span>{customer.mobile}</span>
                </div>

                {/* WhatsApp Contact */}
                {rawWhatsapp ? (
                  <div className="text-xs font-mono font-bold text-[#128C7E] flex items-center gap-1.5 mt-0.5">
                    <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                    <span>{rawWhatsapp}</span>
                    {cleanWhatsappDigits && (
                      <a
                        href={`https://wa.me/${cleanWhatsappDigits.length === 10 ? `91${cleanWhatsappDigits}` : cleanWhatsappDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-bold text-[#128C7E] hover:underline bg-[#E8F8EC] border border-[#25D366]/40 px-1.5 py-0.2 rounded"
                      >
                        Chat ↗
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="text-[10px] font-mono text-[#8C827A] flex items-center gap-1 mt-0.5">
                    <WhatsAppIcon className="h-3 w-3 text-stone-400 shrink-0" />
                    <span className="italic">No WhatsApp number set</span>
                  </div>
                )}

                {/* Email */}
                {customer.email && (
                  <div className="text-xs font-mono font-medium text-[#5C5647] flex items-center gap-1.5 mt-0.5 truncate">
                    <Mail className="h-3 w-3 stroke-[2.5]" />
                    <span className="truncate">{customer.email}</span>
                  </div>
                )}
              </div>
            </div>

            {/* VIP Membership Action */}
            <div className="bg-white border-2 border-[#1A1A1A] rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#1A1A1A]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 stroke-[2.5] text-[#1A1A1A]" />
                  <div>
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-[#1A1A1A]">
                      Membership
                    </h4>
                    <p className="text-[10px] font-mono font-bold text-[#5C5647] mt-0.5">
                      {isVip ? "This customer has VIP membership" : "Standard membership"}
                    </p>
                  </div>
                </div>
                {isVip ? (
                  <button
                    type="button"
                    onClick={() => setVipModal({ isOpen: true, targetType: "NORMAL" })}
                    className="h-8 px-3 rounded-[8px] border-2 border-[#1A1A1A] bg-[#E4DFD0] hover:bg-[#D5D0C3] text-[#1A1A1A] font-black uppercase text-[10px] shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ShieldMinus className="h-3.5 w-3.5" />
                    Remove VIP
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setVipModal({ isOpen: true, targetType: "VIP" })}
                    className="h-8 px-3 rounded-[8px] border-2 border-[#1A1A1A] bg-[#FFD84D] hover:bg-[#E6C23D] text-[#1A1A1A] font-black uppercase text-[10px] shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    Make VIP
                  </button>
                )}
              </div>
            </div>

            {/* Profile Summary Card */}
            <div className="bg-white border-2 border-[#1A1A1A] rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#1A1A1A] space-y-3">
              <div className="flex items-center gap-2 border-b-2 border-[#1A1A1A] pb-2">
                <User className="h-4 w-4 stroke-[2.5] text-[#1A1A1A]" />
                <h4 className="text-[11px] font-black uppercase tracking-wider text-[#1A1A1A]">
                  Profile Details
                </h4>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {/* WhatsApp Number in Profile */}
                <div>
                  <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                    WhatsApp Number
                  </span>
                  {rawWhatsapp ? (
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono font-black text-[#1A1A1A]">
                        {rawWhatsapp}
                      </span>
                      {cleanWhatsappDigits && (
                        <a
                          href={`https://wa.me/${cleanWhatsappDigits.length === 10 ? `91${cleanWhatsappDigits}` : cleanWhatsappDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-[#25D366] text-white p-1 rounded-full hover:opacity-90 inline-flex items-center justify-center shadow-[1px_1px_0px_0px_#1A1A1A]"
                          title="Open WhatsApp chat"
                        >
                          <WhatsAppIcon className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ) : (
                    <span className="font-mono text-xs text-stone-400 italic">
                      Not Specified
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                    Gender
                  </span>
                  <span className="font-mono font-black text-[#1A1A1A]">
                    {customer.profile?.gender || "Not Specified"}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                    Date of Birth
                  </span>
                  <span className="font-mono font-black text-[#1A1A1A]">
                    {customer.profile?.dateOfBirth
                      ? customer.profile.dateOfBirth.split("T")[0]
                      : "Not Specified"}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                    Email Status
                  </span>
                  {customer.emailVerified ? (
                    <span className="bg-[#B9E8B4] text-[#1A1A1A] font-mono text-[10px] font-black uppercase px-2 py-0.5 rounded-[6px] border-2 border-[#1A1A1A] inline-flex items-center gap-1 mt-0.5">
                      <CheckCircle2 className="h-3 w-3 stroke-[3]" /> Verified
                    </span>
                  ) : (
                    <span className="bg-[#FFD9D0] text-[#1A1A1A] font-mono text-[10px] font-black uppercase px-2 py-0.5 rounded-[6px] border-2 border-[#1A1A1A] inline-flex items-center gap-1 mt-0.5">
                      <XCircle className="h-3 w-3 stroke-[3]" /> Unverified
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                    Account Created
                  </span>
                  <span className="font-mono font-black text-[#1A1A1A]">
                    {customer.createdAt.split("T")[0]}
                  </span>
                </div>
              </div>
            </div>

            {/* Saved Addresses Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 stroke-[2.5] text-[#1A1A1A]" />
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-[#1A1A1A]">
                    Saved Addresses ({customer.addresses?.length || 0})
                  </h4>
                </div>
              </div>

              {!customer.addresses || customer.addresses.length === 0 ? (
                <div className="bg-white border-2 border-[#1A1A1A] rounded-[12px] p-4 text-center shadow-[3px_3px_0px_0px_#1A1A1A]">
                  <p className="text-xs font-bold text-[#5C5647] uppercase font-mono">
                    No delivery addresses registered yet.
                  </p>
                </div>
              ) : (
                customer.addresses.map((address) => (
                  <div
                    key={address.id}
                    className="bg-white border-2 border-[#1A1A1A] rounded-[12px] p-4 shadow-[3px_3px_0px_0px_#1A1A1A] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-black text-[#1A1A1A] text-xs uppercase">
                          {address.fullName || "Delivery Recipient"}
                        </div>
                        <div className="text-[11px] font-mono font-bold text-[#5C5647]">
                          {address.mobile}
                        </div>
                      </div>
                      <span className="bg-[#B9E8B4] border-2 border-[#1A1A1A] rounded-[6px] px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#1A1A1A] shadow-[1px_1px_0px_0px_#1A1A1A]">
                        {address.area} • {address.pincode}
                      </span>
                    </div>

                    <p className="text-xs font-bold text-[#1A1A1A] leading-relaxed">
                      {[
                        address.houseNumber,
                        address.buildingName,
                        address.streetName,
                        address.landmark ? `Near ${address.landmark}` : null,
                        `${address.city}, ${address.state}`,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>

                    {(address.latitude !== null && address.latitude !== undefined) && (
                      <div className="pt-1.5 border-t border-[#1A1A1A]/20 font-mono text-[10px] text-[#5C5647]">
                        GPS: {address.latitude?.toFixed(4)}, {address.longitude?.toFixed(4)}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Plans & Subscriptions Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Milk className="h-4 w-4 stroke-[2.5] text-[#1A1A1A]" />
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-[#1A1A1A]">
                    Plans & Subscriptions ({customer.plans?.length || 0})
                  </h4>
                </div>
              </div>

              {!customer.plans || customer.plans.length === 0 ? (
                <div className="bg-white border-2 border-[#1A1A1A] rounded-[12px] p-4 text-center shadow-[3px_3px_0px_0px_#1A1A1A]">
                  <p className="text-xs font-bold text-[#5C5647] uppercase font-mono">
                    No active or historical dairy subscription plans found.
                  </p>
                </div>
              ) : (
                customer.plans.map((plan) => {
                  const isActive =
                    plan.status === "CONFIRMED" || plan.status === "ACTIVE";
                  const isPaused = plan.status === "PAUSED";
                  return (
                    <div
                      key={plan.id}
                      className="bg-white border-2 border-[#1A1A1A] rounded-[12px] p-4 shadow-[3px_3px_0px_0px_#1A1A1A] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="bg-[#FFD84D] border-2 border-[#1A1A1A] rounded-[6px] font-mono font-black text-[10px] uppercase px-2 py-0.5 shadow-[1px_1px_0px_0px_#1A1A1A]">
                          {plan.planType}
                        </span>
                        <Badge
                          variant={isActive ? "mint" : isPaused ? "butter" : "terracotta"}
                          className="text-[10px]"
                        >
                          {plan.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                        <div>
                          <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                            Frequency
                          </span>
                          <span className="font-mono font-black text-[#1A1A1A]">
                            {plan.frequency}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-[#5C5647] uppercase block">
                            Daily Volume
                          </span>
                          <span className="font-mono font-black text-[#1A1A1A]">
                            {formatPlanDailyVolume(plan)}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#1A1A1A]/20 flex items-center justify-between text-[11px] font-mono text-[#5C5647]">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 stroke-[2]" />
                          <span>
                            {plan.startDate ? plan.startDate.split("T")[0] : "—"} to{" "}
                            {plan.endDate ? plan.endDate.split("T")[0] : "—"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : null}

        <SheetFooter className="pt-4 border-t-2 border-[#1A1A1A] mt-6">
          <Button
            variant="outline"
            onClick={onClose}
            className="w-full text-xs font-black uppercase h-11"
          >
            Close Profile Drawer
          </Button>
        </SheetFooter>

        {/* VIP Modal */}
        {customer && (
          <VipMembershipModal
            isOpen={vipModal.isOpen}
            onClose={() => setVipModal((prev) => ({ ...prev, isOpen: false }))}
            targetType={vipModal.targetType}
            customerIds={[customer.id]}
            customerNames={[fullName || customer.mobile]}
            onSuccess={handleVipSuccess}
          />
        )}

        {/* Toast inside sheet */}
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div
              className={`flex items-center gap-2 rounded-[10px] border-2 border-[#1A1A1A] px-4 py-2.5 font-mono text-xs font-bold shadow-[3px_3px_0px_0px_#1A1A1A] ${
                toastMessage.type === "success"
                  ? "bg-[#B9E8B4] text-[#1A1A1A]"
                  : "bg-[#FFD9D0] text-[#1A1A1A]"
              }`}
            >
              {toastMessage.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 stroke-[2.5]" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 stroke-[2.5]" />
              )}
              <span>{toastMessage.text}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="ml-2 cursor-pointer hover:opacity-70"
                aria-label="Dismiss toast"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
