"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  AdminProductDetail,
  AdminProductFaq,
  AdminProductImage,
  AdminProductReview,
} from "@/types/product";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGES,
  compressProductImageFile,
  createAdminProduct,
  deleteAdminProductImage,
  fetchAdminProductDetail,
  setAdminProductCoverImage,
  updateAdminProduct,
  updateAdminReviewVisibility,
  uploadAdminProductImages,
} from "@/services/product-service";
import {
  Star,
  Plus,
  Trash2,
  ImagePlus,
  Check,
  Loader2,
  AlertTriangle,
  Eye,
  EyeOff,
  Crown,
  Package,
  HelpCircle,
  MessageSquare,
} from "lucide-react";

interface ProductFormDialogProps {
  isOpen: boolean;
  productId: string | null; // null = Create new product
  onClose: () => void;
  onSaved: () => void;
}

type ModalTab = "DETAILS" | "IMAGES" | "FAQS" | "REVIEWS";

interface StagedImage {
  id: string;
  file: File;
  previewUrl: string;
  isCover: boolean;
}

export function ProductFormDialog({
  isOpen,
  productId,
  onClose,
  onSaved,
}: ProductFormDialogProps) {
  const isEdit = Boolean(productId);
  const [activeTab, setActiveTab] = useState<ModalTab>("DETAILS");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState("");
  const [skuId, setSkuId] = useState("");
  const [description, setDescription] = useState("");
  const [originalPriceRupees, setOriginalPriceRupees] = useState("");
  const [sellingPriceRupees, setSellingPriceRupees] = useState("");
  const [vipPriceRupees, setVipPriceRupees] = useState("");
  const [stockQuantity, setStockQuantity] = useState("20");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [trackStock, setTrackStock] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [faqs, setFaqs] = useState<AdminProductFaq[]>([]);

  // Existing server images & reviews (edit mode)
  const [serverImages, setServerImages] = useState<AdminProductImage[]>([]);
  const [reviews, setReviews] = useState<AdminProductReview[]>([]);

  // Staged local images (create mode, or pending batch in edit mode)
  const [stagedImages, setStagedImages] = useState<StagedImage[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setActiveTab("DETAILS");
    setError(null);
    setTitle("");
    setSkuId("");
    setDescription("");
    setOriginalPriceRupees("");
    setSellingPriceRupees("");
    setVipPriceRupees("");
    setStockQuantity("20");
    setLowStockThreshold("5");
    setTrackStock(true);
    setIsActive(true);
    setFaqs([]);
    setServerImages([]);
    setReviews([]);
    setStagedImages((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  };

  const applyDetail = (detail: AdminProductDetail) => {
    setTitle(detail.title);
    setSkuId(detail.skuId);
    setDescription(detail.description);
    setOriginalPriceRupees(String(detail.originalPricePaise / 100));
    setSellingPriceRupees(String(detail.sellingPricePaise / 100));
    setVipPriceRupees(String(detail.vipPricePaise / 100));
    setStockQuantity(String(detail.stockQuantity));
    setLowStockThreshold(String(detail.lowStockThreshold));
    setTrackStock(detail.trackStock);
    setIsActive(detail.isActive);
    setFaqs(detail.faqs || []);
    setServerImages(detail.images || []);
    setReviews(detail.reviews || []);
  };

  useEffect(() => {
    if (!isOpen) {
      resetForm();
      return;
    }
    if (!productId) {
      resetForm();
      return;
    }

    let mounted = true;
    setLoading(true);
    setError(null);
    fetchAdminProductDetail(productId)
      .then((detail) => {
        if (mounted) applyDetail(detail);
      })
      .catch((err: unknown) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Failed to load product details");
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, productId]);

  const totalImageCount = serverImages.length + stagedImages.length;

  const handleSelectFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    setError(null);
    const availableSlots = MAX_PRODUCT_IMAGES - totalImageCount;
    if (files.length > availableSlots) {
      setError(
        availableSlots <= 0
          ? `Maximum ${MAX_PRODUCT_IMAGES} images allowed per product.`
          : `You can add up to ${availableSlots} more image(s) (max ${MAX_PRODUCT_IMAGES} total).`
      );
      return;
    }

    try {
      const processed: StagedImage[] = [];
      for (let idx = 0; idx < files.length; idx++) {
        const raw = files[idx];
        if (!["image/jpeg", "image/png", "image/webp"].includes(raw.type)) {
          throw new Error(`"${raw.name}" must be JPEG, PNG, or WEBP.`);
        }
        if (raw.size > MAX_PRODUCT_IMAGE_BYTES * 3) {
          // Even before compression reject giant files (>9MB raw) politely; compression will verify <= 3MB final
          throw new Error(`"${raw.name}" is too large. Keep original images reasonably sized (<= 3 MB after compression).`);
        }
        const compressed = await compressProductImageFile(raw);
        processed.push({
          id: `staged-${Date.now()}-${idx}`,
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
          isCover: totalImageCount === 0 && idx === 0,
        });
      }

      if (isEdit && productId) {
        setUploadingImages(true);
        const coverIdx = processed.findIndex((p) => p.isCover);
        const updated = await uploadAdminProductImages(
          productId,
          processed.map((p) => p.file),
          coverIdx >= 0 ? coverIdx : undefined
        );
        processed.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        applyDetail(updated);
        onSaved();
      } else {
        setStagedImages((prev) => [...prev, ...processed]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to process selected image(s)");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSetStagedCover = (stagedId: string) => {
    setStagedImages((prev) =>
      prev.map((img) => ({ ...img, isCover: img.id === stagedId }))
    );
  };

  const handleRemoveStagedImage = (stagedId: string) => {
    setStagedImages((prev) => {
      const target = prev.find((i) => i.id === stagedId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((i) => i.id !== stagedId);
      if (target?.isCover && next.length > 0 && serverImages.length === 0) {
        next[0] = { ...next[0], isCover: true };
      }
      return next;
    });
  };

  const handleSetServerCover = async (imageId: string) => {
    if (!productId) return;
    setUploadingImages(true);
    setError(null);
    try {
      const updated = await setAdminProductCoverImage(productId, imageId);
      applyDetail(updated);
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update cover image");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleDeleteServerImage = async (imageId: string) => {
    if (!productId) return;
    setUploadingImages(true);
    setError(null);
    try {
      const updated = await deleteAdminProductImage(productId, imageId);
      applyDetail(updated);
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete image");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleToggleReviewVisibility = async (reviewId: string, nextVisible: boolean) => {
    setError(null);
    try {
      const updated = await updateAdminReviewVisibility(reviewId, nextVisible);
      applyDetail(updated);
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update review visibility");
    }
  };

  const addFaqRow = () => {
    setFaqs((prev) => [...prev, { question: "", answer: "" }]);
  };

  const updateFaqRow = (idx: number, field: "question" | "answer", value: string) => {
    setFaqs((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const removeFaqRow = (idx: number) => {
    setFaqs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    if (!title.trim() || !skuId.trim() || !description.trim()) {
      setActiveTab("DETAILS");
      setError("Title, SKU ID, and Description are required.");
      return;
    }

    const orig = Math.round(Number(originalPriceRupees) * 100);
    const sell = Math.round(Number(sellingPriceRupees) * 100);
    const vip = Math.round(Number(vipPriceRupees) * 100);
    const stock = Math.max(0, Math.floor(Number(stockQuantity) || 0));
    const lowThresh = Math.max(0, Math.floor(Number(lowStockThreshold) || 0));

    if (!orig || orig < 100 || !sell || sell < 100 || !vip || vip < 100) {
      setActiveTab("DETAILS");
      setError("Original, Selling, and VIP prices must all be at least ₹1.");
      return;
    }
    if (sell > orig) {
      setActiveTab("DETAILS");
      setError("Selling price cannot exceed Original Price (MRP).");
      return;
    }
    if (vip > sell) {
      setActiveTab("DETAILS");
      setError("VIP price cannot exceed Regular Selling Price.");
      return;
    }

    const cleanFaqs = faqs
      .map((f, i) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
        sortOrder: i,
      }))
      .filter((f) => f.question && f.answer);

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        skuId: skuId.trim().toUpperCase(),
        description: description.trim(),
        originalPricePaise: orig,
        sellingPricePaise: sell,
        vipPricePaise: vip,
        stockQuantity: stock,
        lowStockThreshold: lowThresh,
        trackStock,
        isActive,
        faqs: cleanFaqs,
      };

      if (isEdit && productId) {
        await updateAdminProduct(productId, payload);
      } else {
        const created = await createAdminProduct(payload);
        if (stagedImages.length > 0) {
          const coverIdx = stagedImages.findIndex((i) => i.isCover);
          await uploadAdminProductImages(
            created.id,
            stagedImages.map((i) => i.file),
            coverIdx >= 0 ? coverIdx : 0
          );
        }
      }

      onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto bg-[#FAF7EC] border-2 border-black shadow-[6px_6px_0px_0px_#000000]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 stroke-[2.5]" />
            <span>{isEdit ? `Edit Product — ${skuId || title}` : "Add New Product"}</span>
          </DialogTitle>
          <DialogDescription>
            Manage product details, Normal & VIP prices, stock, up to 6 compressed images (with 1 cover), FAQs & reviews.
          </DialogDescription>
        </DialogHeader>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b-2 border-black pb-3">
          {(
            [
              { key: "DETAILS", label: "Details & Pricing", icon: Package },
              {
                key: "IMAGES",
                label: `Images (${totalImageCount}/6)`,
                icon: ImagePlus,
              },
              { key: "FAQS", label: `FAQs (${faqs.length})`, icon: HelpCircle },
              ...(isEdit
                ? [
                    {
                      key: "REVIEWS" as const,
                      label: `Reviews (${reviews.length})`,
                      icon: MessageSquare,
                    },
                  ]
                : []),
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`h-8 px-3 rounded-[8px] border-2 border-black text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? "bg-[#FFDF58] text-[#1A1A1A] shadow-[2px_2px_0px_0px_#000000]"
                    : "bg-white text-[#5C5647] hover:bg-white/80"
                }`}
              >
                <Icon className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-[10px] border-2 border-black bg-[#FFD9D0] p-3 text-xs font-bold text-[#7F1D1D] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm font-bold text-[#5C5647]">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Loading product details...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* TAB 1: DETAILS, PRICING, STOCK */}
            {activeTab === "DETAILS" && (
              <div className="space-y-4">
                <div className="rounded-[12px] border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000000] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#1A1A1A]">
                        Product Title *
                      </label>
                      <Input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. A2 Vedic Bilona Gir Cow Ghee (500ml)"
                        className="border-2 border-black bg-white font-bold text-xs"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#1A1A1A]">
                        SKU ID *
                      </label>
                      <Input
                        value={skuId}
                        onChange={(e) => setSkuId(e.target.value.toUpperCase())}
                        placeholder="e.g. PF-GHEE-500"
                        className="border-2 border-black bg-white font-mono font-bold text-xs uppercase"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-black uppercase text-[#1A1A1A]">
                      Product Description *
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={4}
                      placeholder="Describe purity, Vedic Bilona process, jar weight, shelf life, and benefits..."
                      className="w-full rounded-[8px] border-2 border-black bg-white p-2.5 text-xs font-medium text-[#1A1A1A] focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {/* Pricing Card */}
                <div className="rounded-[12px] border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000000] space-y-3">
                  <div className="text-xs font-black uppercase text-[#1A1A1A] border-b border-black/15 pb-1.5">
                    Pricing (in Rupees ₹) — Original ≥ Selling ≥ VIP
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#5C5647]">
                        Original Price (MRP ₹) *
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        value={originalPriceRupees}
                        onChange={(e) => setOriginalPriceRupees(e.target.value)}
                        placeholder="1800"
                        className="border-2 border-black font-mono font-bold text-xs"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#1A1A1A]">
                        Selling Price (₹) *
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        value={sellingPriceRupees}
                        onChange={(e) => setSellingPriceRupees(e.target.value)}
                        placeholder="1500"
                        className="border-2 border-black font-mono font-bold text-xs"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#9A6E1C] flex items-center gap-1">
                        <Crown className="h-3 w-3" />
                        <span>VIP Price (₹) *</span>
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        value={vipPriceRupees}
                        onChange={(e) => setVipPriceRupees(e.target.value)}
                        placeholder="1350"
                        className="border-2 border-black bg-[#FFFBEB] font-mono font-bold text-xs"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Stock & Visibility Card */}
                <div className="rounded-[12px] border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000000] space-y-3">
                  <div className="text-xs font-black uppercase text-[#1A1A1A] border-b border-black/15 pb-1.5">
                    Stock Management & Listing Status
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#1A1A1A]">
                        Stock Quantity
                      </label>
                      <Input
                        type="number"
                        min="0"
                        value={stockQuantity}
                        onChange={(e) => setStockQuantity(e.target.value)}
                        className="border-2 border-black font-mono font-bold text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase text-[#5C5647]">
                        Low Stock Alert Threshold
                      </label>
                      <Input
                        type="number"
                        min="0"
                        value={lowStockThreshold}
                        onChange={(e) => setLowStockThreshold(e.target.value)}
                        className="border-2 border-black font-mono font-bold text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-6 pt-1">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={trackStock}
                        onChange={(e) => setTrackStock(e.target.checked)}
                        className="h-4 w-4 rounded border-2 border-black accent-[#FFDF58]"
                      />
                      <span>Track stock & block orders when 0</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="h-4 w-4 rounded border-2 border-black accent-[#B8E8B8]"
                      />
                      <span>Active on Customer Storefront</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: IMAGES (UP TO 6, MAX 3 MB, AUTO-COMPRESSED + COVER SELECTION) */}
            {activeTab === "IMAGES" && (
              <div className="rounded-[12px] border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000000] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/15 pb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase text-[#1A1A1A]">
                      Product Gallery ({totalImageCount} / {MAX_PRODUCT_IMAGES} images)
                    </h4>
                    <p className="text-[11px] text-[#5C5647]">
                      Max 6 images • Max 3 MB each (automatically compressed to WebP) • Choose 1 Cover image.
                    </p>
                  </div>

                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={handleSelectFiles}
                    />
                    <button
                      type="button"
                      disabled={totalImageCount >= MAX_PRODUCT_IMAGES || uploadingImages}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-9 px-3 rounded-[8px] border-2 border-black bg-[#FFDF58] hover:bg-[#FFD84D] text-xs font-black uppercase shadow-[2px_2px_0px_0px_#000000] disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      {uploadingImages ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5 stroke-[2.5]" />
                      )}
                      <span>{uploadingImages ? "Compressing & Uploading..." : "Upload Images"}</span>
                    </button>
                  </div>
                </div>

                {totalImageCount === 0 ? (
                  <div className="rounded-[10px] border-2 border-dashed border-black/30 bg-[#FAF7EC] p-8 text-center text-xs font-bold text-[#5C5647]">
                    No images added yet. Click &quot;Upload Images&quot; to select up to 6 photos (Cover image will be first by default).
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {serverImages.map((img) => (
                      <div
                        key={img.id}
                        className={`relative rounded-[10px] border-2 border-black overflow-hidden bg-[#FAF7EC] ${
                          img.isCover ? "ring-2 ring-[#FFDF58]" : ""
                        }`}
                      >
                        <div className="aspect-square bg-white">
                          {img.url ? (
                            <img
                              src={img.url}
                              alt="Product"
                              className="w-full h-full object-cover"
                            />
                          ) : null}
                        </div>
                        {img.isCover && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-[6px] border border-black bg-[#FFDF58] text-[10px] font-black uppercase flex items-center gap-1">
                            <Star className="h-2.5 w-2.5 fill-black" />
                            Cover
                          </span>
                        )}
                        <div className="p-2 flex items-center justify-between gap-1 bg-white border-t-2 border-black">
                          {img.isCover ? (
                            <span className="text-[10px] font-black text-emerald-700 flex items-center gap-1">
                              <Check className="h-3 w-3" /> Cover Image
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={uploadingImages}
                              onClick={() => handleSetServerCover(img.id)}
                              className="text-[10px] font-black uppercase underline hover:text-[#5C1B13] cursor-pointer"
                            >
                              Set as Cover
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={uploadingImages}
                            onClick={() => handleDeleteServerImage(img.id)}
                            aria-label="Delete image"
                            className="p-1 rounded border border-black bg-[#FFD9D0] hover:bg-rose-200 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3 text-[#7F1D1D]" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {stagedImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative rounded-[10px] border-2 border-black overflow-hidden bg-[#FAF7EC]"
                      >
                        <div className="aspect-square bg-white">
                          <img
                            src={img.previewUrl}
                            alt="Staged preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        {img.isCover && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-[6px] border border-black bg-[#FFDF58] text-[10px] font-black uppercase flex items-center gap-1">
                            <Star className="h-2.5 w-2.5 fill-black" />
                            Cover
                          </span>
                        )}
                        <div className="p-2 flex items-center justify-between gap-1 bg-white border-t-2 border-black">
                          {img.isCover ? (
                            <span className="text-[10px] font-black text-emerald-700">
                              Cover ({Math.round(img.file.size / 1024)} KB)
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetStagedCover(img.id)}
                              className="text-[10px] font-black uppercase underline cursor-pointer"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveStagedImage(img.id)}
                            aria-label="Remove image"
                            className="p-1 rounded border border-black bg-[#FFD9D0] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3 text-[#7F1D1D]" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: FAQS BUILDER */}
            {activeTab === "FAQS" && (
              <div className="rounded-[12px] border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000000] space-y-3">
                <div className="flex items-center justify-between border-b border-black/15 pb-2">
                  <div>
                    <h4 className="text-xs font-black uppercase text-[#1A1A1A]">
                      Product FAQs
                    </h4>
                    <p className="text-[11px] text-[#5C5647]">
                      Common questions displayed directly on this product&apos;s page.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addFaqRow}
                    className="h-8 px-3 rounded-[8px] border-2 border-black bg-[#FFDF58] text-xs font-black uppercase flex items-center gap-1 shadow-[2px_2px_0px_0px_#000000] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>Add FAQ</span>
                  </button>
                </div>

                {faqs.length === 0 ? (
                  <p className="py-6 text-center text-xs font-bold text-[#5C5647]">
                    No FAQs yet. Click &quot;Add FAQ&quot; to add product Q&As.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {faqs.map((faq, idx) => (
                      <div
                        key={idx}
                        className="rounded-[10px] border-2 border-black bg-[#FAF7EC] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase text-[#5C5647]">
                            FAQ #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFaqRow(idx)}
                            className="text-[10px] font-black uppercase text-[#7F1D1D] flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" /> Remove
                          </button>
                        </div>
                        <Input
                          value={faq.question}
                          onChange={(e) => updateFaqRow(idx, "question", e.target.value)}
                          placeholder="Question (e.g. Is this 100% Bilona Gir Cow Ghee?)"
                          className="border-2 border-black bg-white text-xs font-bold"
                        />
                        <textarea
                          value={faq.answer}
                          onChange={(e) => updateFaqRow(idx, "answer", e.target.value)}
                          rows={2}
                          placeholder="Answer..."
                          className="w-full rounded-[8px] border-2 border-black bg-white p-2 text-xs font-medium focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: REVIEWS MODERATION (EDIT MODE) */}
            {activeTab === "REVIEWS" && isEdit && (
              <div className="rounded-[12px] border-2 border-black bg-white p-4 shadow-[3px_3px_0px_0px_#000000] space-y-3">
                <h4 className="text-xs font-black uppercase text-[#1A1A1A] border-b border-black/15 pb-2">
                  Customer Reviews ({reviews.length})
                </h4>
                {reviews.length === 0 ? (
                  <p className="py-6 text-center text-xs font-bold text-[#5C5647]">
                    No verified buyer reviews submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {reviews.map((rev) => (
                      <div
                        key={rev.id}
                        className={`rounded-[10px] border-2 border-black p-3 space-y-1.5 ${
                          rev.isVisible ? "bg-[#FAF7EC]" : "bg-stone-100 opacity-70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-[#1A1A1A]">
                              {rev.customerName}
                            </span>
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FFDF58] border border-black text-[10px] font-black">
                              <Star className="h-2.5 w-2.5 fill-black" />
                              {rev.rating}/5
                            </span>
                            {rev.isVerifiedPurchase && (
                              <span className="px-1.5 py-0.5 rounded bg-[#B8E8B8] border border-black text-[10px] font-black uppercase">
                                Verified Buyer
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleReviewVisibility(rev.id, !rev.isVisible)}
                            className="h-7 px-2 rounded-[6px] border border-black bg-white text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer"
                          >
                            {rev.isVisible ? (
                              <>
                                <EyeOff className="h-3 w-3" /> Hide
                              </>
                            ) : (
                              <>
                                <Eye className="h-3 w-3" /> Show
                              </>
                            )}
                          </button>
                        </div>
                        {rev.title && (
                          <p className="text-xs font-bold text-[#1A1A1A]">{rev.title}</p>
                        )}
                        {rev.comment && (
                          <p className="text-xs text-[#5C5647]">{rev.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <DialogFooter>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="h-10 px-4 rounded-[10px] border-2 border-black bg-white text-xs font-black uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImages}
                className="h-10 px-5 rounded-[10px] border-2 border-black bg-[#B8E8B8] hover:bg-[#9CE09C] text-[#1A1A1A] text-xs font-black uppercase shadow-[3px_3px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>{isEdit ? "Save Changes" : "Create Product"}</span>
                )}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
