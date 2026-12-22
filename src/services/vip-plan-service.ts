import { apiClient } from "@/lib/api-client";

export interface VipMembershipPlan {
  id: string;
  name: string;
  topupAmountPaise: number;
  cashbackPaise: number;
  benefits: string[];
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  _count?: { enrollments: number };
}

export interface CustomerVipEnrollment {
  id: string;
  userId: string;
  vipPlanId: string;
  planSelectionId: string | null;
  topupAmountPaise: number;
  cashbackPaise: number;
  status: string;
  cashbackCredited: boolean;
  cashbackCreditedAt: string | null;
  adminNote: string | null;
  createdAt: string;
  vipPlan: {
    id: string;
    name: string;
    topupAmountPaise: number;
    cashbackPaise: number;
  };
  user: {
    id: string;
    mobile: string;
    customerProfile?: {
      firstName: string;
      lastName: string;
      membershipType: "NORMAL" | "VIP";
    } | null;
  };
  planSelection?: {
    id: string;
    planType: string;
    status: string;
    frequency: string | null;
    quantityMode: string | null;
    quantity: number | null;
    quantityA: number | null;
    quantityB: number | null;
    startDate: string | null;
    endDate: string | null;
  } | null;
}

export async function fetchAdminVipPlans(): Promise<VipMembershipPlan[]> {
  const res = await apiClient<{ plans: VipMembershipPlan[] }>("/admin/vip-plans");
  return res?.plans || [];
}

export async function createVipPlan(payload: {
  name: string;
  topupAmountPaise: number;
  cashbackPaise: number;
  benefits: string[];
  isActive: boolean;
}): Promise<VipMembershipPlan> {
  const res = await apiClient<{ plan: VipMembershipPlan }>("/admin/vip-plans", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.plan;
}

export async function updateVipPlan(
  id: string,
  payload: Partial<{
    name: string;
    topupAmountPaise: number;
    cashbackPaise: number;
    benefits: string[];
    isActive: boolean;
  }>
): Promise<VipMembershipPlan> {
  const res = await apiClient<{ plan: VipMembershipPlan }>(`/admin/vip-plans/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return res.plan;
}

export async function deleteVipPlan(id: string): Promise<void> {
  await apiClient(`/admin/vip-plans/${id}`, { method: "DELETE" });
}

export async function fetchVipEnrollments(): Promise<CustomerVipEnrollment[]> {
  const res = await apiClient<{ enrollments: CustomerVipEnrollment[] }>(
    "/admin/vip-plans/enrollments"
  );
  return res?.enrollments || [];
}

export async function creditVipCashback(
  enrollmentId: string,
  note?: string
): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(
    `/admin/vip-plans/enrollments/${enrollmentId}/credit-cashback`,
    {
      method: "POST",
      body: JSON.stringify({ note: note?.trim() || undefined }),
    }
  );
}
