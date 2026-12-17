"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, Loader2, Sparkles, Clock, AlertCircle } from "lucide-react";
import { respondToQuotation } from "@/app/actions/custom-order-actions";
import Link from "next/link";

interface QuotationData {
  id: string;
  request_number: string;
  customer_name: string;
  product_name_snapshot: string;
  quantity: number;
  customization_description: string;
  quotation_amount: number | null;
  quotation_currency: string;
  quotation_valid_until: string | null;
  estimated_production_days: number | null;
  quotation_notes: string | null;
}

export default function QuotationApprovalClient({
  rawToken,
  quotation,
  initialError,
}: {
  rawToken: string;
  quotation?: QuotationData;
  initialError?: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError || null);
  const [resultStatus, setResultStatus] = useState<"customer_approved" | "rejected" | null>(null);

  const handleDecision = async (decision: "approve" | "reject") => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await respondToQuotation({ rawToken, decision });
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.status === "customer_approved" || res.status === "rejected") {
        setResultStatus(res.status);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to process quotation response.");
    } finally {
      setSubmitting(false);
    }
  };

  if (resultStatus) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-[#EADDCF] rounded-3xl p-8 text-center space-y-4 shadow-sm">
        <div
          className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto border ${
            resultStatus === "customer_approved"
              ? "bg-emerald-50 border-emerald-200 text-emerald-600"
              : "bg-stone-100 border-stone-200 text-stone-600"
          }`}
        >
          {resultStatus === "customer_approved" ? <CheckCircle2 size={28} /> : <XCircle size={28} />}
        </div>
        <h1 className="font-display text-3xl text-[#111111]">
          {resultStatus === "customer_approved" ? "Quotation Approved" : "Quotation Declined"}
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed">
          {resultStatus === "customer_approved"
            ? `Thank you, ${quotation?.customer_name}. Your approval for ${quotation?.request_number} has been recorded. Our team will share the payment link once confirmed.`
            : `Your response for ${quotation?.request_number} has been recorded. Please reach out if you would like a revised customization quote.`}
        </p>
        <Link
          href="/collections"
          className="inline-block bg-[#111111] hover:bg-[#D95D1E] text-white px-7 py-3 rounded-full text-xs font-bold uppercase tracking-widest transition-colors"
        >
          Explore Kauseyah
        </Link>
      </div>
    );
  }

  if (errorMsg && !quotation) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-rose-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
        <AlertCircle size={32} className="text-rose-600 mx-auto" />
        <h1 className="font-display text-2xl text-[#111111]">Quotation Unavailable</h1>
        <p className="text-sm text-stone-600">{errorMsg}</p>
        <Link
          href="/contact"
          className="inline-block bg-[#111111] hover:bg-[#D95D1E] text-white px-6 py-2.5 rounded-full text-xs font-bold uppercase tracking-widest transition-colors"
        >
          Contact Support
        </Link>
      </div>
    );
  }

  if (!quotation) return null;

  return (
    <div className="max-w-2xl mx-auto bg-white border border-[#EADDCF] rounded-3xl p-6 sm:p-10 space-y-6 shadow-sm">
      <div className="border-b border-stone-100 pb-4">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8F3] border border-[#D95D1E]/25 text-[#D95D1E] text-[10px] font-bold uppercase tracking-widest mb-2">
          <Sparkles size={12} />
          <span>Quotation Review · {quotation.request_number}</span>
        </div>
        <h1 className="font-display text-3xl text-[#111111]">
          Custom Order Quotation
        </h1>
        <p className="text-xs text-stone-500 mt-1">
          Prepared for {quotation.customer_name}
        </p>
      </div>

      <div className="bg-[#FFF9F4] border border-[#EADDCF] rounded-2xl p-5 space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <span className="text-stone-500">Product</span>
          <span className="font-semibold text-[#111111] text-right">{quotation.product_name_snapshot}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-stone-500">Quantity</span>
          <span className="font-semibold text-[#111111]">{quotation.quantity}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-stone-500">Quoted Amount</span>
          <span className="font-bold text-lg text-[#D95D1E]">
            ₹{Number(quotation.quotation_amount || 0).toLocaleString("en-IN")}
          </span>
        </div>
        {quotation.estimated_production_days && (
          <div className="flex justify-between gap-4">
            <span className="text-stone-500">Estimated Production</span>
            <span className="font-semibold text-[#111111] flex items-center gap-1">
              <Clock size={14} className="text-[#D95D1E]" />
              {quotation.estimated_production_days} days
            </span>
          </div>
        )}
        {quotation.quotation_valid_until && (
          <div className="flex justify-between gap-4">
            <span className="text-stone-500">Valid Until</span>
            <span className="font-medium text-stone-700">
              {new Date(quotation.quotation_valid_until).toLocaleDateString("en-IN")}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-2 text-xs text-stone-600">
        <span className="font-bold uppercase tracking-wider text-stone-500 block">
          Your Customization Requirements
        </span>
        <p className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 leading-relaxed">
          {quotation.customization_description}
        </p>
      </div>

      {quotation.quotation_notes && (
        <div className="space-y-2 text-xs text-stone-600">
          <span className="font-bold uppercase tracking-wider text-stone-500 block">
            Quotation Terms &amp; Notes
          </span>
          <p className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 leading-relaxed">
            {quotation.quotation_notes}
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="pt-2 flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={() => handleDecision("approve")}
          disabled={submitting}
          className="flex-1 bg-[#D95D1E] hover:bg-[#BF4E15] text-white py-3.5 px-6 rounded-full text-xs font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {submitting && <Loader2 size={14} className="animate-spin" />}
          <span>Approve Quotation</span>
        </button>
        <button
          type="button"
          onClick={() => handleDecision("reject")}
          disabled={submitting}
          className="px-6 py-3.5 rounded-full border border-stone-300 text-stone-700 hover:bg-stone-100 text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50 cursor-pointer"
        >
          Decline
        </button>
      </div>
    </div>
  );
}
