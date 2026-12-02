import { apiClient } from "@/lib/api-client";
import { invalidateCache } from "@/lib/cache";
import { triggerGlobalLiveSync } from "@/lib/use-realtime-sync";
import {
  AdminProductDetail,
  AdminProductsListResponse,
  UpsertProductPayload,
} from "@/types/product";

export const MAX_PRODUCT_IMAGES = 6;
export const MAX_PRODUCT_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB

/**
 * Compresses & resizes an image file in the browser via Canvas to WebP/JPEG
 * before upload, guaranteeing <= 3 MB and faster uploads while preserving quality.
 */
export async function compressProductImageFile(file: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Only JPEG, PNG, or WEBP images are allowed.");
  }

  // Always decode & resize/re-encode cleanly up to 1400px max dimension
  if (typeof window === "undefined") {
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      throw new Error("Each image must be 3 MB or less.");
    }
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not read image "${file.name}"`));
      el.src = objectUrl;
    });

    const maxDim = 1400;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
        throw new Error(`"${file.name}" exceeds 3 MB.`);
      }
      return file;
    }

    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.85, 0.72, 0.58];
    for (const q of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", q)
      );
      if (blob && blob.size <= MAX_PRODUCT_IMAGE_BYTES) {
        const cleanName = file.name.replace(/\.[^.]+$/, "") || "product";
        return new File([blob], `${cleanName}.webp`, { type: "image/webp" });
      }
    }

    throw new Error(
      `Image "${file.name}" is still above 3 MB after compression. Please pick a smaller image.`
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface AdminProductsQueryParams {
  search?: string;
  isActive?: "true" | "false" | "ALL";
  stockStatus?: "ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  page?: number;
  limit?: number;
}

export async function fetchAdminProducts(
  params: AdminProductsQueryParams = {}
): Promise<AdminProductsListResponse> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.isActive && params.isActive !== "ALL") qs.set("isActive", params.isActive);
  if (params.stockStatus && params.stockStatus !== "ALL") {
    qs.set("stockStatus", params.stockStatus);
  }
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  const queryStr = qs.toString();
  return apiClient<AdminProductsListResponse>(
    `/admin/products${queryStr ? `?${queryStr}` : ""}`
  );
}

export async function fetchAdminProductDetail(id: string): Promise<AdminProductDetail> {
  return apiClient<AdminProductDetail>(`/admin/products/${id}`);
}

export async function createAdminProduct(
  payload: UpsertProductPayload
): Promise<AdminProductDetail> {
  const res = await apiClient<AdminProductDetail>("/admin/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  invalidateCache("product");
  triggerGlobalLiveSync("product:created");
  return res;
}

export async function updateAdminProduct(
  id: string,
  payload: Partial<UpsertProductPayload>
): Promise<AdminProductDetail> {
  const res = await apiClient<AdminProductDetail>(`/admin/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  invalidateCache("product");
  triggerGlobalLiveSync("product:updated");
  return res;
}

export async function deleteAdminProduct(
  id: string
): Promise<{ success: boolean; archived: boolean; message: string }> {
  const res = await apiClient<{ success: boolean; archived: boolean; message: string }>(
    `/admin/products/${id}`,
    { method: "DELETE" }
  );
  invalidateCache("product");
  triggerGlobalLiveSync("product:deleted");
  return res;
}

export async function uploadAdminProductImages(
  productId: string,
  files: File[],
  coverIndex?: number
): Promise<AdminProductDetail> {
  const compressed = await Promise.all(files.map(compressProductImageFile));
  const formData = new FormData();
  for (const f of compressed) {
    formData.append("images", f);
  }
  if (coverIndex !== undefined && coverIndex >= 0) {
    formData.append("coverIndex", String(coverIndex));
  }
  const res = await apiClient<AdminProductDetail>(`/admin/products/${productId}/images`, {
    method: "POST",
    body: formData,
  });
  invalidateCache("product");
  triggerGlobalLiveSync("product:images-updated");
  return res;
}

export async function setAdminProductCoverImage(
  productId: string,
  imageId: string
): Promise<AdminProductDetail> {
  const res = await apiClient<AdminProductDetail>(
    `/admin/products/${productId}/cover/${imageId}`,
    { method: "PATCH" }
  );
  invalidateCache("product");
  triggerGlobalLiveSync("product:cover-updated");
  return res;
}

export async function deleteAdminProductImage(
  productId: string,
  imageId: string
): Promise<AdminProductDetail> {
  const res = await apiClient<AdminProductDetail>(
    `/admin/products/${productId}/images/${imageId}`,
    { method: "DELETE" }
  );
  invalidateCache("product");
  triggerGlobalLiveSync("product:image-deleted");
  return res;
}

export async function updateAdminReviewVisibility(
  reviewId: string,
  isVisible: boolean
): Promise<AdminProductDetail> {
  const res = await apiClient<AdminProductDetail>(
    `/admin/products/reviews/${reviewId}/visibility`,
    {
      method: "PATCH",
      body: JSON.stringify({ isVisible }),
    }
  );
  invalidateCache("product");
  triggerGlobalLiveSync("product:review-visibility");
  return res;
}
