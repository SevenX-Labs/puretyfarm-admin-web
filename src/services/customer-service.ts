import { apiClient } from "@/lib/api-client";
import { CustomersApiResponse, CustomerDetail, CustomerListItem, MembershipType, MembershipUpdateResponse, BulkMembershipUpdateResponse } from "@/types/customer";
import { swrFetch, SwrOptions, getCachedData, setCachedData } from "@/lib/cache";

function getEmptyCustomersResponse(page = 1, limit = 20): CustomersApiResponse {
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

function normalizeCustomersResponse(
  res: unknown,
  requestedPage = 1,
  requestedLimit = 20
): CustomersApiResponse {
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    const data = Array.isArray(obj.data)
      ? (obj.data as CustomerListItem[])
      : Array.isArray(obj.customers)
      ? (obj.customers as CustomerListItem[])
      : Array.isArray(res)
      ? (res as CustomerListItem[])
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

  return getEmptyCustomersResponse(requestedPage, requestedLimit);
}

export async function fetchCustomers(
  params: {
    page?: number;
    limit?: number;
    search?: string;
    membershipType?: MembershipType;
  },
  options?: SwrOptions<CustomersApiResponse>
): Promise<CustomersApiResponse> {
  const requestedPage = typeof params.page === "number" && params.page > 0 ? params.page : 1;
  const requestedLimit = typeof params.limit === "number" && params.limit > 0 ? params.limit : 20;

  const query = new URLSearchParams();
  if (params.page) query.set("page", params.page.toString());
  if (params.limit) query.set("limit", params.limit.toString());
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.membershipType) query.set("membershipType", params.membershipType);

  const cacheKey = `customers:${query.toString()}`;

  if (options) {
    const { cachedData, promise } = swrFetch(
      cacheKey,
      async () => {
        try {
          const res = await apiClient<unknown>(`/admin/customers?${query.toString()}`, {
            skipAuthRedirect: true,
          });
          return normalizeCustomersResponse(res, requestedPage, requestedLimit);
        } catch {
          const cached = getCachedData<CustomersApiResponse>(cacheKey);
          return cached || getEmptyCustomersResponse(requestedPage, requestedLimit);
        }
      },
      options
    );
    if (cachedData && !options.forceRefresh) {
      return cachedData;
    }
    const res = await promise;
    return res || getCachedData<CustomersApiResponse>(cacheKey) || getEmptyCustomersResponse(requestedPage, requestedLimit);
  }

  try {
    const res = await apiClient<unknown>(`/admin/customers?${query.toString()}`, {
      skipAuthRedirect: true,
    });
    const normalized = normalizeCustomersResponse(res, requestedPage, requestedLimit);
    setCachedData(cacheKey, normalized);
    return normalized;
  } catch {
    const cached = getCachedData<CustomersApiResponse>(cacheKey);
    return cached || getEmptyCustomersResponse(requestedPage, requestedLimit);
  }
}

export async function fetchCustomerById(
  id: string,
  options?: SwrOptions<CustomerDetail>
): Promise<CustomerDetail> {
  const cacheKey = `customer:${id}`;

  if (options) {
    const { cachedData, promise } = swrFetch(
      cacheKey,
      async () => {
        try {
          return await apiClient<CustomerDetail>(`/admin/customers/${id}`, {
            skipAuthRedirect: true,
          });
        } catch (err) {
          const cached = getCachedData<CustomerDetail>(cacheKey);
          if (cached) return cached;
          throw err;
        }
      },
      options
    );
    if (cachedData && !options.forceRefresh) {
      return cachedData;
    }
    const res = await promise;
    return res || (getCachedData<CustomerDetail>(cacheKey) as CustomerDetail);
  }

  try {
    return await apiClient<CustomerDetail>(`/admin/customers/${id}`, {
      skipAuthRedirect: true,
    });
  } catch (err) {
    const cached = getCachedData<CustomerDetail>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

export async function updateCustomerMembership(
  customerId: string,
  membershipType: MembershipType
): Promise<MembershipUpdateResponse> {
  return apiClient.patch<MembershipUpdateResponse>(
    `/admin/customers/${customerId}/membership`,
    { membershipType }
  );
}

export async function bulkUpdateMembership(
  customerIds: string[],
  membershipType: MembershipType
): Promise<BulkMembershipUpdateResponse> {
  return apiClient.patch<BulkMembershipUpdateResponse>(
    `/admin/customers/bulk/membership`,
    { customerIds, membershipType }
  );
}

export interface AdminOnboardCustomerPayload {
  mobile: string;
  firstName: string;
  lastName: string;
  whatsappNumber?: string;
  email?: string;
  gender?: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth?: string;
  membershipType?: MembershipType;
  address?: {
    houseNumber: string;
    buildingName?: string;
    streetName?: string;
    landmark?: string;
    stateId: string;
    cityId: string;
    areaId: string;
    pincode?: string;
  };
  initialWalletCreditPaise?: number;
  walletRemark?: string;
  plan?: {
    planType: "BUY_ONCE" | "SEVEN_DAY_TRIAL" | "MONTHLY" | "VIP";
    vipPlanId?: string;
    frequency?: "DAILY" | "ALTERNATE_DAYS";
    quantityMode?: "FIXED" | "ALTERNATING";
    quantity?: number;
    quantityA?: number;
    quantityB?: number;
    paymentMethod: "WALLET" | "CASH";
    firstDeliveryDate?: string;
    autoApprove?: boolean;
    approvalNote?: string;
    creditVipCashback?: boolean;
  };
}

export interface AdminOnboardCustomerResponse {
  success: boolean;
  message: string;
  warnings: string[];
  customer: {
    id: string;
    mobile: string;
    email: string | null;
    name: string;
    membershipType: MembershipType;
  };
}

export async function onboardCustomer(
  payload: AdminOnboardCustomerPayload
): Promise<AdminOnboardCustomerResponse> {
  return apiClient<AdminOnboardCustomerResponse>("/admin/customers/onboard", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
