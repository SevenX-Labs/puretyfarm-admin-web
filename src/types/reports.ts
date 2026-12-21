export type ReportStatusFilter =
  | "ALL"
  | "DELIVERED"
  | "SCHEDULED"
  | "SKIPPED"
  | "PAUSED"
  | "CANCELLED"
  | "RESCHEDULED_IN"
  | "RESCHEDULED_OUT";

export type CustomerReportRowStatus =
  | "DELIVERED"
  | "SCHEDULED"
  | "SKIPPED"
  | "PAUSED"
  | "CANCELLED"
  | "RESCHEDULED_OUT";

export interface CustomerDeliveryReportRow {
  rowId: string;
  date: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  areaId: string | null;
  areaName: string;
  planType: string | null;
  planStatus: string | null;
  orderId: string | null;
  orderNumber: string | null;
  quantityLitres: number;
  reportStatus: CustomerReportRowStatus;
  isRescheduledIn: boolean;
  rescheduledFrom: string | null;
  rescheduledTo: string | null;
  actionBy: string | null;
  note: string | null;
}

export interface CustomerDeliverySummary {
  totalEvents: number;
  uniqueCustomers: number;
  deliveredCount: number;
  deliveredCustomers: number;
  deliveredLitres: number;
  scheduledCount: number;
  scheduledCustomers: number;
  scheduledLitres: number;
  skippedCount: number;
  skippedCustomers: number;
  skippedLitres: number;
  pausedCount: number;
  pausedCustomers: number;
  pausedLitres: number;
  cancelledCount: number;
  cancelledCustomers: number;
  cancelledLitres: number;
  rescheduledInCount: number;
  rescheduledInCustomers: number;
  rescheduledInLitres: number;
  rescheduledOutCount: number;
  rescheduledOutCustomers: number;
  rescheduledOutLitres: number;
}

export interface MilkRequirementSummary {
  plannedBaselineLitres: number;
  netRequiredLitres: number;
  deliveredLitres: number;
  remainingLitres: number;
  skippedLitres: number;
  pausedLitres: number;
  cancelledLitres: number;
  rescheduledOutLitres: number;
  rescheduledInLitres: number;
  activeCustomersCount: number;
  deliveredCustomersCount: number;
  remainingCustomersCount: number;
  skippedCustomersCount: number;
  pausedCustomersCount: number;
  cancelledCustomersCount: number;
  rescheduledCustomersCount: number;
}

export interface MilkRequirementDailyRow {
  date: string;
  activeCustomers: number;
  plannedBaselineLitres: number;
  netRequiredLitres: number;
  deliveredLitres: number;
  remainingLitres: number;
  skippedLitres: number;
  pausedLitres: number;
  cancelledLitres: number;
  rescheduledOutLitres: number;
  rescheduledInLitres: number;
}

export interface MilkRequirementAreaRow {
  areaId: string | null;
  areaName: string;
  activeCustomers: number;
  netRequiredLitres: number;
  deliveredLitres: number;
  remainingLitres: number;
  skippedLitres: number;
  pausedLitres: number;
  cancelledLitres: number;
  rescheduledOutLitres: number;
}

export interface CustomerCalendarDay {
  date: string;
  dayOfMonth: number;
  status: CustomerReportRowStatus | "NONE";
  hasRescheduledIn: boolean;
  totalLitres: number;
  events: CustomerDeliveryReportRow[];
}

export interface CustomerCalendarResponse {
  customer: {
    id: string;
    name: string;
    mobile: string;
    areaName: string;
    planType: string | null;
    planStatus: string | null;
  };
  month: string;
  period: {
    from: string;
    to: string;
    days: number;
  };
  summary: CustomerDeliverySummary & {
    deliveredDays: number;
    scheduledDays: number;
    skippedDays: number;
    pausedDays: number;
    cancelledDays: number;
    rescheduledDays: number;
    notDeliveredDays: number;
  };
  days: CustomerCalendarDay[];
}

export interface AdminReportsOverviewResponse {
  period: {
    from: string;
    to: string;
    days: number;
  };
  areas: Array<{ id: string; name: string }>;
  customerReport: {
    summary: CustomerDeliverySummary;
    rows: CustomerDeliveryReportRow[];
  };
  milkReport: {
    summary: MilkRequirementSummary;
    dailyBreakdown: MilkRequirementDailyRow[];
    areaBreakdown: MilkRequirementAreaRow[];
  };
}
