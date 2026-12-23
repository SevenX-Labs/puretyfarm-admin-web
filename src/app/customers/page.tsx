"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { CustomerListItem, CustomerPaginationMeta, CustomerProfile, CustomersApiResponse, MembershipType } from "@/types/customer";
import { fetchCustomers } from "@/services/customer-service";
import { clampPageAfterSuccess } from "@/lib/pagination";
import { CustomerDetailSheet } from "@/components/customers/customer-detail-sheet";
import { VipMembershipModal } from "@/components/customers/vip-membership-modal";
import { OnboardCustomerModal } from "@/components/customers/onboard-customer-modal";
import { getCachedData, invalidateCache } from "@/lib/cache";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  Search,
  RotateCcw,
  ArrowRight,
  AlertCircle,
  Mail,
  Phone,
  CheckCircle2,
  Users,
  MapPin,
  Calendar,
  Filter,
  Crown,
  ShieldMinus,
  UserPlus,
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

function VipBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 bg-[#FFD84D] border-2 border-[#1A1A1A] text-[#1A1A1A] font-mono text-[9px] font-black uppercase px-1.5 py-0.5 rounded-[5px] shadow-[1px_1px_0px_0px_#1A1A1A] ${className}`}
    >
      <Crown className="h-2.5 w-2.5" />
      VIP
    </span>
  );
}

function CustomerAvatarItem({
  profile,
  mobile,
}: {
  profile: CustomerProfile | null;
  mobile: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [profile?.profileImageUrl]);

  const initials = profile
    ? `${profile.firstName?.[0] || ""}${profile.lastName?.[0] || ""}`.toUpperCase() || "PF"
    : mobile.slice(-2);

  if (profile?.profileImageUrl && !imgError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profile.profileImageUrl}
        alt={profile.firstName || "Customer"}
        onError={() => setImgError(true)}
        referrerPolicy="no-referrer"
        className="w-9 h-9 border-2 border-[#1A1A1A] rounded-[8px] object-cover shadow-[2px_2px_0px_0px_#1A1A1A] shrink-0"
      />
    );
  }

  return (
    <div className="w-9 h-9 border-2 border-[#1A1A1A] bg-[#FFD84D] text-[#1A1A1A] font-black text-xs flex items-center justify-center rounded-[8px] shadow-[2px_2px_0px_0px_#1A1A1A] shrink-0 font-mono">
      {initials}
    </div>
  );
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [pagination, setPagination] = useState<CustomerPaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [membershipFilter, setMembershipFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Detail drawer state
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isOnboardOpen, setIsOnboardOpen] = useState(false);

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // VIP modal state
  const [vipModal, setVipModal] = useState<{
    isOpen: boolean;
    targetType: MembershipType;
    customerIds: string[];
    customerNames: string[];
  }>({ isOpen: false, targetType: "VIP", customerIds: [], customerNames: [] });

  // Toast state
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: "success" | "warning" | "error";
  } | null>(null);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Client-side filter matching
  const filteredCustomers = useMemo(() => {
    return customers.filter((customer) => {
      if (filterStatus === "COMPLETE") return Boolean(customer.profile);
      if (filterStatus === "INCOMPLETE") return !customer.profile;
      if (filterStatus === "HAS_PLANS") return (customer.counts?.planSelections ?? 0) > 0;
      if (filterStatus === "HAS_ADDRESS") return (customer.counts?.addresses ?? 0) > 0;
      if (filterStatus === "VERIFIED") return customer.emailVerified;
      return true;
    });
  }, [customers, filterStatus]);

  // Debounce search input by 400ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== search.trim()) {
          setPage(1);
        }
        return search.trim();
      });
    }, 400);

    return () => clearTimeout(handler);
  }, [search]);

  // Clear selections when page/filters change
  useEffect(() => {
    setSelectedIds(new Set());
  }, [page, debouncedSearch, filterStatus, membershipFilter]);

  const loadCustomers = useCallback(
    async (pageOrForce?: number | boolean, forceRefresh = false) => {
      const targetPage = typeof pageOrForce === "number" ? pageOrForce : page;
      const isForce = typeof pageOrForce === "boolean" ? pageOrForce : forceRefresh;
      setError(null);

      if (isForce) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      // Instant 0ms cache read
      const query = new URLSearchParams();
      if (targetPage) query.set("page", targetPage.toString());
      if (limit) query.set("limit", limit.toString());
      if (debouncedSearch?.trim()) query.set("search", debouncedSearch.trim());
      if (membershipFilter !== "ALL") query.set("membershipType", membershipFilter);

      const cacheKey = `customers:${query.toString()}`;
      const cached = getCachedData<CustomersApiResponse>(cacheKey);

      if (cached && !isForce) {
        setCustomers(cached.data || []);
        setPagination(
          cached.pagination || {
            page: targetPage,
            limit,
            total: cached.data?.length || 0,
            totalPages: Math.max(1, Math.ceil((cached.data?.length || 0) / limit)),
          }
        );
        setIsLoading(false);
      }

      // Fetch fresh data in the background and update UI silently
      try {
        const response = await fetchCustomers(
          {
            page: targetPage,
            limit,
            search: debouncedSearch,
            membershipType: membershipFilter !== "ALL" ? (membershipFilter as MembershipType) : undefined,
          },
          {
            forceRefresh: isForce,
            onFreshData: (fresh) => {
              if (fresh && fresh.data) {
                setCustomers(fresh.data);
                if (fresh.pagination) {
                  setPagination(fresh.pagination);
                  setPage((cur) => clampPageAfterSuccess(cur, fresh.pagination.totalPages));
                }
              }
              setIsLoading(false);
            },
          }
        );

        if (response && response.data) {
          setCustomers(response.data);
          if (response.pagination) {
            setPagination(response.pagination);
            setPage((cur) => clampPageAfterSuccess(cur, response.pagination.totalPages));
          }
        }
      } catch (err: unknown) {
        if (!cached) {
          const msg =
            err instanceof Error ? err.message : "Failed to load customers from API.";
          setError(msg);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [page, limit, debouncedSearch, membershipFilter]
  );

  useEffect(() => {
    loadCustomers(page, false);
  }, [loadCustomers, page]);

  useRealtimeSync(() => {
    if (!isLoading) {
      loadCustomers(page, true);
    }
  }, { intervalMs: 30000, events: ["admin.customers.updated", "admin.wallets.updated", "admin.plans.updated"] });

  const handleOpenDetail = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setIsDetailOpen(true);
  };

  const handleClearSearch = () => {
    setSearch("");
    setDebouncedSearch("");
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setFilterStatus("ALL");
    setMembershipFilter("ALL");
    setPage(1);
  };

  const hasActiveFilter = Boolean(debouncedSearch || filterStatus !== "ALL" || membershipFilter !== "ALL");

  // Selection handlers
  const isAllSelected = filteredCustomers.length > 0 && filteredCustomers.every((c) => selectedIds.has(c.id));
  const isSomeSelected = filteredCustomers.some((c) => selectedIds.has(c.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCustomers.map((c) => c.id)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectedCustomers = filteredCustomers.filter((c) => selectedIds.has(c.id));

  const openBulkVipModal = (targetType: MembershipType) => {
    const ids = selectedCustomers.map((c) => c.id);
    const names = selectedCustomers.map((c) =>
      c.profile
        ? `${c.profile.firstName || ""} ${c.profile.lastName || ""}`.trim() || c.mobile
        : c.mobile
    );
    setVipModal({ isOpen: true, targetType, customerIds: ids, customerNames: names });
  };

  const handleVipSuccess = (result: { updatedCount: number; failedIds: string[] }) => {
    const targetLabel = vipModal.targetType === "VIP" ? "VIP" : "Normal";

    if (result.failedIds.length > 0) {
      setToastMessage({
        text: `${result.updatedCount} customer${result.updatedCount === 1 ? "" : "s"} updated to ${targetLabel}. ${result.failedIds.length} could not be updated.`,
        type: "warning",
      });
    } else {
      setToastMessage({
        text: `${result.updatedCount} customer${result.updatedCount === 1 ? "" : "s"} updated to ${targetLabel}.`,
        type: "success",
      });
    }

    setSelectedIds(new Set());
    loadCustomers(true);
  };

  return (
    <div className="space-y-6">
      {/* Consolidated Header & Control Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border-2 border-[#1A1A1A] rounded-[14px] p-4 sm:p-5 shadow-[5px_5px_0px_0px_#1A1A1A]">
        {/* Title and stats pill */}
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <h1 className="text-lg sm:text-2xl font-black uppercase tracking-tight text-[#1A1A1A]">
            Customer Directory
          </h1>
          <span className="bg-[#B9E8B4] border-2 border-[#1A1A1A] font-mono text-[11px] font-black uppercase px-2.5 py-0.5 rounded-[6px] shadow-[1.5px_1.5px_0px_0px_#1A1A1A] whitespace-nowrap inline-flex items-center shrink-0">
            {isLoading ? "..." : `${pagination.total} Registered`}
          </span>
        </div>

        {/* Integrated Search, Filter, & Refresh */}
        <div className="flex w-full min-w-0 flex-col gap-2.5 sm:flex-row sm:flex-nowrap lg:w-auto">
          {/* Search Bar */}
          <div className="relative w-full min-w-0 sm:w-72 sm:flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#1A1A1A] stroke-[2.5]" />
            <input
              type="text"
              placeholder="Search by name, phone, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-11 pl-10 pr-8 border-2 border-[#1A1A1A] bg-white font-mono text-xs text-[#1A1A1A] placeholder:text-[#5C5647]/60 rounded-[10px] shadow-[2px_2px_0px_0px_#1A1A1A] focus:outline-none focus:ring-2 focus:ring-[#FFD84D] transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear customer search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5C5647] hover:text-[#1A1A1A] font-bold text-xs cursor-pointer"
                title="Clear"
              >
                ✕
              </button>
            )}
          </div>

          {/* Profile Filter Dropdown */}
          <div className="flex h-11 w-full min-w-0 items-center gap-1.5 border-2 border-[#1A1A1A] bg-white px-3 rounded-[10px] shadow-[2px_2px_0px_0px_#1A1A1A] sm:w-auto">
            <Filter className="h-4 w-4 text-[#1A1A1A] stroke-[2.5] shrink-0" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              aria-label="Filter customer profiles"
              className="min-w-0 flex-1 bg-transparent font-mono font-bold text-xs text-[#1A1A1A] outline-none cursor-pointer pr-1 sm:flex-none"
            >
              <option value="ALL">All Profiles</option>
              <option value="COMPLETE">Complete Profile</option>
              <option value="INCOMPLETE">Incomplete Profile</option>
              <option value="HAS_PLANS">With Active Plans</option>
              <option value="HAS_ADDRESS">With Saved Addresses</option>
              <option value="VERIFIED">Verified Email</option>
            </select>
          </div>

          {/* Membership Filter Dropdown */}
          <div className="flex h-11 w-full min-w-0 items-center gap-1.5 border-2 border-[#1A1A1A] bg-white px-3 rounded-[10px] shadow-[2px_2px_0px_0px_#1A1A1A] sm:w-auto">
            <Crown className="h-4 w-4 text-[#1A1A1A] stroke-[2.5] shrink-0" />
            <select
              value={membershipFilter}
              onChange={(e) => {
                setMembershipFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by membership type"
              className="min-w-0 flex-1 bg-transparent font-mono font-bold text-xs text-[#1A1A1A] outline-none cursor-pointer pr-1 sm:flex-none"
            >
              <option value="ALL">All Members</option>
              <option value="VIP">VIP Only</option>
              <option value="NORMAL">Normal Only</option>
            </select>
          </div>

          {/* Onboard Customer Button */}
          <button
            type="button"
            onClick={() => setIsOnboardOpen(true)}
            className="flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-[10px] border-2 border-[#1A1A1A] bg-[#B8F2C6] px-4 text-xs font-black uppercase text-[#1A1A1A] shadow-[3px_3px_0px_0px_#1A1A1A] transition-all hover:translate-x-[1px] hover:translate-y-[1px] hover:bg-[#9BE9AF] hover:shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none sm:w-auto cursor-pointer"
          >
            <UserPlus className="h-4 w-4 stroke-[2.5]" />
            <span>Onboard Customer</span>
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => loadCustomers(true)}
            disabled={isLoading}
            aria-label="Refresh customer list"
            className="flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-[10px] border-2 border-[#1A1A1A] bg-[#FFD84D] px-4 text-xs font-black uppercase text-[#1A1A1A] shadow-[3px_3px_0px_0px_#1A1A1A] transition-all hover:translate-x-[1px] hover:translate-y-[1px] hover:bg-[#E6C23D] hover:shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-50 sm:w-auto"
          >
            <RotateCcw className={`h-4 w-4 stroke-[2.5] ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Active Filter Tags */}
      {hasActiveFilter && (
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#1A1A1A] px-1 flex-wrap">
          <span>Active:</span>
          {debouncedSearch && (
            <span className="bg-[#FFD84D] border-2 border-[#1A1A1A] rounded-[6px] px-2 py-0.5 inline-flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_0px_#1A1A1A]">
              &quot;{debouncedSearch}&quot;
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear active search tag"
                className="hover:font-black text-[#1A1A1A] ml-1 text-xs cursor-pointer"
              >
                ✕
              </button>
            </span>
          )}
          {filterStatus !== "ALL" && (
            <span className="bg-[#B9E8B4] border-2 border-[#1A1A1A] rounded-[6px] px-2 py-0.5 inline-flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_0px_#1A1A1A]">
              Filter: {filterStatus.replace("_", " ")}
              <button
                type="button"
                onClick={() => setFilterStatus("ALL")}
                aria-label="Clear active filter tag"
                className="hover:font-black text-[#1A1A1A] ml-1 text-xs cursor-pointer"
              >
                ✕
              </button>
            </span>
          )}
          {membershipFilter !== "ALL" && (
            <span className="bg-[#FFD84D] border-2 border-[#1A1A1A] rounded-[6px] px-2 py-0.5 inline-flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_0px_#1A1A1A]">
              <Crown className="h-3 w-3" />
              {membershipFilter}
              <button
                type="button"
                onClick={() => {
                  setMembershipFilter("ALL");
                  setPage(1);
                }}
                aria-label="Clear membership filter tag"
                className="hover:font-black text-[#1A1A1A] ml-1 text-xs cursor-pointer"
              >
                ✕
              </button>
            </span>
          )}
        </div>
      )}

      {/* Error / Session Expired Alert */}
      {error && (
        <ErrorState
          error={error}
          onRetry={() => loadCustomers(true)}
        />
      )}

      {/* Streamlined Customer Data Table */}
      <div className="border-2 border-[#1A1A1A] bg-white rounded-[14px] shadow-[5px_5px_0px_0px_#1A1A1A] overflow-hidden">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm border-collapse" aria-busy={isLoading}>
            <thead className="bg-[#FAF7EC] text-[#1A1A1A] uppercase font-mono text-[11px] font-black tracking-wider border-b-2 border-[#1A1A1A]">
              <tr>
                <th className="py-3.5 px-3 border-r-2 border-[#1A1A1A] w-10">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = isSomeSelected && !isAllSelected;
                    }}
                    onChange={toggleSelectAll}
                    disabled={isLoading || filteredCustomers.length === 0}
                    aria-label="Select all customers on this page"
                    className="h-4 w-4 rounded border-2 border-[#1A1A1A] accent-[#FFD84D] cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4 border-r-2 border-[#1A1A1A]">Customer</th>
                <th className="py-3.5 px-4 border-r-2 border-[#1A1A1A]">Contact</th>
                <th className="py-3.5 px-4 border-r-2 border-[#1A1A1A]">Profile</th>
                <th className="py-3.5 px-4 border-r-2 border-[#1A1A1A]">Addresses</th>
                <th className="py-3.5 px-4 border-r-2 border-[#1A1A1A]">Active Plans</th>
                <th className="py-3.5 px-4 border-r-2 border-[#1A1A1A]">Registered</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#1A1A1A] bg-white">
              {isLoading ? (
                <TableSkeleton columns={8} rows={6} />
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-0">
                    <EmptyState
                      icon={<Users className="h-6 w-6 stroke-[2.5]" />}
                      title="No customers found"
                      description={
                        hasActiveFilter
                          ? "No customer accounts match your active search or filter criteria."
                          : "No registered customers found in Raipur database."
                      }
                      isFiltered={hasActiveFilter}
                      onClearFilters={handleClearFilters}
                    />
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => {
                  const fullName = customer.profile
                    ? `${customer.profile.firstName || ""} ${customer.profile.lastName || ""}`.trim()
                    : "No Profile Set";

                  const registeredDate = customer.createdAt
                    ? new Date(customer.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "—";

                  const isVip = customer.profile?.membershipType === "VIP";
                  const isSelected = selectedIds.has(customer.id);

                  return (
                    <tr
                      key={customer.id}
                      onClick={() => handleOpenDetail(customer.id)}
                      className={`hover:bg-[#FAF7EC]/80 transition-colors cursor-pointer group ${
                        isSelected ? "bg-[#FFD84D]/10" : ""
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 border-r-2 border-[#1A1A1A]">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            toggleSelect(customer.id);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${fullName}`}
                          className="h-4 w-4 rounded border-2 border-[#1A1A1A] accent-[#FFD84D] cursor-pointer"
                        />
                      </td>

                      {/* Customer Identity */}
                      <td className="py-3 px-4 border-r-2 border-[#1A1A1A]">
                        <div className="flex items-center gap-3">
                          <CustomerAvatarItem
                            profile={customer.profile}
                            mobile={customer.mobile}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-[#1A1A1A] text-xs uppercase truncate group-hover:text-black">
                                {fullName}
                              </span>
                              {isVip && <VipBadge />}
                            </div>
                            <div className="font-mono text-[10px] text-[#5C5647] truncate">
                              ID: {customer.id.slice(0, 8)}...
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact Info */}
                      <td className="py-3 px-4 border-r-2 border-[#1A1A1A]">
                        <div className="space-y-0.5 font-mono text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-[#1A1A1A]">
                            <Phone className="h-3 w-3 text-[#5C5647] shrink-0" />
                            <span>{customer.mobile}</span>
                          </div>
                          {customer.profile?.whatsappNumber && (
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#128C7E]">
                              <WhatsAppIcon className="h-3 w-3 text-[#25D366] shrink-0" />
                              <span>{customer.profile.whatsappNumber}</span>
                            </div>
                          )}
                          {customer.email ? (
                            <div className="flex items-center gap-1.5 text-[11px] text-[#5C5647] truncate max-w-[200px]">
                              <Mail className="h-3 w-3 shrink-0" />
                              <span className="truncate">{customer.email}</span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-stone-400 italic">No email linked</div>
                          )}
                        </div>
                      </td>

                      {/* Profile Completeness */}
                      <td className="py-3 px-4 border-r-2 border-[#1A1A1A]">
                        {customer.profile ? (
                          <span className="inline-flex items-center gap-1 bg-[#B9E8B4] border-2 border-[#1A1A1A] text-[#1A1A1A] font-mono text-[10px] font-black uppercase px-2 py-0.5 rounded-[6px] shadow-[1px_1px_0px_0px_#1A1A1A]">
                            <CheckCircle2 className="h-3 w-3" />
                            Complete
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-[#E4DFD0] border-2 border-[#1A1A1A] text-[#1A1A1A] font-mono text-[10px] font-black uppercase px-2 py-0.5 rounded-[6px]">
                            Incomplete
                          </span>
                        )}
                      </td>

                      {/* Addresses Count */}
                      <td className="py-3 px-4 border-r-2 border-[#1A1A1A]">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#1A1A1A]">
                          <MapPin className="h-3.5 w-3.5 text-[#5C5647] shrink-0" />
                          <span>{customer.counts?.addresses || 0} saved</span>
                        </div>
                      </td>

                      {/* Active Subscriptions Count */}
                      <td className="py-3 px-4 border-r-2 border-[#1A1A1A]">
                        {(customer.counts?.planSelections ?? 0) > 0 ? (
                          <span className="bg-[#FFD84D] border-2 border-[#1A1A1A] text-[#1A1A1A] font-mono text-xs font-black px-2 py-0.5 rounded-[6px] shadow-[1px_1px_0px_0px_#1A1A1A] inline-block">
                            {customer.counts?.planSelections} Active
                          </span>
                        ) : (
                          <span className="text-stone-400 font-mono text-xs">0 active</span>
                        )}
                      </td>

                      {/* Registration Date */}
                      <td className="py-3 px-4 border-r-2 border-[#1A1A1A] font-mono text-xs text-[#5C5647] whitespace-nowrap">
                        {registeredDate}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(customer.id);
                          }}
                          aria-label={`View full record for ${fullName}`}
                          className="h-8 px-3 bg-[#FAF7EC] group-hover:bg-[#FFD84D] text-[#1A1A1A] font-black uppercase text-[11px] border-2 border-[#1A1A1A] rounded-[8px] shadow-[2px_2px_0px_0px_#1A1A1A] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_#1A1A1A] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all inline-flex items-center gap-1.5 cursor-pointer select-none"
                        >
                          <span>View Record</span>
                          <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-3 p-3 md:hidden" aria-busy={isLoading}>
          {isLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="animate-pulse space-y-3 rounded-[12px] border-2 border-[#1A1A1A] bg-white p-3 shadow-[2px_2px_0px_0px_#1A1A1A]"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 rounded-[8px] bg-[#E4DFD0]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-2/3 rounded bg-[#E4DFD0]" />
                    <div className="h-2.5 w-1/3 rounded bg-[#E4DFD0]" />
                  </div>
                </div>
                <div className="h-10 rounded-[8px] bg-[#FAF7EC]" />
              </div>
            ))
          ) : filteredCustomers.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6 stroke-[2.5]" />}
              title="No customers found"
              description={
                hasActiveFilter
                  ? "No customer accounts match your active search or filter criteria."
                  : "No registered customers found in Raipur database."
              }
              isFiltered={hasActiveFilter}
              onClearFilters={handleClearFilters}
            />
          ) : (
            filteredCustomers.map((customer) => {
              const fullName = customer.profile
                ? `${customer.profile.firstName || ""} ${customer.profile.lastName || ""}`.trim()
                : "No Profile Set";
              const registeredDate = customer.createdAt
                ? new Date(customer.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "—";
              const isVip = customer.profile?.membershipType === "VIP";
              const isSelected = selectedIds.has(customer.id);

              return (
                <div
                  key={customer.id}
                  className={`w-full space-y-3 rounded-[12px] border-2 border-[#1A1A1A] bg-white p-3 text-left shadow-[2.5px_2.5px_0px_0px_#1A1A1A] transition-colors ${
                    isSelected ? "ring-2 ring-[#FFD84D]" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(customer.id)}
                      aria-label={`Select ${fullName}`}
                      className="h-4 w-4 shrink-0 rounded border-2 border-[#1A1A1A] accent-[#FFD84D] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(customer.id)}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <CustomerAvatarItem
                        profile={customer.profile}
                        mobile={customer.mobile}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold uppercase text-[#1A1A1A]">
                            {fullName}
                          </span>
                          {isVip && <VipBadge />}
                        </div>
                        <div className="truncate font-mono text-[10px] text-[#5C5647]">
                          ID: {customer.id.slice(0, 8)}...
                        </div>
                      </div>
                    </button>
                    {customer.profile ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border-2 border-[#1A1A1A] bg-[#B9E8B4] px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-[#1A1A1A]">
                        <CheckCircle2 className="h-3 w-3" />
                        Complete
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-[6px] border-2 border-[#1A1A1A] bg-[#E4DFD0] px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-[#1A1A1A]">
                        Incomplete
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenDetail(customer.id)}
                    className="w-full text-left"
                  >
                    <div className="space-y-1 border-t border-[#1A1A1A]/15 pt-2 font-mono text-xs">
                      <div className="flex min-w-0 items-center gap-1.5 font-bold text-[#1A1A1A]">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-[#5C5647]" />
                        <span>{customer.mobile}</span>
                      </div>
                      {customer.profile?.whatsappNumber && (
                        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[#128C7E]">
                          <WhatsAppIcon className="h-3.5 w-3.5 shrink-0 text-[#25D366]" />
                          <span>{customer.profile.whatsappNumber}</span>
                        </div>
                      )}
                      <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-[#5C5647]">
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {customer.email || "No email linked"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <div className="rounded-[8px] border border-[#1A1A1A]/20 bg-[#FAF7EC] px-2.5 py-2">
                        <div className="text-[9px] font-black uppercase text-[#5C5647]">
                          Addresses
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-bold text-[#1A1A1A]">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#5C5647]" />
                          {customer.counts?.addresses || 0} saved
                        </div>
                      </div>
                      <div className="rounded-[8px] border border-[#1A1A1A]/20 bg-[#FAF7EC] px-2.5 py-2">
                        <div className="text-[9px] font-black uppercase text-[#5C5647]">
                          Active Plans
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-bold text-[#1A1A1A]">
                          {customer.counts?.planSelections ?? 0} active
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#1A1A1A]/15 pt-2 mt-2">
                      <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-[#5C5647]">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Joined {registeredDate}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black uppercase text-[#1A1A1A]">
                        View Record
                        <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <div className="p-4 bg-[#FAF7EC] border-t-2 border-[#1A1A1A] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#1A1A1A]">
            <span>
              Showing Page <strong>{page}</strong> of <strong>{pagination.totalPages || 1}</strong> (<strong>{pagination.total}</strong> total customers)
            </span>
            {isRefreshing && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5C5647]">
                <RotateCcw className="h-3 w-3 animate-spin stroke-[2.5]" />
                Updating...
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={page <= 1 || isLoading || isRefreshing}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              aria-label="Previous page"
              className="min-h-[44px] min-w-[44px] px-4 bg-white text-[#1A1A1A] font-black uppercase text-xs border-2 border-[#1A1A1A] rounded-[8px] shadow-[2px_2px_0px_0px_#1A1A1A] hover:bg-[#FFD84D] disabled:opacity-40 disabled:hover:bg-white cursor-pointer transition-all disabled:cursor-not-allowed flex items-center justify-center"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages || isLoading || isRefreshing}
              onClick={() => setPage((prev) => prev + 1)}
              aria-label="Next page"
              className="min-h-[44px] min-w-[44px] px-4 bg-white text-[#1A1A1A] font-black uppercase text-xs border-2 border-[#1A1A1A] rounded-[8px] shadow-[2px_2px_0px_0px_#1A1A1A] hover:bg-[#FFD84D] disabled:opacity-40 disabled:hover:bg-white cursor-pointer transition-all disabled:cursor-not-allowed flex items-center justify-center"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar - Fixed at bottom when items selected */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t-3 border-[#1A1A1A] bg-white px-4 py-3 shadow-[0px_-4px_12px_rgba(0,0,0,0.15)]">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="bg-[#FFD84D] border-2 border-[#1A1A1A] font-mono text-[11px] font-black uppercase px-2.5 py-1 rounded-[6px] shadow-[1.5px_1.5px_0px_0px_#1A1A1A] inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {selectedIds.size} Selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs font-bold text-[#5C5647] hover:text-[#1A1A1A] cursor-pointer inline-flex items-center gap-1"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openBulkVipModal("VIP")}
                className="h-9 px-4 rounded-[8px] border-2 border-[#1A1A1A] bg-[#FFD84D] hover:bg-[#E6C23D] text-[#1A1A1A] font-black uppercase text-xs shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <Crown className="h-3.5 w-3.5" />
                Make VIP
              </button>
              <button
                type="button"
                onClick={() => openBulkVipModal("NORMAL")}
                className="h-9 px-4 rounded-[8px] border-2 border-[#1A1A1A] bg-[#E4DFD0] hover:bg-[#D5D0C3] text-[#1A1A1A] font-black uppercase text-xs shadow-[2px_2px_0px_0px_#1A1A1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <ShieldMinus className="h-3.5 w-3.5" />
                Remove VIP
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIP Membership Modal */}
      <VipMembershipModal
        isOpen={vipModal.isOpen}
        onClose={() => setVipModal((prev) => ({ ...prev, isOpen: false }))}
        targetType={vipModal.targetType}
        customerIds={vipModal.customerIds}
        customerNames={vipModal.customerNames}
        onSuccess={handleVipSuccess}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div
            className={`flex items-center gap-2 rounded-[10px] border-2 border-[#1A1A1A] px-4 py-2.5 font-mono text-xs font-bold shadow-[3px_3px_0px_0px_#1A1A1A] ${
              toastMessage.type === "success"
                ? "bg-[#B9E8B4] text-[#1A1A1A]"
                : toastMessage.type === "warning"
                ? "bg-[#FFD84D] text-[#1A1A1A]"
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

      {/* Customer Detail Sheet Drawer */}
      <CustomerDetailSheet
        customerId={selectedCustomerId}
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedCustomerId(null);
        }}
        onMembershipChanged={() => loadCustomers(true)}
      />

      {/* Admin Full Customer Onboarding Modal */}
      <OnboardCustomerModal
        isOpen={isOnboardOpen}
        onClose={() => setIsOnboardOpen(false)}
        onSuccess={(message, hasWarnings) => {
          setToastMessage({
            text: message,
            type: hasWarnings ? "warning" : "success",
          });
          invalidateCache("customers");
          invalidateCache("admin-subscriptions:");
          void loadCustomers(true);
        }}
      />
    </div>
  );
}
