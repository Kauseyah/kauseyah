"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { updateOrderStatus } from "@/app/actions/orders";

const BUY_NOW_STATUSES = [
  "new",
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const PRE_ORDER_STATUSES = [
  "new",
  "pending",
  "confirmed",
  "manufacturing",
  "quality_check",
  "ready_for_dispatch",
  "shipped",
  "delivered",
  "cancelled",
];

export default function UpdateStatusForm({ order }: { order: any }) {
  const [loading, setLoading] = useState(false);
  const isPreOrder = order.order_type === "pre_order" || order.order_type === "mixed";
  const statusOptions = isPreOrder ? PRE_ORDER_STATUSES : BUY_NOW_STATUSES;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const formData = new FormData(e.currentTarget);

    try {
      const res = await updateOrderStatus(order.id, formData);
      if (res?.error) {
        toast.error(res.error);
      } else {
        toast.success("Order updated successfully!");
      }
    } catch {
      toast.error("Failed to update order status");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Payment Status</label>
        <select
          key={order.payment_status}
          name="payment_status"
          defaultValue={order.payment_status}
          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-orange-500 text-sm text-white"
        >
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">Order Status</label>
        <select
          key={order.order_status}
          name="order_status"
          defaultValue={order.order_status}
          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-orange-500 text-sm text-white"
        >
          {statusOptions.map((st) => (
            <option key={st} value={st}>
              {st.replace(/_/g, " ").toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      {isPreOrder && (
        <>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Production Status
            </label>
            <select
              name="production_status"
              defaultValue={order.production_status || "queued"}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-orange-500 text-sm text-white"
            >
              <option value="queued">Queued for Artisan</option>
              <option value="in_loom">In Manufacturing</option>
              <option value="quality_check">Quality Check</option>
              <option value="completed">Production Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Estimated Dispatch Date
            </label>
            <input
              type="date"
              name="estimated_dispatch_at"
              defaultValue={
                order.estimated_dispatch_at
                  ? new Date(order.estimated_dispatch_at).toISOString().slice(0, 10)
                  : ""
              }
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-orange-500 text-sm text-white"
            />
          </div>
        </>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-400 mb-1">
          Internal / Production Notes
        </label>
        <textarea
          name="admin_notes"
          rows={2}
          defaultValue={order.admin_notes || ""}
          placeholder="Add artisan, quality check, or dispatch notes..."
          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-orange-500 text-xs text-white"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full mt-2 bg-orange-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-orange-700 transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center cursor-pointer"
      >
        {loading ? "Updating..." : "Update Order"}
      </button>
    </form>
  );
}
