import { createClient } from "@supabase/supabase-js";
import { Search, Eye, Globe, PackageCheck, Clock, Sparkles, Layers } from "lucide-react";
import Link from "next/link";
import Pagination from "@/components/admin/Pagination";

export const dynamic = "force-dynamic";

const ORDER_FILTERS = [
  { key: "all", label: "All Orders" },
  { key: "buy_now", label: "Buy Now" },
  { key: "pre_order", label: "Pre-Order" },
  { key: "custom_order", label: "Custom Order" },
  { key: "mixed", label: "Mixed Orders" },
  { key: "domestic", label: "Domestic" },
  { key: "international", label: "International" },
  { key: "pending", label: "Pending" },
  { key: "processing", label: "Processing" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

function renderOrderTypeBadge(orderType?: string) {
  switch (orderType) {
    case "pre_order":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-950/50 text-amber-300 border border-amber-500/30">
          <Clock size={10} /> Pre-Order
        </span>
      );
    case "custom_order":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-orange-950/50 text-orange-300 border border-orange-500/30">
          <Sparkles size={10} /> Custom Order
        </span>
      );
    case "mixed":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-purple-950/50 text-purple-300 border border-purple-500/30">
          <Layers size={10} /> Mixed
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-950/50 text-emerald-300 border border-emerald-500/30">
          <PackageCheck size={10} /> Buy Now
        </span>
      );
  }
}

export default async function AdminOrders({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; q?: string; page?: string }>;
}) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const resolvedParams = await searchParams;
  const activeFilter = resolvedParams?.filter || "all";
  const search = (resolvedParams?.q || "").trim();
  const page = Number(resolvedParams?.page) || 1;
  const limit = 15;

  let query = supabase
    .from("orders")
    .select("*, order_items(quantity, product:products(name))", { count: "exact" })
    .order("created_at", { ascending: false });

  if (["buy_now", "pre_order", "custom_order", "mixed"].includes(activeFilter)) {
    query = query.eq("order_type", activeFilter);
  } else if (activeFilter === "domestic" || activeFilter === "international") {
    query = query.eq("shipping_scope", activeFilter);
  } else if (activeFilter === "pending") {
    query = query.in("order_status", ["new", "pending"]);
  } else if (activeFilter === "processing") {
    query = query.in("order_status", [
      "confirmed",
      "processing",
      "manufacturing",
      "quality_check",
      "ready_for_dispatch",
      "shipped",
    ]);
  } else if (activeFilter === "completed") {
    query = query.eq("order_status", "delivered");
  } else if (activeFilter === "cancelled") {
    query = query.eq("order_status", "cancelled");
  }

  // Fetch up to a reasonable window when filtering by search term across JSONB/items
  const from = search ? 0 : (page - 1) * limit;
  const to = search ? 199 : from + limit - 1;
  query = query.range(from, to);

  let { data: orders, count, error } = await query;
  let schemaPending = false;

  if (
    error &&
    (error.message.toLowerCase().includes("order_type") ||
      error.message.toLowerCase().includes("shipping_scope"))
  ) {
    schemaPending = true;
    const fallback = await supabase
      .from("orders")
      .select("*, order_items(quantity, product:products(name))", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * limit, page * limit - 1);
    orders = fallback.data;
    count = fallback.count;
  }

  let filteredOrders = orders || [];
  if (search) {
    const q = search.toLowerCase();
    filteredOrders = filteredOrders.filter((order: any) => {
      const idMatch = order.id?.toLowerCase().includes(q);
      const nameMatch = order.shipping_address?.name?.toLowerCase().includes(q);
      const phoneMatch = order.shipping_address?.phone?.toLowerCase().includes(q);
      const emailMatch = order.shipping_address?.email?.toLowerCase().includes(q);
      const productMatch = order.order_items?.some((item: any) =>
        item.product?.name?.toLowerCase().includes(q)
      );
      return idMatch || nameMatch || phoneMatch || emailMatch || productMatch;
    });
  }

  const totalCount = search ? filteredOrders.length : count || 0;
  const pagedOrders = search
    ? filteredOrders.slice((page - 1) * limit, page * limit)
    : filteredOrders;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-7xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Orders</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage Buy Now, Pre-Order, Custom, and Mixed customer orders.
          </p>
        </div>
        <Link
          href="/admin/custom-orders"
          className="inline-flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors"
        >
          <Sparkles size={14} />
          <span>Custom Order Requests</span>
        </Link>
      </div>

      {schemaPending && (
        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs">
          <strong>Phase 2 Migration Pending:</strong> Order-type and international filters will activate once{" "}
          <code>supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql</code> is applied.
        </div>
      )}

      {/* Filters & Search */}
      <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-2">
          {ORDER_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/admin/orders?filter=${f.key}${search ? `&q=${encodeURIComponent(search)}` : ""}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                activeFilter === f.key
                  ? "bg-orange-600 text-white border-orange-500"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-white"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>

        <form method="GET" action="/admin/orders" className="flex gap-2 max-w-md">
          <input type="hidden" name="filter" value={activeFilter} />
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              name="q"
              defaultValue={search}
              placeholder="Search order ID, customer, phone, email, or product..."
              className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-orange-500 text-xs text-white placeholder-slate-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-orange-600 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {/* Orders Table */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm overflow-hidden pb-4">
        <div className="overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-4 font-bold">Order ID</th>
                <th className="px-5 py-4 font-bold">Customer</th>
                <th className="px-5 py-4 font-bold">Products &amp; Qty</th>
                <th className="px-5 py-4 font-bold">Order Type</th>
                <th className="hidden lg:table-cell px-5 py-4 font-bold">Shipping</th>
                <th className="px-5 py-4 font-bold">Total</th>
                <th className="hidden md:table-cell px-5 py-4 font-bold">Payment</th>
                <th className="px-5 py-4 font-bold">Status</th>
                <th className="hidden md:table-cell px-5 py-4 font-bold">Date</th>
                <th className="px-5 py-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {pagedOrders.length > 0 ? (
                pagedOrders.map((order: any) => {
                  const totalQty =
                    order.order_items?.reduce(
                      (s: number, it: any) => s + (Number(it.quantity) || 0),
                      0
                    ) || 0;
                  const firstProduct = order.order_items?.[0]?.product?.name || "—";
                  const extraCount = Math.max(0, (order.order_items?.length || 0) - 1);
                  const isIntl =
                    order.shipping_scope === "international" ||
                    (order.destination_country && order.destination_country !== "IN");

                  return (
                    <tr key={order.id} className="hover:bg-slate-800/50 transition-colors group">
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs font-bold text-white bg-slate-950 border border-slate-700 px-2.5 py-1.5 rounded-md">
                          #{order.id.split("-")[0]}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-bold text-white">{order.shipping_address?.name || "Guest"}</div>
                        <div className="text-xs text-slate-500">{order.shipping_address?.phone || ""}</div>
                      </td>
                      <td className="px-5 py-4 text-xs">
                        <div className="font-medium text-slate-200 max-w-[180px] truncate">
                          {firstProduct}
                          {extraCount > 0 ? ` +${extraCount} more` : ""}
                        </div>
                        <div className="text-slate-500">Qty: {totalQty}</div>
                      </td>
                      <td className="px-5 py-4">{renderOrderTypeBadge(order.order_type)}</td>
                      <td className="hidden lg:table-cell px-5 py-4 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                            isIntl
                              ? "bg-orange-950/40 text-orange-300 border-orange-500/30"
                              : "bg-slate-950 text-slate-400 border-slate-800"
                          }`}
                        >
                          <Globe size={11} />
                          {isIntl ? `Intl (${order.destination_country || "INTL"})` : "Domestic (IN)"}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-bold text-white">₹{order.total_amount}</td>
                      <td className="hidden md:table-cell px-5 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider border
                          ${order.payment_status === "paid" ? "bg-emerald-900/30 text-emerald-400 border-emerald-500/30" : ""}
                          ${order.payment_status === "pending" ? "bg-amber-900/30 text-amber-400 border-amber-500/30" : ""}
                          ${order.payment_status === "failed" ? "bg-red-900/30 text-red-400 border-red-900/50" : ""}
                          ${order.payment_status === "refunded" ? "bg-slate-800 text-slate-300 border-slate-700" : ""}
                        `}
                        >
                          {order.payment_status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider border bg-slate-950 text-slate-200 border-slate-700">
                          {String(order.order_status).replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="hidden md:table-cell px-5 py-4 text-xs text-slate-400">
                        {new Date(order.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-orange-400 bg-slate-800/50 border border-slate-700 px-3.5 py-2 rounded-lg"
                        >
                          <Eye size={14} /> View
                        </Link>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-slate-500 font-medium">
                    No orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination currentPage={page} totalPages={totalPages} />
      </div>
    </div>
  );
}
