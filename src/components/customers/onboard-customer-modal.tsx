"use client";

import React, { useEffect, useState } from "react";
import {
  UserPlus,
  MapPin,
  Wallet,
  Milk,
  Loader2,
  AlertTriangle,
  Crown,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  getStates,
  getCitiesByState,
  getAreasByCity,
} from "@/services/location-service";
import {
  fetchAdminVipPlans,
  VipMembershipPlan,
} from "@/services/vip-plan-service";
import {
  onboardCustomer,
  AdminOnboardCustomerPayload,
} from "@/services/customer-service";
import { StateItem, CityItem, AreaItem } from "@/types/location";
import { MembershipType } from "@/types/customer";

interface OnboardCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string, hasWarnings?: boolean) => void;
}

function getTomorrowIST(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

export function OnboardCustomerModal({
  isOpen,
  onClose,
  onSuccess,
}: OnboardCustomerModalProps) {
  // 1. Account & Profile
  const [mobile, setMobile] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">("OTHER");
  const [membershipType, setMembershipType] = useState<MembershipType>("NORMAL");

  // 2. Delivery Address
  const [includeAddress, setIncludeAddress] = useState(true);
  const [states, setStates] = useState<StateItem[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [areas, setAreas] = useState<AreaItem[]>([]);
  const [stateId, setStateId] = useState("");
  const [cityId, setCityId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [houseNumber, setHouseNumber] = useState("");
  const [buildingName, setBuildingName] = useState("");
  const [streetName, setStreetName] = useState("");
  const [landmark, setLandmark] = useState("");
  const [pincode, setPincode] = useState("");

  // 3. Initial Wallet Fund
  const [walletRupees, setWalletRupees] = useState("");
  const [walletRemark, setWalletRemark] = useState("Opening balance (admin onboarding)");

  // 4. Plan Assignment
  const [includePlan, setIncludePlan] = useState(true);
  const [planType, setPlanType] = useState<
    "MONTHLY" | "SEVEN_DAY_TRIAL" | "BUY_ONCE" | "VIP"
  >("MONTHLY");
  const [vipPlans, setVipPlans] = useState<VipMembershipPlan[]>([]);
  const [vipPlanId, setVipPlanId] = useState("");
  const [frequency, setFrequency] = useState<"DAILY" | "ALTERNATE_DAYS">("DAILY");
  const [quantityMode, setQuantityMode] = useState<"FIXED" | "ALTERNATING">("FIXED");
  const [quantity, setQuantity] = useState("1");
  const [quantityA, setQuantityA] = useState("1");
  const [quantityB, setQuantityB] = useState("2");
  const [paymentMethod, setPaymentMethod] = useState<"WALLET" | "CASH">("WALLET");
  const [firstDeliveryDate, setFirstDeliveryDate] = useState(() => getTomorrowIST());
  const [autoApprove, setAutoApprove] = useState(true);
  const [creditVipCashback, setCreditVipCashback] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load states & active VIP plans when opened
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getStates()
      .then((list) => {
        if (cancelled) return;
        setStates(list);
        if (list.length > 0 && !stateId) {
          setStateId(list[0].id);
        }
      })
      .catch(() => {});
    fetchAdminVipPlans()
      .then((list) => {
        if (cancelled) return;
        const active = list.filter((p) => p.isActive);
        setVipPlans(active);
        if (active.length > 0 && !vipPlanId) {
          setVipPlanId(active[0].id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, stateId, vipPlanId]);

  useEffect(() => {
    if (!stateId) return;
    let cancelled = false;
    getCitiesByState(stateId)
      .then((list) => {
        if (cancelled) return;
        setCities(list);
        setCityId(list[0]?.id || "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [stateId]);

  useEffect(() => {
    if (!cityId) return;
    let cancelled = false;
    getAreasByCity(cityId)
      .then((list) => {
        if (cancelled) return;
        setAreas(list);
        setAreaId(list[0]?.id || "");
        if (list[0]?.pincode) setPincode(list[0].pincode);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cityId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanDigits = mobile.replace(/\D/g, "");
    if (cleanDigits.length < 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      setError("First name and last name are required.");
      return;
    }
    if (includeAddress && (!stateId || !cityId || !areaId || !houseNumber.trim())) {
      setError("Please select State, City, Area and enter House/Flat No.");
      return;
    }
    if (includePlan && planType === "VIP" && !vipPlanId) {
      setError("Please create an active VIP plan first or select another plan type.");
      return;
    }

    const walletNum = Number(walletRupees);
    const initialWalletCreditPaise =
      walletRupees.trim() && Number.isFinite(walletNum) && walletNum > 0
        ? Math.round(walletNum * 100)
        : undefined;

    const payload: AdminOnboardCustomerPayload = {
      mobile: cleanDigits.slice(-10),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      whatsappNumber: whatsappNumber.trim() || undefined,
      email: email.trim() || undefined,
      gender,
      membershipType: planType === "VIP" && includePlan ? "VIP" : membershipType,
      initialWalletCreditPaise,
      walletRemark: initialWalletCreditPaise ? walletRemark.trim() : undefined,
      address: includeAddress
        ? {
            houseNumber: houseNumber.trim(),
            buildingName: buildingName.trim() || undefined,
            streetName: streetName.trim() || undefined,
            landmark: landmark.trim() || undefined,
            stateId,
            cityId,
            areaId,
            pincode: pincode.trim() || undefined,
          }
        : undefined,
      plan: includePlan
        ? {
            planType,
            vipPlanId: planType === "VIP" ? vipPlanId : undefined,
            frequency:
              planType === "MONTHLY" || planType === "VIP"
                ? frequency
                : undefined,
            quantityMode:
              planType === "MONTHLY" || planType === "VIP"
                ? quantityMode
                : undefined,
            quantity:
              quantityMode === "FIXED" ||
              planType === "BUY_ONCE" ||
              planType === "SEVEN_DAY_TRIAL"
                ? Math.max(1, Number(quantity) || 1)
                : undefined,
            quantityA:
              (planType === "MONTHLY" || planType === "VIP") &&
              quantityMode === "ALTERNATING"
                ? Math.max(1, Number(quantityA) || 1)
                : undefined,
            quantityB:
              (planType === "MONTHLY" || planType === "VIP") &&
              quantityMode === "ALTERNATING"
                ? Math.max(1, Number(quantityB) || 1)
                : undefined,
            paymentMethod,
            firstDeliveryDate: autoApprove ? firstDeliveryDate : undefined,
            autoApprove,
            creditVipCashback:
              planType === "VIP" ? creditVipCashback : undefined,
          }
        : undefined,
    };

    setSubmitting(true);
    try {
      const res = await onboardCustomer(payload);
      onSuccess(res.message, (res.warnings?.length ?? 0) > 0);
      setMobile("");
      setFirstName("");
      setLastName("");
      setWhatsappNumber("");
      setEmail("");
      setHouseNumber("");
      setBuildingName("");
      setStreetName("");
      setLandmark("");
      setWalletRupees("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to onboard customer."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !submitting && onClose()}>
      <DialogContent className="border-[3px] border-black bg-[#FAF7EC] shadow-[6px_6px_0px_0px_#000000] sm:max-w-2xl w-full p-5 max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-black uppercase flex items-center gap-2">
            <UserPlus className="h-5 w-5 stroke-[2.5]" />
            <span>Create &amp; Onboard Customer</span>
          </DialogTitle>
          <DialogDescription className="text-xs font-bold text-[#5C5647]">
            Create account, delivery address, wallet fund &amp; subscription plan in one step. Customer logs in with OTP and lands directly in their account.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {error && (
            <div className="flex items-start gap-2 rounded-[8px] border-2 border-black bg-[#FFD9D0] p-3 text-xs font-black">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Account & Profile */}
          <div className="rounded-[12px] border-2 border-black bg-white p-4 space-y-3 shadow-[2px_2px_0px_0px_#000000]">
            <div className="text-xs font-black uppercase tracking-wider">
              1. Customer Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="tel"
                required
                placeholder="Mobile Number (10 digits) *"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-mono font-bold"
              />
              <input
                type="tel"
                placeholder="WhatsApp Number (optional)"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-mono font-bold"
              />
              <input
                type="text"
                required
                placeholder="First Name *"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
              />
              <input
                type="text"
                required
                placeholder="Last Name *"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
              />
              <input
                type="email"
                placeholder="Email (optional)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={gender}
                  onChange={(e) =>
                    setGender(e.target.value as "MALE" | "FEMALE" | "OTHER")
                  }
                  className="rounded-[8px] border-2 border-black px-2 py-2 text-xs font-bold bg-white"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
                <select
                  value={membershipType}
                  onChange={(e) => setMembershipType(e.target.value as MembershipType)}
                  className="rounded-[8px] border-2 border-black px-2 py-2 text-xs font-bold bg-white"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>
            </div>
          </div>

          {/* 2. Delivery Address */}
          <div className="rounded-[12px] border-2 border-black bg-white p-4 space-y-3 shadow-[2px_2px_0px_0px_#000000]">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                2. Delivery Address
              </span>
              <input
                type="checkbox"
                checked={includeAddress}
                onChange={(e) => setIncludeAddress(e.target.checked)}
                className="h-4 w-4 accent-black"
              />
            </label>
            {includeAddress && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={stateId}
                  onChange={(e) => setStateId(e.target.value)}
                  className="rounded-[8px] border-2 border-black px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {states.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <select
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  className="rounded-[8px] border-2 border-black px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={areaId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setAreaId(id);
                    const found = areas.find((a) => a.id === id);
                    if (found?.pincode) setPincode(found.pincode);
                  }}
                  className="rounded-[8px] border-2 border-black px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="House / Flat No. *"
                  value={houseNumber}
                  onChange={(e) => setHouseNumber(e.target.value)}
                  className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
                />
                <input
                  type="text"
                  placeholder="Building / Society"
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
                />
                <input
                  type="text"
                  placeholder="Street / Landmark"
                  value={streetName}
                  onChange={(e) => setStreetName(e.target.value)}
                  className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
                />
              </div>
            )}
          </div>

          {/* 3. Initial Wallet Fund */}
          <div className="rounded-[12px] border-2 border-black bg-white p-4 space-y-3 shadow-[2px_2px_0px_0px_#000000]">
            <div className="text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5" />
              3. Initial Wallet Fund (Optional)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="number"
                min={0}
                placeholder="Amount in ₹ (e.g. 2000 or 20000)"
                value={walletRupees}
                onChange={(e) => setWalletRupees(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-mono font-bold"
              />
              <input
                type="text"
                placeholder="Remark / Payment note"
                value={walletRemark}
                onChange={(e) => setWalletRemark(e.target.value)}
                className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          {/* 4. Subscription Plan */}
          <div className="rounded-[12px] border-2 border-black bg-white p-4 space-y-3 shadow-[2px_2px_0px_0px_#000000]">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                <Milk className="h-3.5 w-3.5" />
                4. Assign Subscription Plan
              </span>
              <input
                type="checkbox"
                checked={includePlan}
                onChange={(e) => setIncludePlan(e.target.checked)}
                className="h-4 w-4 accent-black"
              />
            </label>

            {includePlan && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["MONTHLY", "SEVEN_DAY_TRIAL", "BUY_ONCE", "VIP"] as const).map(
                    (pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setPlanType(pt)}
                        className={`rounded-[8px] border-2 border-black py-2 px-2 text-[11px] font-black uppercase cursor-pointer inline-flex items-center justify-center gap-1 ${
                          planType === pt ? "bg-[#FFDF58]" : "bg-[#FAF7EC]"
                        }`}
                      >
                        {pt === "VIP" && <Crown className="h-3 w-3" />}
                        <span>{pt === "SEVEN_DAY_TRIAL" ? "7-Day Trial" : pt.replace("_", " ")}</span>
                      </button>
                    )
                  )}
                </div>

                {planType === "VIP" && (
                  <div className="space-y-2">
                    <select
                      value={vipPlanId}
                      onChange={(e) => setVipPlanId(e.target.value)}
                      className="w-full rounded-[8px] border-2 border-black px-3 py-2 text-xs font-bold bg-white"
                    >
                      {vipPlans.length === 0 ? (
                        <option value="">No active VIP plans — create one in Plans → VIP</option>
                      ) : (
                        vipPlans.map((vp) => (
                          <option key={vp.id} value={vp.id}>
                            {vp.name} (₹{vp.topupAmountPaise / 100} + ₹{vp.cashbackPaise / 100} cashback)
                          </option>
                        ))
                      )}
                    </select>
                    <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={creditVipCashback}
                        onChange={(e) => setCreditVipCashback(e.target.checked)}
                        className="h-4 w-4 accent-black"
                      />
                      <span>Credit VIP cashback to wallet immediately</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(planType === "MONTHLY" || planType === "VIP") && (
                    <>
                      <select
                        value={frequency}
                        onChange={(e) =>
                          setFrequency(e.target.value as "DAILY" | "ALTERNATE_DAYS")
                        }
                        className="rounded-[8px] border-2 border-black px-2.5 py-2 text-xs font-bold bg-white"
                      >
                        <option value="DAILY">Daily</option>
                        <option value="ALTERNATE_DAYS">Alternate Days</option>
                      </select>
                      <select
                        value={quantityMode}
                        onChange={(e) =>
                          setQuantityMode(e.target.value as "FIXED" | "ALTERNATING")
                        }
                        className="rounded-[8px] border-2 border-black px-2.5 py-2 text-xs font-bold bg-white"
                      >
                        <option value="FIXED">Fixed Qty</option>
                        <option value="ALTERNATING">Alternating (A/B)</option>
                      </select>
                    </>
                  )}
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as "WALLET" | "CASH")
                    }
                    className="rounded-[8px] border-2 border-black px-2.5 py-2 text-xs font-bold bg-white"
                  >
                    <option value="WALLET">Wallet (Per Delivery)</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>

                {quantityMode === "ALTERNATING" &&
                (planType === "MONTHLY" || planType === "VIP") ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      min={1}
                      placeholder="Day A Litres"
                      value={quantityA}
                      onChange={(e) => setQuantityA(e.target.value)}
                      className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-mono font-bold"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Day B Litres"
                      value={quantityB}
                      onChange={(e) => setQuantityB(e.target.value)}
                      className="rounded-[8px] border-2 border-black px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                ) : (
                  <input
                    type="number"
                    min={1}
                    placeholder="Daily Quantity (Litres)"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full sm:w-48 rounded-[8px] border-2 border-black px-3 py-2 text-xs font-mono font-bold"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-black uppercase cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoApprove}
                      onChange={(e) => setAutoApprove(e.target.checked)}
                      className="h-4 w-4 accent-black"
                    />
                    <span>Auto-approve &amp; generate deliveries now</span>
                  </label>
                  {autoApprove && (
                    <input
                      type="date"
                      value={firstDeliveryDate}
                      onChange={(e) => setFirstDeliveryDate(e.target.value)}
                      className="rounded-[8px] border-2 border-black px-3 py-1.5 text-xs font-mono font-bold"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-[10px] border-2 border-black bg-[#FFDF58] hover:bg-[#FFD84D] py-3 text-xs font-black uppercase shadow-[3px_3px_0px_0px_#000000] cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Create &amp; Onboard Customer</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border-2 border-black bg-white px-5 py-3 text-xs font-black uppercase shadow-[2px_2px_0px_0px_#000000] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
