import { apiClient, ApiError } from "@/lib/api-client";
import {
  PlanConfig,
  PlanType,
  ChangeRequestsApiResponse,
  ChangeRequestItem,
  RequestStatus,
  RequestType,
  PlansApiResponse,
  PlansResult,
  OrderCutoffPolicy,
  ApproveRequestResult,
  AdminSkipDeliveryPayload,
  AdminRescheduleDeliveryPayload,
  AdminDeliveryActionResult,
  WalletAlert,
} from "@/types/plan-delivery";
import {
  swrFetch,
  SwrOptions,
  getCachedData,
  setCachedData,
  invalidateCache,
} from "@/lib/cache";
import { triggerGlobalLiveSync } from "@/lib/use-realtime-sync";

/**
 * Shape placeholders for the three fixed plan types.
 *
 * Used only to keep the grid's three cards present when the server has no row
 * for a plan yet. The delivery window is deliberately null: it is operational
 * data the business configures, and a plausible-looking "06:00-08:00" here was
 * being rendered as though it were the real configured schedule.
 */
export const DEFAULT_PLANS: PlanConfig[] = [
  {
    type: "BUY_ONCE",
    isActive: true,
    actualPricePerLitre: 9500, // ₹95
    sellingPricePerLitre: 8500, // ₹85
    quantityMin: 1,
    quantityMax: 5,
    deliveryFeePaise: 0,
    deliveryStartTime: null,
    deliveryEndTime: null,
    maxUsages: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    type: "SEVEN_DAY_TRIAL",
    isActive: true,
    actualPricePerLitre: 9000, // ₹90
    sellingPricePerLitre: 7500, // ₹75
    quantityMin: 1,
    quantityMax: 3,
    deliveryFeePaise: 0,
    deliveryStartTime: null,
    deliveryEndTime: null,
    trialDurationDays: 7,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    type: "MONTHLY",
    isActive: true,
    actualPricePerLitre: 9500, // ₹95
    sellingPricePerLitre: 8000, // ₹80
    quantityMin: 1,
    quantityMax: 10,
    deliveryFeePaise: 0,
    deliveryStartTime: null,
    deliveryEndTime: null,
    dailyEnabled: true,
    alternateDaysEnabled: true,
    fixedQuantityEnabled: true,
    alternatingQuantityEnabled: true,
    frequencies: ["DAILY", "ALTERNATE_DAYS"],
    quantityModes: ["FIXED", "ALTERNATING"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function getEmptyRequestsResponse(page = 1, limit = 20): ChangeRequestsApiResponse {
  return {
    data: [],
    pagination: {
      page,
      limit,
      total: 0,
      totalPages: 1,
    },
  };
}

/** Reads the server's cut-off policy, or null when it did not send one. */
function normalizeOrderCutoff(res: unknown): OrderCutoffPolicy | null {
  if (!res || typeof res !== "object") return null;
  const cutoff = (res as Record<string, unknown>).orderCutoff;
  if (!cutoff || typeof cutoff !== "object") return null;
  const c = cutoff as Record<string, unknown>;
  if (typeof c.time !== "string" || typeof c.timezone !== "string") return null;
  return cutoff as OrderCutoffPolicy;
}

/**
 * Normalizes plans response array
 */
function normalizePlans(res: unknown): PlanConfig[] {
  let list: PlanConfig[] = [];
  if (Array.isArray(res)) {
    list = res as PlanConfig[];
  } else if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.plans)) {
      list = obj.plans as PlanConfig[];
    } else if (Array.isArray(obj.data)) {
      list = obj.data as PlanConfig[];
    }
  }

  // Keep all three cards present even when the server has no row for a plan
  // type, but flag the placeholder so the UI never presents its numbers as
  // real configuration.
  const planOrder: PlanType[] = ["BUY_ONCE", "SEVEN_DAY_TRIAL", "MONTHLY"];
  return planOrder.map((type) => {
    const found = list.find((p) => p.type === type);
    if (found) return { ...found, isConfigured: true };
    return { ...DEFAULT_PLANS.find((p) => p.type === type)!, isConfigured: false };
  });
}

/**
 * Fetch all plan configurations, plus the server's order cut-off policy.
 *
 * A failed request now rejects instead of resolving with `DEFAULT_PLANS`. The
 * old behaviour made an outage indistinguishable from real configuration: the
 * page showed ₹95/L and a 06:00-08:00 window that nobody had set. Cached data
 * from a previous successful load is still served — that is stale, not
 * invented — but with nothing cached the caller gets the error and renders a
 * retry.
 */
export async function getAllPlans(
  options?: SwrOptions<PlansResult>
): Promise<PlansResult> {
  const cacheKey = "plans:all";

  const load = async (): Promise<PlansResult> => {
    const res = await apiClient<PlansApiResponse | PlanConfig[]>("/admin/plans", {
      skipAuthRedirect: true,
    });
    return {
      plans: normalizePlans(res),
      orderCutoff: normalizeOrderCutoff(res),
    };
  };

  if (options) {
    const { cachedData, promise } = swrFetch(
      cacheKey,
      async () => {
        try {
          return await load();
        } catch (err) {
          const cached = getCachedData<PlansResult>(cacheKey);
          if (cached) return cached;
          throw err;
        }
      },
      options
    );

    if (cachedData && !options.forceRefresh) {
      return cachedData;
    }
    return await promise;
  }

  try {
    const result = await load();
    setCachedData(cacheKey, result);
    return result;
  } catch (err) {
    const cached = getCachedData<PlansResult>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

/**
 * Update plan configuration
 */
export async function updatePlanConfig(
  planType: PlanType,
  payload: Partial<PlanConfig>
): Promise<PlanConfig> {
  const res = await apiClient<PlanConfig | { data: PlanConfig; plan?: PlanConfig }>(
    `/admin/plans/${planType}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );

  let updatedItem: PlanConfig;
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (obj.plan && typeof obj.plan === "object") {
      updatedItem = obj.plan as PlanConfig;
    } else if (obj.data && typeof obj.data === "object") {
      updatedItem = obj.data as PlanConfig;
    } else {
      updatedItem = res as PlanConfig;
    }
  } else {
    updatedItem = res as PlanConfig;
  }

  invalidateCache("plans:all");
  return updatedItem;
}

/**
 * Normalizes change requests API response preserving requested page
 */
function normalizeChangeRequestsResponse(
  res: unknown,
  requestedPage = 1,
  requestedLimit = 20
): ChangeRequestsApiResponse {
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    const data = Array.isArray(obj.data)
      ? (obj.data as ChangeRequestItem[])
      : Array.isArray(obj.requests)
      ? (obj.requests as ChangeRequestItem[])
      : Array.isArray(res)
      ? (res as ChangeRequestItem[])
      : [];

    const rawPagination = obj.pagination as Record<string, unknown> | undefined;
    const pagination: ChangeRequestsApiResponse["pagination"] = {
      page:
        typeof rawPagination?.page === "number"
          ? rawPagination.page
          : requestedPage,
      limit:
        typeof rawPagination?.limit === "number"
          ? rawPagination.limit
          : requestedLimit,
      total:
        typeof rawPagination?.total === "number"
          ? rawPagination.total
          : data.length,
      totalPages:
        typeof rawPagination?.totalPages === "number"
          ? Math.max(1, rawPagination.totalPages)
          : Math.max(1, Math.ceil((data.length || 1) / requestedLimit)),
    };

    return { data, pagination };
  }

  return getEmptyRequestsResponse(requestedPage, requestedLimit);
}

export interface ChangeRequestQueryParams {
  status?: RequestStatus | "ALL";
  requestType?: RequestType | "ALL";
  page?: number;
  limit?: number;
}

/**
 * Fetch a single plan by its type
 */
export async function getPlanByType(planType: PlanType): Promise<PlanConfig> {
  const res = await apiClient<PlanConfig | { plan?: PlanConfig; data?: PlanConfig }>(
    `/admin/plans/${planType}`,
    { skipAuthRedirect: true }
  );
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (obj.plan && typeof obj.plan === "object") return obj.plan as PlanConfig;
    if (obj.data && typeof obj.data === "object") return obj.data as PlanConfig;
  }
  return res as PlanConfig;
}

/**
 * Fetch delivery change requests with filters, pagination, and SWR caching
 */
export async function fetchChangeRequests(
  params: ChangeRequestQueryParams = {},
  options?: SwrOptions<ChangeRequestsApiResponse>
): Promise<ChangeRequestsApiResponse> {
  const requestedPage = typeof params.page === "number" && params.page > 0 ? params.page : 1;
  const requestedLimit = typeof params.limit === "number" && params.limit > 0 ? params.limit : 20;

  const query = new URLSearchParams();
  if (params.status && params.status !== "ALL") query.set("status", params.status);
  if (params.requestType && params.requestType !== "ALL") {
    query.set("requestType", params.requestType);
  }
  if (params.page) query.set("page", params.page.toString());
  if (params.limit) query.set("limit", params.limit.toString());

  const cacheKey = `change-requests:${query.toString()}`;

  if (options) {
    let lastError: unknown = null;
    const { cachedData, promise } = swrFetch(
      cacheKey,
      async () => {
        try {
          const res = await apiClient<unknown>(
            `/admin/manage-delivery/requests?${query.toString()}`,
            { skipAuthRedirect: true }
          );
          return normalizeChangeRequestsResponse(res, requestedPage, requestedLimit);
        } catch (err) {
          const cached = getCachedData<ChangeRequestsApiResponse>(cacheKey);
          if (cached) return cached;
          throw err;
        }
      },
      {
        ...options,
        onError: (err) => {
          lastError = err;
          options.onError?.(err);
        },
      }
    );

    if (cachedData && !options.forceRefresh) {
      return cachedData;
    }
    const res = await promise;
    if (!res && lastError) {
      throw lastError;
    }
    return res || getCachedData<ChangeRequestsApiResponse>(cacheKey) || getEmptyRequestsResponse(requestedPage, requestedLimit);
  }

  try {
    const res = await apiClient<unknown>(
      `/admin/manage-delivery/requests?${query.toString()}`,
      { skipAuthRedirect: true }
    );
    const normalized = normalizeChangeRequestsResponse(res, requestedPage, requestedLimit);
    setCachedData(cacheKey, normalized);
    return normalized;
  } catch (err) {
    const cached = getCachedData<ChangeRequestsApiResponse>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

/**
 * Approve a delivery change request
 */
export async function approveChangeRequest(
  requestId: string
): Promise<ApproveRequestResult> {
  try {
    const res = await apiClient<ApproveRequestResult>(
      `/admin/manage-delivery/requests/${requestId}/approve`,
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    );
    invalidateCache("change-requests");
    invalidateCache("admin-subscriptions:");
    invalidateCache("customer");
    triggerGlobalLiveSync("change-request-approved");
    return res;
  } catch (err: unknown) {
    if (err instanceof ApiError && err.statusCode === 409) {
      throw new ApiError(
        "Conflict: This request has already been reviewed or status was updated.",
        409,
        err.data
      );
    }
    throw err;
  }
}

/**
 * Reject a delivery change request with an admin note
 */
export async function rejectChangeRequest(
  requestId: string,
  note: string
): Promise<{ success: boolean; message: string }> {
  if (!note || !note.trim()) {
    throw new ApiError("Rejection note is required.", 400);
  }

  try {
    const res = await apiClient<{ success: boolean; message: string }>(
      `/admin/manage-delivery/requests/${requestId}/reject`,
      {
        method: "POST",
        body: JSON.stringify({ note: note.trim() }),
      }
    );
    invalidateCache("change-requests");
    invalidateCache("admin-subscriptions:");
    invalidateCache("customer");
    triggerGlobalLiveSync("change-request-rejected");
    return res;
  } catch (err: unknown) {
    if (err instanceof ApiError && err.statusCode === 409) {
      throw new ApiError(
        "Conflict: This request has already been reviewed or status was updated.",
        409,
        err.data
      );
    }
    throw err;
  }
}

/**
 * Fetch detailed change request by ID
 */
export async function fetchChangeRequestDetail(
  requestId: string
): Promise<ChangeRequestItem> {
  const res = await apiClient<ChangeRequestItem | { data: ChangeRequestItem; request?: ChangeRequestItem }>(
    `/admin/manage-delivery/requests/${requestId}`,
    { skipAuthRedirect: true }
  );
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (obj.request && typeof obj.request === "object") return obj.request as ChangeRequestItem;
    if (obj.data && typeof obj.data === "object") return obj.data as ChangeRequestItem;
  }
  return res as ChangeRequestItem;
}

export const getChangeRequests = fetchChangeRequests;

import type { CustomerSubscriptionItem, CustomerSubscriptionsApiResponse } from "@/types/plan-delivery";

function normalizeSubscriptionsResponse(
  res: unknown,
  requestedPage = 1,
  requestedLimit = 20
): CustomerSubscriptionsApiResponse {
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    const data = Array.isArray(obj.data)
      ? (obj.data as CustomerSubscriptionItem[])
      : Array.isArray(obj.subscriptions)
      ? (obj.subscriptions as CustomerSubscriptionItem[])
      : Array.isArray(res)
      ? (res as CustomerSubscriptionItem[])
      : [];

    const rawPagination = obj.pagination as Record<string, unknown> | undefined;
    const pagination = {
      page:
        typeof rawPagination?.page === "number"
          ? rawPagination.page
          : requestedPage,
      limit:
        typeof rawPagination?.limit === "number"
          ? rawPagination.limit
          : requestedLimit,
      total:
        typeof rawPagination?.total === "number"
          ? rawPagination.total
          : data.length,
      totalPages:
        typeof rawPagination?.totalPages === "number"
          ? Math.max(1, rawPagination.totalPages)
          : Math.max(1, Math.ceil((data.length || 1) / requestedLimit)),
    };

    return { data, pagination };
  }

  return {
    data: [],
    pagination: {
      page: requestedPage,
      limit: requestedLimit,
      total: 0,
      totalPages: 1,
    },
  };
}

export async function fetchAdminSubscriptions(
  params: {
    page?: number;
    limit?: number;
    status?: string;
    planType?: string;
    search?: string;
  } = {},
  options?: SwrOptions<CustomerSubscriptionsApiResponse>
): Promise<CustomerSubscriptionsApiResponse> {
  const requestedPage = typeof params.page === "number" && params.page > 0 ? params.page : 1;
  const requestedLimit = typeof params.limit === "number" && params.limit > 0 ? params.limit : 20;

  const query = new URLSearchParams();
  if (params.page) query.set("page", params.page.toString());
  if (params.limit) query.set("limit", params.limit.toString());
  if (params.status && params.status !== "ALL") query.set("status", params.status);
  if (params.planType && params.planType !== "ALL") query.set("planType", params.planType);
  if (params.search) query.set("search", params.search);

  const endpoint = `/admin/plans/subscriptions?${query.toString()}`;
  const cacheKey = `admin-subscriptions:${query.toString()}`;

  if (options) {
    let lastError: unknown = null;
    const { cachedData, promise } = swrFetch(
      cacheKey,
      async () => {
        try {
          const res = await apiClient<unknown>(endpoint, {
            skipAuthRedirect: true,
          });
          return normalizeSubscriptionsResponse(res, requestedPage, requestedLimit);
        } catch (err) {
          const cached = getCachedData<CustomerSubscriptionsApiResponse>(cacheKey);
          if (cached) return cached;
          throw err;
        }
      },
      {
        ...options,
        onError: (err) => {
          lastError = err;
          options.onError?.(err);
        },
      }
    );

    if (cachedData && !options.forceRefresh) {
      return cachedData;
    }
    const res = await promise;
    if (!res && lastError) {
      throw lastError;
    }
    return res || getCachedData<CustomerSubscriptionsApiResponse>(cacheKey) || normalizeSubscriptionsResponse(null, requestedPage, requestedLimit);
  }

  try {
    const res = await apiClient<unknown>(endpoint, {
      skipAuthRedirect: true,
    });
    const normalized = normalizeSubscriptionsResponse(res, requestedPage, requestedLimit);
    setCachedData(cacheKey, normalized);
    return normalized;
  } catch (err) {
    const cached = getCachedData<CustomerSubscriptionsApiResponse>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

/**
 * Admin approves a subscription plan and sets the first delivery date
 */
export async function approveSubscription(
  subscriptionId: string,
  payload: { firstDeliveryDate: string; note?: string }
): Promise<{ success: boolean; message: string; subscriptionId: string; startDate: string; endDate: string }> {
  const res = await apiClient<{
    success: boolean;
    message: string;
    subscriptionId: string;
    startDate: string;
    endDate: string;
  }>(`/admin/plans/subscriptions/${subscriptionId}/approve`, {
    method: "POST",
    body: JSON.stringify({
      firstDeliveryDate: payload.firstDeliveryDate,
      note: payload.note?.trim() || undefined,
    }),
  });

  invalidateCache("admin-subscriptions:");
  invalidateCache("plans:");
  invalidateCache("customer");
  triggerGlobalLiveSync("subscription-approved");
  return res;
}


/**
 * Admin skips a delivery for a customer (immediate, cancels linked order)
 */
export async function adminSkipDelivery(
  customerId: string,
  payload: AdminSkipDeliveryPayload
): Promise<AdminDeliveryActionResult> {
  if (!payload.note || !payload.note.trim()) {
    throw new ApiError("A reason is required when an admin skips a delivery.", 400);
  }

  const res = await apiClient<AdminDeliveryActionResult>(
    `/admin/manage-delivery/customers/${customerId}/skip`,
    {
      method: "POST",
      body: JSON.stringify({
        deliveryDate: payload.deliveryDate,
        note: payload.note.trim(),
      }),
    }
  );

  invalidateCache("change-requests");
  invalidateCache("admin-subscriptions:");
  invalidateCache("customer");
  invalidateCache("orders");
  triggerGlobalLiveSync("delivery-skipped");
  return res;
}

/**
 * Admin reschedules a delivery for a customer (immediate, moves delivery date and order)
 */
export async function adminRescheduleDelivery(
  customerId: string,
  payload: AdminRescheduleDeliveryPayload
): Promise<AdminDeliveryActionResult> {
  if (!payload.note || !payload.note.trim()) {
    throw new ApiError("A reason is required when an admin reschedules a delivery.", 400);
  }
  if (!payload.fromDate || !payload.toDate) {
    throw new ApiError("Both current date and new date are required.", 400);
  }
  if (payload.fromDate === payload.toDate) {
    throw new ApiError("The new date must be different from the current date.", 400);
  }

  const res = await apiClient<AdminDeliveryActionResult>(
    `/admin/manage-delivery/customers/${customerId}/reschedule`,
    {
      method: "POST",
      body: JSON.stringify({
        fromDate: payload.fromDate,
        toDate: payload.toDate,
        note: payload.note.trim(),
      }),
    }
  );

  invalidateCache("change-requests");
  invalidateCache("admin-subscriptions:");
  invalidateCache("customer");
  invalidateCache("orders");
  triggerGlobalLiveSync("delivery-rescheduled");
  return res;
}

/**
 * Fetch customer deliveries and active plan for admin management
 */
export async function fetchCustomerDeliveries(
  customerId: string
): Promise<{
  activePlan?: {
    selectionId?: string;
    endDate?: string | null;
    startDate?: string | null;
  } | null;
  deliveries: Array<{
    id: string;
    deliveryDate: string;
    quantityLitres: number;
    status: string;
    rescheduledFrom?: string | null;
  }>;
}> {
  return apiClient(`/admin/manage-delivery/customers/${customerId}/deliveries`);
}

/** Monthly customers whose wallet cannot cover their next delivery. */
export async function fetchWalletAlerts(): Promise<WalletAlert[]> {
  const res = await apiClient<{ data: WalletAlert[] }>(
    "/admin/plans/subscriptions/wallet-alerts"
  );
  return res.data;
}

/** Keep delivering for 2–3 days; the charges are collected on the next recharge. */
export async function approveCreditDays(
  subscriptionId: string,
  days: 2 | 3
): Promise<{ creditApprovedUntil: string }> {
  return apiClient(`/admin/plans/subscriptions/${subscriptionId}/approve-credit`, {
    method: "POST",
    body: JSON.stringify({ days }),
  });
}

/** Turns automatic monthly renewal on or off. */
export async function setAutoRenew(
  subscriptionId: string,
  autoRenew: boolean
): Promise<{ autoRenew: boolean; renewed: boolean }> {
  const res = await apiClient<{ autoRenew: boolean; renewed: boolean }>(
    `/admin/plans/subscriptions/${subscriptionId}/auto-renew`,
    { method: "PATCH", body: JSON.stringify({ autoRenew }) }
  );
  invalidateCache("admin-subscriptions:");
  return res;
}
