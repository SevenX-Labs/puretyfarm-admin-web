import { apiClient } from "@/lib/api-client";
import { swrFetch, SwrOptions } from "@/lib/cache";
import {
  AdminReportsOverviewResponse,
  CustomerCalendarResponse,
  ReportStatusFilter,
} from "@/types/reports";

export interface AdminReportsQueryParams {
  from?: string;
  to?: string;
  status?: ReportStatusFilter;
  areaId?: string;
  search?: string;
}

function unwrapPayload(res: unknown): AdminReportsOverviewResponse {
  const obj = (res && typeof res === "object" ? res : {}) as Record<
    string,
    unknown
  >;
  const root =
    obj.data && typeof obj.data === "object"
      ? (obj.data as AdminReportsOverviewResponse)
      : (obj as unknown as AdminReportsOverviewResponse);
  return root;
}

export async function fetchReportsOverview(
  params: AdminReportsQueryParams,
  options?: SwrOptions<AdminReportsOverviewResponse>
): Promise<AdminReportsOverviewResponse> {
  const query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.status && params.status !== "ALL") query.set("status", params.status);
  if (params.areaId) query.set("areaId", params.areaId);
  if (params.search?.trim()) query.set("search", params.search.trim());

  const endpoint = query.toString()
    ? `/admin/reports/overview?${query.toString()}`
    : "/admin/reports/overview";

  const cacheKey = `reports:overview:${query.toString() || "default"}`;

  if (options) {
    const { cachedData, promise } = swrFetch(
      cacheKey,
      async () => {
        const res = await apiClient<unknown>(endpoint);
        return unwrapPayload(res);
      },
      options
    );
    if (cachedData) return cachedData;
    return promise;
  }

  const res = await apiClient<unknown>(endpoint);
  return unwrapPayload(res);
}

export async function fetchCustomerCalendar(params: {
  customerId: string;
  month: string;
}): Promise<CustomerCalendarResponse> {
  const query = new URLSearchParams({
    customerId: params.customerId,
    month: params.month,
  });
  const res = await apiClient<unknown>(
    `/admin/reports/customer-calendar?${query.toString()}`
  );
  const obj = (res && typeof res === "object" ? res : {}) as Record<
    string,
    unknown
  >;
  return (
    obj.data && typeof obj.data === "object"
      ? obj.data
      : obj
  ) as CustomerCalendarResponse;
}
