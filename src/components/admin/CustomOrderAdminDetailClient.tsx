"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Send, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import {
  sendCustomOrderQuotation,
  updateCustomOrderRequestStatus,
  convertApprovedCustomRequestToOrder,
} from "@/app/actions/custom-order-actions";
import type { CustomOrderStatus } from "@/types";

const CUSTOM_STATUS_OPTIONS: CustomOrderStatus[] = [
  "request_received",
  "under_review",
  "quotation_sent",
  "customer_approved",
  "payment_pending",
  "confirmed",
  "in_production",
  "quality_check",
  "shipped",
  "delivered",
  "on_hold",
  "rejected",
  "cancelled",
];

export default function CustomOrderAdminDetailClient({
  request,
}: {
  request: any;
}) {
  const [status, setStatus] = useState<CustomOrderStatus>(request.status);
  const [adminNotes, setAdminNotes] = useState<string>(request.admin_notes || "");
  const [quotationAmount, setQuotationAmount] = useState<string>(
    request.quotation_amount != null ? String(request.quotation_amount) : ""
  );
  const [productionDays, setProductionDays] = useState<string>(
    request.estimated_production_days != null
      ? String(request.estimated_production_days)
      : "21"
  );
  const [validUntil, setValidUntil] = useState<string>(() => {
    if (request.quotation_valid_until) {
      return new Date(request.quotation_valid_until).toISOString().slice(0, 10);
    }
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [quotationNotes, setQuotationNotes] = useState<string>(
    request.quotation_notes || ""
  );
  const [savingStatus, setSavingStatus] = useState(false);
  const [sendingQuote, setSendingQuote] = useState(false);
  const [converting, setConverting] = useState(false);
  const [lastApprovalUrl, setLastApprovalUrl] = useState<string | null>(null);

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStatus(true);
    try {
      const res = await updateCustomOrderRequestStatus({
        requestId: request.id,
        nextStatus: status,
        adminNotes,
      });
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Custom order status updated!");
      }
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSendQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingQuote(true);
    try {
      const res = await sendCustomOrderQuotation({
        request_id: request.id,
        quotation_amount: parseFloat(quotationAmount),
        quotation_valid_until: new Date(`${validUntil}T23:59:59.000Z`).toISOString(),
        estimated_production_days: parseInt(productionDays, 10) || 21,
        quotation_notes: quotationNotes || null,
        admin_notes: adminNotes || null,
      });
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Quotation sent to customer!");
        if (res.approvalUrl) setLastApprovalUrl(res.approvalUrl);
      }
    } finally {
      setSendingQuote(false);
    }
  };

  const handleConvertOrder = async () => {
    setConverting(true);
    try {
      const res = await convertApprovedCustomRequestToOrder(request.id);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(
          res.alreadyConverted
            ? `Already linked to Order #${res.orderId}`
            : `Converted to Order #${res.orderId}`
        );
      }
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quotation Builder */}
      <form
        onSubmit={handleSendQuotation}
        className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <Send size={16} className="text-orange-400" />
          Quotation Builder
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Quotation Amount (₹) *
            </label>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={quotationAmount}
              onChange={(e) => setQuotationAmount(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-orange-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Est. Production (Days) *
            </label>
            <input
              type="number"
              min={1}
              max={365}
              required
              value={productionDays}
              onChange={(e) => setProductionDays(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Quotation Valid Until *
          </label>
          <input
            type="date"
            required
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-orange-500"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Customer Quotation Terms &amp; Notes
          </label>
          <textarea
            rows={3}
            value={quotationNotes}
            onChange={(e) => setQuotationNotes(e.target.value)}
            placeholder="Delivery schedule, fabric notes, payment terms..."
            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-orange-500"
          />
        </div>

        {lastApprovalUrl && (
          <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300 break-all">
            <span className="font-bold block mb-1">Secure Single-Use Customer Approval Link:</span>
            {lastApprovalUrl}
          </div>
        )}

        <button
          type="submit"
          disabled={sendingQuote}
          className="w-full bg-orange-600 hover:bg-orange-700 text-white py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
        >
          {sendingQuote ? "Sending Quotation..." : "Generate & Email Quotation"}
        </button>
      </form>

      {/* Workflow Status & Internal Notes */}
      <form
        onSubmit={handleStatusUpdate}
        className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <Clock size={16} className="text-slate-400" />
          Workflow Status &amp; Internal Notes
        </h2>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as CustomOrderStatus)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-orange-500"
          >
            {CUSTOM_STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.replace(/_/g, " ").toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Internal Admin Notes (Never exposed to customer)
          </label>
          <textarea
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-orange-500"
          />
        </div>

        <button
          type="submit"
          disabled={savingStatus}
          className="w-full bg-slate-800 hover:bg-slate-700 text-white py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
        >
          {savingStatus ? "Updating..." : "Update Request Status"}
        </button>
      </form>

      {/* Convert Approved Request to Order */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <ShieldCheck size={16} className="text-emerald-400" />
          Order Conversion
        </h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          Approved custom requests can be converted into formal orders once the Custom Order payment policy is activated.
        </p>
        {request.linked_order_id ? (
          <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 size={15} />
            <span>Converted to Order: {request.linked_order_id}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleConvertOrder}
            disabled={converting || request.status !== "customer_approved"}
            className="w-full bg-emerald-700 hover:bg-emerald-600 text-white py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-40 cursor-pointer"
          >
            {converting ? "Converting..." : "Convert Approved Request to Order"}
          </button>
        )}
      </div>
    </div>
  );
}
