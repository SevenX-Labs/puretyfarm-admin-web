export type PlanType = "BUY_ONCE" | "SEVEN_DAY_TRIAL" | "MONTHLY";
/**
 * Mirrors the backend `ChangeRequestType` Prisma enum exactly — these five are
 * the only values the server ever writes.
 *
 * `CHANGE_SCHEDULE` is deliberately absent: the customer `change-schedule`
 * endpoint persists `CHANGE_FREQUENCY`, so no row ever carries it. `SKIP` is
 * absent too — skipping a single day is immediate customer self-service and
 * never creates a request.
 */
export type RequestType =
  | "PAUSE"
  | "RESUME"
  | "CHANGE_QUANTITY"
  | "CHANGE_FREQUENCY"
  | "CHANGE_PLAN"
  | "SKIP"
  | "RESCHEDULE";

export interface AdminSkipDeliveryPayload {
  deliveryDate: string; // YYYY-MM-DD
  note: string;
}

export interface AdminRescheduleDeliveryPayload {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  note: string;
}

export interface AdminDeliveryActionResult {
  success: boolean;
  message: string;
}
export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface PlanConfig {
  type: PlanType;
  isActive: boolean;
  actualPricePerLitre: number; // In integer paise (e.g. 9500 = ₹95.00)
  sellingPricePerLitre: number; // In integer paise (e.g. 8500 = ₹85.00)
  quantityMin: number;
  quantityMax: number;
  deliveryFeePaise: number; // In integer paise
  /**
   * Configured delivery window, 24h "HH:MM". Null means the admin has not set
   * one — render it as "not configured", never as a plausible default.
   */
  deliveryStartTime: string | null;
  deliveryEndTime: string | null;
  maxUsages?: number; // For BUY_ONCE (1-100)
  trialDurationDays?: number; // For SEVEN_DAY_TRIAL (usually 7)
  dailyEnabled?: boolean; // For MONTHLY
  alternateDaysEnabled?: boolean; // For MONTHLY
  fixedQuantityEnabled?: boolean; // For MONTHLY
  alternatingQuantityEnabled?: boolean; // For MONTHLY
  frequencies?: string[];
  quantityModes?: string[];
  createdAt?: string;
  updatedAt?: string;
  /**
   * False for a plan type the server has no PlanConfig row for. Such a card is
   * a placeholder: its prices and window are not real configuration.
   */
  isConfigured?: boolean;
}

export interface ChangeRequestCustomer {
  id: string;
  mobile: string;
  email: string | null;
  name: string;
}

export interface ChangeRequestItem {
  id: string;
  requestType: RequestType;
  status: RequestStatus;
  currentConfiguration: Record<string, any>;
  requestedConfiguration: Record<string, any>;
  adminId?: string | null;
  adminNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  customer: ChangeRequestCustomer;
  /** Set when a quantity request targets one delivery's order. */
  orderId?: string | null;
  orderNumber?: string | null;
  orderStatus?: string | null;
  /** Scheduled date (YYYY-MM-DD) of the targeted delivery. */
  deliveryDate?: string | null;
  /** Order total before and after the change, in paise. */
  currentAmountPaise?: number | null;
  requestedAmountPaise?: number | null;
  /** The customer's wallet balance right now, in paise. */
  walletBalancePaise?: number;
  /** How much more the wallet needs for a pending increase; 0 when covered. */
  shortfallPaise?: number;
}

export interface ChangeRequestsApiResponse {
  data: ChangeRequestItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * The server's order cut-off policy. A business-wide rule, deliberately
 * separate from each plan's delivery window, and never restated client-side.
 */
export interface OrderCutoffPolicy {
  /** 24h "HH:MM" in `timezone`. */
  time: string;
  /** Human-readable form, e.g. "11:00 PM". */
  timeLabel: string;
  /** IANA zone the cut-off is evaluated in. */
  timezone: string;
  leadDaysBeforeCutoff: number;
  leadDaysAfterCutoff: number;
}

export interface PlansApiResponse {
  plans: PlanConfig[];
  unconfigured?: string[];
  orderCutoff?: OrderCutoffPolicy;
}

export interface PlansResult {
  plans: PlanConfig[];
  /** Null when the server did not send a policy; show "unavailable", not a guess. */
  orderCutoff: OrderCutoffPolicy | null;
}

/** A monthly plan whose wallet cannot cover dues plus the next delivery. */
export interface WalletAlert {
  subscriptionId: string;
  userId: string;
  customerName: string | null;
  customerMobile: string;
  nextDeliveryDate: string;
  nextDeliveryPaise: number;
  outstandingPaise: number;
  walletBalancePaise: number;
  /** Cost of a full 30-day cycle. */
  monthlyPaise: number;
  /** Dues plus a full month, less the balance. */
  shortfallPaise: number;
  creditApprovedUntil: string | null;
  creditApproved: boolean;
}

export interface CustomerSubscriptionItem {
  id: string;
  userId: string;
  planType: PlanType;
  status: string;
  frequency: string | null;
  quantityMode: string | null;
  quantity: number | null;
  quantityA?: number | null;
  quantityB?: number | null;
  startDate: string | null;
  endDate: string | null;
  paymentMethod: string | null;
  paidAmountPaise: number | null;
  paidAt: string | null;
  /** PREPAID_LEGACY = paid upfront; PER_DELIVERY = charged per delivered order. */
  billingModel?: "PREPAID_LEGACY" | "PER_DELIVERY";
  /** A further 30-day cycle follows automatically. */
  autoRenew?: boolean;
  renewalCount?: number;
  /** Wallet funding state used to gate approval of a per-delivery plan. */
  funding?: {
    status: "CONFIRMED" | "PENDING_APPROVAL" | "NOT_FUNDED";
    walletBalancePaise: number;
    hasCompletedCredit: boolean;
    pendingCreditCount: number;
    pendingCreditPaise: number;
  } | null;
  deliveredCount?: number;
  upcomingCount?: number;
  skippedCount?: number;
  createdAt: string;
  deliveriesCount: number;
  deliveries?: Array<{
    id: string;
    deliveryDate: string;
    quantityLitres: number;
    status: string;
  }>;
  /**
   * Authoritative Plan Configuration for this subscription's plan type, or
   * null when the plan has no saved configuration. A null window means "not
   * configured" — never substitute a default.
   */
  planConfig?: {
    planType: PlanType;
    isActive: boolean;
    deliveryStartTime: string | null;
    deliveryEndTime: string | null;
    quantityMin: number;
    quantityMax: number;
    sellingPricePerLitre: number;
    deliveryFeePaise: number;
  } | null;
  cashCollection?: {
    id: string;
    status: string;
    amountPaise: number;
  } | null;
  customer: {
    id: string;
    mobile: string;
    email: string | null;
    name: string | null;
    address: {
      fullName?: string;
      houseNumber?: string;
      buildingName?: string;
      streetName?: string;
      area?: string;
      city?: string;
      pincode?: string;
    } | null;
  };
}

export interface CustomerSubscriptionsApiResponse {
  data: CustomerSubscriptionItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/** Result of approving a change request. */
export interface ApproveRequestResult {
  success: boolean;
  message: string;
  /**
   * Caveats about what the approval did NOT do — e.g. a plan change that did
   * not reprice, or prepaid orders left at their old amount. Empty for a
   * self-contained change.
   */
  warnings?: string[];
  request?: {
    id: string;
    status: RequestStatus;
    requestType: RequestType;
  };
}
