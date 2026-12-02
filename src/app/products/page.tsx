"use client";

import React, { useState, useEffect, useCallback } from "react";
import { AdminProductListItem } from "@/types/product";
import {
  deleteAdminProduct,
  fetchAdminProducts,
  updateAdminProduct,
} from "@/services/product-service";
import { ProductFormDialog } from "@/components/products/product-form-dialog";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { Input } from "@/components/ui/input";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  ShoppingBag,
  Plus,
  Search,
  RotateCcw,
  Star,
  Edit2,
  Trash2,
  Crown,
  Package,
  AlertTriangle,
  CheckCircle2,
  X,
} from "lucide-react";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"ALL" | "true" | "false">("ALL");
  const [stockFilter, setStockFilter] = useState<
    "ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK"
  >("ALL");

  // Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadProducts = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await fetchAdminProducts({
          search: debouncedSearch,
          isActive: activeFilter,
          stockStatus: stockFilter,
          limit: 100,
        });
        setProducts(res.data || []);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load products");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch, activeFilter, stockFilter]
  );

  useEffect(() => {
    loadProducts(false);
  }, [loadProducts]);

  useRealtimeSync(() => loadProducts(true), {
    events: ["admin.products.updated"],
    intervalMs: 45000,
  });

  const handleToggleActive = async (product: AdminProductListItem) => {
    try {
      await updateAdminProduct(product.id, { isActive: !product.isActive });
      await loadProducts(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to toggle product status");
    }
  };

  const handleQuickStockAdjust = async (product: AdminProductListItem, delta: number) => {
    const nextQty = Math.max(0, product.stockQuantity + delta);
    try {
      await updateAdminProduct(product.id, { stockQuantity: nextQty });
      await loadProducts(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to adjust stock");
    }
  };

  const handleDelete = async (product: AdminProductListItem) => {
    if (
      !window.confirm(
        `Delete "${product.title}"? If orders exist for it, it will be deactivated instead.`
      )
    ) {
      return;
    }
    try {
      await deleteAdminProduct(product.id);
      await loadProducts(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete product");
    }
  };

  const activeCount = products.filter((p) => p.isActive).length;
  const lowStockCount = products.filter((p) => p.stockStatus === "LOW_STOCK").length;
  const outOfStockCount = products.filter((p) => p.stockStatus === "OUT_OF_STOCK").length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-3xl font-black uppercase tracking-tight text-[#1A1A1A]">
            Product Catalog
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-[#5C5647] mt-0.5">
            Manage A2 Ghee, Paneer & Dairy Products, Pricing (MRP / Selling / VIP), Stock, Images & FAQs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadProducts(true)}
            disabled={refreshing || loading}
            className="h-10 px-3.5 bg-white hover:bg-[#FAF7EC] text-[#1A1A1A] font-black uppercase text-xs border-2 border-black rounded-[10px] shadow-[3px_3px_0px_0px_#000000] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className={`h-4 w-4 stroke-[2.5] ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProductId(null);
              setFormOpen(true);
            }}
            className="h-10 px-4 bg-[#FFDF58] hover:bg-[#FFD84D] text-[#1A1A1A] font-black uppercase text-xs border-2 border-black rounded-[10px] shadow-[3px_3px_0px_0px_#000000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[12px] border-2 border-black bg-white p-3.5 shadow-[3px_3px_0px_0px_#000000]">
          <span className="text-[10px] font-black uppercase text-[#5C5647]">Total Products</span>
          <div className="text-2xl font-black font-mono text-[#1A1A1A] mt-1">{products.length}</div>
        </div>
        <div className="rounded-[12px] border-2 border-black bg-[#B8E8B8]/50 p-3.5 shadow-[3px_3px_0px_0px_#000000]">
          <span className="text-[10px] font-black uppercase text-[#14532D]">Active Listings</span>
          <div className="text-2xl font-black font-mono text-[#14532D] mt-1">{activeCount}</div>
        </div>
        <div className="rounded-[12px] border-2 border-black bg-[#FFDF58]/50 p-3.5 shadow-[3px_3px_0px_0px_#000000]">
          <span className="text-[10px] font-black uppercase text-[#713F12]">Low Stock</span>
          <div className="text-2xl font-black font-mono text-[#713F12] mt-1">{lowStockCount}</div>
        </div>
        <div className="rounded-[12px] border-2 border-black bg-[#FFD9D0]/60 p-3.5 shadow-[3px_3px_0px_0px_#000000]">
          <span className="text-[10px] font-black uppercase text-[#7F1D1D]">Out of Stock</span>
          <div className="text-2xl font-black font-mono text-[#7F1D1D] mt-1">{outOfStockCount}</div>
        </div>
      </div>

      {error && <ErrorState error={error} onRetry={() => loadProducts(true)} />}

      {/* Filter Bar */}
      <div className="bg-white border-2 border-black p-3.5 rounded-[14px] shadow-[4px_4px_0px_0px_#000000] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
        <div className="sm:col-span-6 relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#5C5647] stroke-[2.5]" />
          <Input
            placeholder="Search by product title or SKU ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-8 h-9 text-xs font-bold border-2 border-black rounded-[8px]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-2.5 text-[#5C5647]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="sm:col-span-3">
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as any)}
            className="w-full h-9 rounded-[8px] border-2 border-black bg-white px-2.5 text-xs font-black uppercase cursor-pointer"
          >
            <option value="ALL">All Stock States</option>
            <option value="IN_STOCK">In Stock</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as any)}
            className="w-full h-9 rounded-[8px] border-2 border-black bg-white px-2.5 text-xs font-black uppercase cursor-pointer"
          >
            <option value="ALL">All Visibility</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive / Hidden</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border-2 border-black rounded-[14px] shadow-[4px_4px_0px_0px_#000000] overflow-hidden">
        {!loading && products.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<ShoppingBag className="h-8 w-8" />}
              title="No products added yet"
              description="Click Add Product to list A2 Ghee, Paneer, or Butter for your customers."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#FAF7EC] border-b-2 border-black text-[10px] font-black uppercase tracking-wider text-[#1A1A1A]">
                <tr>
                  <th className="py-3 px-4 border-r-2 border-black">Product</th>
                  <th className="py-3 px-3 border-r-2 border-black">SKU ID</th>
                  <th className="py-3 px-3 border-r-2 border-black text-right">Original</th>
                  <th className="py-3 px-3 border-r-2 border-black text-right">Selling</th>
                  <th className="py-3 px-3 border-r-2 border-black text-right">VIP Price</th>
                  <th className="py-3 px-3 border-r-2 border-black text-center">Stock</th>
                  <th className="py-3 px-3 border-r-2 border-black text-center">Rating</th>
                  <th className="py-3 px-3 border-r-2 border-black text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              {loading ? (
                <TableSkeleton rows={5} columns={9} asTbody />
              ) : (
                <tbody className="divide-y-2 divide-black/15">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF7EC]/60">
                    <td className="py-3 px-4 border-r-2 border-black">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-[8px] border-2 border-black bg-[#FAF7EC] overflow-hidden shrink-0 flex items-center justify-center">
                          {p.coverImageUrl ? (
                            <img
                              src={p.coverImageUrl}
                              alt={p.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-[#5C5647]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-black text-[#1A1A1A] truncate max-w-[220px]">
                            {p.title}
                          </div>
                          <div className="text-[11px] text-[#5C5647] font-semibold">
                            {p.imageCount}/6 imgs • {p.faqCount} FAQs
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black font-mono font-bold text-[#1A1A1A]">
                      {p.skuId}
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black text-right font-mono text-[#5C5647] line-through">
                      ₹{(p.originalPricePaise / 100).toLocaleString("en-IN")}
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black text-right font-mono font-black text-[#1A1A1A]">
                      ₹{(p.sellingPricePaise / 100).toLocaleString("en-IN")}
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black text-right font-mono font-black text-[#9A6E1C]">
                      <span className="inline-flex items-center gap-1">
                        <Crown className="h-3 w-3" />
                        ₹{(p.vipPricePaise / 100).toLocaleString("en-IN")}
                      </span>
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickStockAdjust(p, -1)}
                          className="w-6 h-6 rounded border border-black bg-white hover:bg-[#FAF7EC] font-black cursor-pointer"
                          title="Decrease stock by 1"
                        >
                          -
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded-[6px] border border-black font-mono font-black text-[11px] ${
                            p.stockStatus === "OUT_OF_STOCK"
                              ? "bg-[#FFD9D0] text-[#7F1D1D]"
                              : p.stockStatus === "LOW_STOCK"
                              ? "bg-[#FFDF58] text-[#713F12]"
                              : "bg-[#B8E8B8] text-[#14532D]"
                          }`}
                        >
                          {p.trackStock ? p.stockQuantity : "∞"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickStockAdjust(p, 1)}
                          className="w-6 h-6 rounded border border-black bg-white hover:bg-[#FAF7EC] font-black cursor-pointer"
                          title="Increase stock by 1"
                        >
                          +
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black text-center font-mono font-bold">
                      {p.reviewCount > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-[#FFDF58] text-black" />
                          {p.averageRating.toFixed(1)} ({p.reviewCount})
                        </span>
                      ) : (
                        <span className="text-[#5C5647]">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 border-r-2 border-black text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(p)}
                        className={`px-2.5 py-1 rounded-[6px] border border-black font-black uppercase text-[10px] cursor-pointer inline-flex items-center gap-1 ${
                          p.isActive
                            ? "bg-[#B8E8B8] text-[#14532D]"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {p.isActive ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Active
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="h-3 w-3" /> Hidden
                          </>
                        )}
                      </button>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProductId(p.id);
                            setFormOpen(true);
                          }}
                          className="h-8 px-2.5 rounded-[8px] border-2 border-black bg-white hover:bg-[#FFDF58] font-black uppercase text-[11px] shadow-[2px_2px_0px_0px_#000000] cursor-pointer inline-flex items-center gap-1"
                        >
                          <Edit2 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="h-8 px-2 rounded-[8px] border-2 border-black bg-[#FFD9D0] hover:bg-rose-200 cursor-pointer"
                          title="Delete / Archive Product"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#7F1D1D]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              )}
            </table>
          </div>
        )}
      </div>

      <ProductFormDialog
        isOpen={formOpen}
        productId={editingProductId}
        onClose={() => {
          setFormOpen(false);
          setEditingProductId(null);
        }}
        onSaved={() => loadProducts(true)}
      />
    </div>
  );
}
