import Link from "next/link";
import { Sparkles, Eye, Search, Globe } from "lucide-react";
import { getAdminCustomOrderRequests } from "@/app/actions/custom-order-actions";
import Pagination from "@/components/admin/Pagination";

export const dynamic = "force-dynamic";

const STATUS_FILTERS = [
  { key: "all", label: "All Requests" },
  { key: "request_received", label: "Request Received" },
  { key: "under_review", label: "Under Review" },
  { key: "quotation_sent", label: "Quotation Sent" },
  { key: "customer_approved", label: "Customer Approved" },
  { key: "payment_pending", label: "Payment Pending" },
  { key: "in_production", label: "In Production" },
  { key: "delivered", label: "Completed" },
  { key: "rejected", label: "Rejected" },
  { key: "cancelled", label: "Cancelled" },
];

export default async function AdminCustomOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const activeStatus = params.status || "all";
  const search = params.q || "";
  const page = Number(params.page) || 1;
  const limit = 15;

  const { requests, total, schemaMissing, error } = await getAdminCustomOrderRequests({
    status: activeStatus,
    search,
    page,
    limit,
  });

  const totalPages = Math.max(1, Math.ceil((total || 0) / limit));

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-7xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Sparkles size={22} className="text-orange-500" />
            Custom Order Requests
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Review customization requests, issue quotations, and track bespoke production.
          </p>
        </div>
      </div>

      {schemaMissing && (
        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs">
          <strong>Database Setup Pending:</strong> Apply{" "}
          <code>supabase/migrations/20261217_order_types_custom_orders_and_shipping.sql</code>{" "}
          after approval to enable custom order persistence.
        </div>
      )}

      {error && !schemaMissing && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs">
          {error}
        </div>
      )}

      {/* Filter Tabs + Search */}
      <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-4">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/admin/custom-orders?status=${f.key}${search ? `&q=${encodeURIComponent(search)}` : ""}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                activeStatus === f.key
                  ? "bg-orange-600 text-white border-orange-500"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-white"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>

        <form method="GET" action="/admin/custom-orders" className="flex gap-2 max-w-md">
          <input type="hidden" name="status" value={activeStatus} />
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              name="q"
              defaultValue={search}
              placeholder="Search request ID, customer, email, phone, or product..."
              className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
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

      {/* Table */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden pb-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-4 font-bold">Request ID</th>
                <th className="px-5 py-4 font-bold">Customer</th>
                <th className="px-5 py-4 font-bold">Product &amp; Qty</th>
                <th className="px-5 py-4 font-bold">Destination</th>
                <th className="px-5 py-4 font-bold">Quotation</th>
                <th className="px-5 py-4 font-bold">Status</th>
                <th className="px-5 py-4 font-bold">Date</th>
                <th className="px-5 py-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {requests.length > 0 ? (
                requests.map((req: any) => (
                  <tr key={req.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-4 font-mono text-xs font-bold text-white">
                      {req.request_number}
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-bold text-white">{req.customer_name}</div>
                      <div className="text-xs text-slate-400">{req.customer_email}</div>
                      <div className="text-[11px] text-slate-500">{req.customer_phone}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-semibold text-white">{req.product_name_snapshot}</div>
                      <div className="text-xs text-slate-400">Qty: {req.quantity}</div>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                        <Globe size={11} className={req.is_international ? "text-orange-400" : "text-slate-400"} />
                        {req.destination_country || "IN"}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-semibold text-white">
                      {req.quotation_amount ? `₹${Number(req.quotation_amount).toLocaleString("en-IN")}` : "—"}
                    </td>
                    <td className="px-5 py-4">
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-slate-950 border border-slate-700 text-orange-300">
                        {String(req.status).replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-400">
                      {new Date(req.created_at).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/admin/custom-orders/${req.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200 hover:text-orange-400 bg-slate-800 border border-slate-700 px-3.5 py-2 rounded-lg"
                      >
                        <Eye size={14} /> Review
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center text-slate-500">
                    No custom order requests match this filter.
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
