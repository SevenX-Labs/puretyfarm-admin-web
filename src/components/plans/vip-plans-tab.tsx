"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Crown,
  Plus,
  Edit2,
  CheckCircle2,
  Loader2,
  Wallet,
  AlertTriangle,
  Power,
} from "lucide-react";
import {
  VipMembershipPlan,
  CustomerVipEnrollment,
  fetchAdminVipPlans,
  createVipPlan,
  updateVipPlan,
  fetchVipEnrollments,
  creditVipCashback,
} from "@/services/vip-plan-service";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const DEFAULT_BENEFITS_TEXT = [
  "Flat cashback credited to wallet",
  "Exclusive VIP discounts on all other products",
  "Custom daily milk schedule (same as Monthly)",
].join("\n");

function formatINR(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function VipPlansTab({
  onNotice,
}: {
  onNotice?: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [plans, setPlans] = useState<VipMembershipPlan[]>([]);
  const [enrollments, setEnrollments] = useState<CustomerVipEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<VipMembershipPlan | null>(null);
  const [name, setName] = useState("");
  const [topupRupees, setTopupRupees] = useState("20000");
  const [cashbackRupees, setCashbackRupees] = useState("2000");
  const [benefitsText, setBenefitsText] = useState(DEFAULT_BENEFITS_TEXT);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [creditingId, setCreditingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plansRes, enrollmentsRes] = await Promise.all([
        fetchAdminVipPlans(),
        fetchVipEnrollments(),
      ]);
      setPlans(plansRes);
      setEnrollments(enrollmentsRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load VIP plans."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openAddModal = () => {
    setEditingPlan(null);
    setName("VIP Membership Plan — ₹20,000");
    setTopupRupees("20000");
    setCashbackRupees("2000");
    setBenefitsText(DEFAULT_BENEFITS_TEXT);
    setIsActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (plan: VipMembershipPlan) => {
    setEditingPlan(plan);
    setName(plan.name);
    setTopupRupees(String(Math.round(plan.topupAmountPaise / 100)));
    setCashbackRupees(String(Math.round(plan.cashbackPaise / 100)));
    setBenefitsText((plan.benefits || []).join("\n") || DEFAULT_BENEFITS_TEXT);
    setIsActive(plan.isActive);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const topupVal = Number(topupRupees);
    const cashbackVal = Number(cashbackRupees);
    if (!name.trim()) {
      setFormError("Please enter a plan name.");
      return;
    }
    if (!Number.isFinite(topupVal) || topupVal < 1) {
      setFormError("Top-up amount must be at least ₹1.");
      return;
    }
    if (!Number.isFinite(cashbackVal) || cashbackVal < 0) {
      setFormError("Cashback cannot be negative.");
      return;
    }

    const benefits = benefitsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: name.trim(),
        topupAmountPaise: Math.round(topupVal * 100),
        cashbackPaise: Math.round(cashbackVal * 100),
        benefits,
        isActive,
      };
      if (editingPlan) {
        await updateVipPlan(editingPlan.id, payload);
        onNotice?.("VIP Membership Plan updated!", "success");
      } else {
        await createVipPlan(payload);
        onNotice?.("New VIP Membership Plan added!", "success");
      }
      setIsModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save VIP plan."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan: VipMembershipPlan) => {
    try {
      await updateVipPlan(plan.id, { isActive: !plan.isActive });
      onNotice?.(
        `VIP Plan ${!plan.isActive ? "activated" : "deactivated"}.`,
        "success"
      );
      await loadAll();
    } catch (err) {
      onNotice?.(
        err instanceof Error ? err.message : "Failed to update VIP plan.",
        "error"
      );
    }
  };

  const handleCreditCashback = async (enrollment: CustomerVipEnrollment) => {
    setCreditingId(enrollment.id);
    try {
      const res = await creditVipCashback(enrollment.id);
      onNotice?.(res.message || "Cashback credited & VIP activated!", "success");
      await loadAll();
    } catch (err) {
      onNotice?.(
        err instanceof Error ? err.message : "Failed to credit cashback.",
        "error"
      );
    } finally {
      setCreditingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Add New VIP Plan Button */}
      <div className="bg-white border-2 border-black rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#000000] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black uppercase tracking-tight flex items-center gap-2">
            <Crown className="h-5 w-5 text-[#1A1A1A] fill-[#FFDF58]" />
            <span>VIP Membership Plans (4th Plan)</span>
          </h2>
          <p className="text-xs font-bold text-[#5C5647] mt-0.5">
            Set custom top-up amount &amp; flat cashback. Customer milk schedule works identically to Monthly (daily qty, alternate days, pause, skip, reschedule).
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="shrink-0 bg-[#FFDF58] hover:bg-[#FFD84D] text-[#1A1A1A] border-2 border-black rounded-[10px] px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-[3px_3px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4 stroke-[3]" />
          <span>Add New VIP Plan</span>
        </button>
      </div>

      {error && (
        <div className="border-2 border-black bg-[#FFD9D0] rounded-[12px] p-3 text-xs font-black flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Plans Grid */}
      {loading ? (
        <div className="border-2 border-black bg-white rounded-[14px] p-10 flex items-center justify-center gap-2 text-xs font-black uppercase">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading VIP plans...</span>
        </div>
      ) : plans.length === 0 ? (
        <div className="border-2 border-black bg-white rounded-[14px] p-10 text-center shadow-[4px_4px_0px_0px_#000000] space-y-3">
          <Crown className="h-8 w-8 mx-auto text-[#1A1A1A] fill-[#FFDF58]" />
          <div className="text-sm font-black uppercase">No VIP Plans Created Yet</div>
          <p className="text-xs font-bold text-[#5C5647]">
            Click &ldquo;Add New VIP Plan&rdquo; above to create your ₹20,000 / ₹25,000 VIP Membership plan with flat wallet cashback.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="border-2 border-black bg-white rounded-[14px] p-4 shadow-[4px_4px_0px_0px_#000000] flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block border border-black rounded px-2 py-0.5 font-mono text-[10px] font-black uppercase ${
                        plan.isActive ? "bg-[#B8F2C6]" : "bg-[#E5E7EB]"
                      }`}
                    >
                      {plan.isActive ? "Active" : "Inactive"}
                    </span>
                    <h3 className="text-sm font-black uppercase mt-1.5">
                      {plan.name}
                    </h3>
                  </div>
                  <Crown className="h-5 w-5 shrink-0 fill-[#FFDF58]" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-[8px] border-2 border-black bg-[#FAF7EC] p-2.5">
                    <div className="text-[10px] font-mono font-bold uppercase text-[#5C5647]">
                      VIP Top-Up
                    </div>
                    <div className="text-lg font-black">
                      {formatINR(plan.topupAmountPaise)}
                    </div>
                  </div>
                  <div className="rounded-[8px] border-2 border-black bg-[#B8F2C6] p-2.5">
                    <div className="text-[10px] font-mono font-bold uppercase text-[#1A1A1A]">
                      Cashback
                    </div>
                    <div className="text-lg font-black">
                      {formatINR(plan.cashbackPaise)}
                    </div>
                  </div>
                </div>

                <ul className="space-y-1 text-xs font-bold text-[#5C5647]">
                  {(plan.benefits || []).map((b, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-700" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div className="text-[11px] font-mono font-bold text-[#5C5647]">
                  Enrollments: {plan._count?.enrollments ?? 0}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(plan)}
                  className="flex-1 bg-white hover:bg-[#FAF7EC] border-2 border-black rounded-[8px] py-2 text-xs font-black uppercase inline-flex items-center justify-center gap-1 cursor-pointer shadow-[2px_2px_0px_0px_#000000]"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleActive(plan)}
                  className="bg-[#FAF7EC] hover:bg-[#FFDF58] border-2 border-black rounded-[8px] px-3 py-2 text-xs font-black uppercase inline-flex items-center justify-center gap-1 cursor-pointer shadow-[2px_2px_0px_0px_#000000]"
                  title={plan.isActive ? "Deactivate plan" : "Activate plan"}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{plan.isActive ? "Hide" : "Show"}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Enrollments Table */}
      <div className="border-2 border-black bg-white rounded-[14px] shadow-[4px_4px_0px_0px_#000000] overflow-hidden">
        <div className="px-4 py-3 border-b-2 border-black bg-[#FAF7EC] flex items-center justify-between">
          <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <Wallet className="h-4 w-4 stroke-[2.5]" />
            <span>VIP Enrollments &amp; Manual Cashback Credit</span>
          </h3>
          <span className="font-mono text-xs font-black">
            {enrollments.length} total
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#FAF7EC]/60 border-b-2 border-black font-mono uppercase text-[10px]">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">VIP Plan</th>
                <th className="py-3 px-4">Milk Schedule</th>
                <th className="py-3 px-4 text-right">Top-Up</th>
                <th className="py-3 px-4 text-right">Cashback</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-black/10">
              {enrollments.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center font-bold text-[#5C5647]"
                  >
                    No customer VIP enrollments yet.
                  </td>
                </tr>
              ) : (
                enrollments.map((en) => {
                  const fullName = en.user.customerProfile
                    ? `${en.user.customerProfile.firstName} ${en.user.customerProfile.lastName}`.trim()
                    : en.user.mobile;
                  const sel = en.planSelection;
                  const qtyLabel = sel
                    ? sel.quantityMode === "ALTERNATING"
                      ? `${sel.quantityA ?? 1}L / ${sel.quantityB ?? 1}L (${sel.frequency || "DAILY"})`
                      : `${sel.quantity ?? 1}L (${sel.frequency || "DAILY"})`
                    : "—";
                  return (
                    <tr key={en.id} className="hover:bg-[#FAF7EC]/50">
                      <td className="py-3 px-4">
                        <div className="font-black uppercase">{fullName}</div>
                        <div className="font-mono text-[11px] text-[#5C5647]">
                          {en.user.mobile}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold">{en.vipPlan.name}</td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        {qtyLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black">
                        {formatINR(en.topupAmountPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                        {formatINR(en.cashbackPaise)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {en.cashbackCredited ? (
                          <span className="inline-flex items-center gap-1 rounded-[6px] border border-black bg-[#B8F2C6] px-2.5 py-1 text-[10px] font-black uppercase">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Credited &amp; VIP</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={creditingId === en.id}
                            onClick={() => void handleCreditCashback(en)}
                            className="inline-flex items-center gap-1 rounded-[8px] border-2 border-black bg-[#FFDF58] hover:bg-[#FFD84D] disabled:opacity-50 px-3 py-1.5 text-[10px] font-black uppercase shadow-[2px_2px_0px_0px_#000000] cursor-pointer"
                          >
                            {creditingId === en.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Crown className="h-3 w-3" />
                            )}
                            <span>Credit Cashback &amp; Activate</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit VIP Plan Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="border-[3px] border-black bg-white shadow-[6px_6px_0px_0px_#000000] sm:max-w-lg w-full p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase flex items-center gap-2">
              <Crown className="h-5 w-5 fill-[#FFDF58]" />
              <span>{editingPlan ? "Edit VIP Plan" : "Add New VIP Plan"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs font-bold text-[#5C5647]">
              Configure the fixed VIP top-up amount and flat wallet cashback. Customer milk schedule works just like Monthly.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 mt-2">
            {formError && (
              <div className="rounded-[8px] border-2 border-black bg-[#FFD9D0] p-2.5 text-xs font-black">
                {formError}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-black uppercase block">Plan Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. VIP Membership Plan — ₹20,000"
                className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-bold focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-black uppercase block">
                  VIP Top-Up Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  value={topupRupees}
                  onChange={(e) => setTopupRupees(e.target.value)}
                  required
                  className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-black uppercase block">
                  Flat Cashback (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={cashbackRupees}
                  onChange={(e) => setCashbackRupees(e.target.value)}
                  required
                  className="w-full rounded-[8px] border-2 border-black bg-white px-3 py-2 text-xs font-mono font-bold focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-black uppercase block">
                Benefits (one bullet point per line)
              </label>
              <textarea
                rows={4}
                value={benefitsText}
                onChange={(e) => setBenefitsText(e.target.value)}
                className="w-full rounded-[8px] border-2 border-black bg-white p-2.5 text-xs font-bold focus:outline-none"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-black uppercase cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-black"
              />
              <span>Visible to customers (Active)</span>
            </label>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-[8px] border-2 border-black bg-[#FFDF58] hover:bg-[#FFD84D] py-2.5 text-xs font-black uppercase shadow-[3px_3px_0px_0px_#000000] cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{editingPlan ? "Save Changes" : "Create VIP Plan"}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-[8px] border-2 border-black bg-white px-4 py-2.5 text-xs font-black uppercase shadow-[2px_2px_0px_0px_#000000] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
