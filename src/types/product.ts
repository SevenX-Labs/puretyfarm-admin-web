export type ProductStockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export interface AdminProductImage {
  id: string;
  url: string | null;
  isCover: boolean;
  sortOrder: number;
}

export interface AdminProductFaq {
  id?: string;
  question: string;
  answer: string;
  sortOrder?: number;
}

export interface AdminProductReview {
  id: string;
  rating: number;
  title?: string | null;
  comment?: string | null;
  isVerifiedPurchase: boolean;
  isVisible: boolean;
  createdAt: string;
  customerName: string;
  customerMobile?: string | null;
  isVip: boolean;
}

export interface AdminProductListItem {
  id: string;
  skuId: string;
  title: string;
  slug: string;
  description: string;
  originalPricePaise: number;
  sellingPricePaise: number;
  vipPricePaise: number;
  stockQuantity: number;
  lowStockThreshold: number;
  trackStock: boolean;
  stockStatus: ProductStockStatus;
  isActive: boolean;
  averageRating: number;
  reviewCount: number;
  coverImageUrl: string | null;
  imageCount: number;
  faqCount: number;
  totalReviews: number;
  orderCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductDetail extends AdminProductListItem {
  images: AdminProductImage[];
  faqs: AdminProductFaq[];
  reviews: AdminProductReview[];
}

export interface AdminProductsListResponse {
  data: AdminProductListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface UpsertProductPayload {
  title: string;
  skuId: string;
  description: string;
  originalPricePaise: number;
  sellingPricePaise: number;
  vipPricePaise: number;
  stockQuantity: number;
  lowStockThreshold?: number;
  trackStock?: boolean;
  isActive?: boolean;
  faqs?: AdminProductFaq[];
}
