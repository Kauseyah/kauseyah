import Link from "next/link";
import { ArrowLeft, Sparkles, User, Image as ImageIcon, History } from "lucide-react";
import { getAdminCustomOrderById } from "@/app/actions/custom-order-actions";
import CustomOrderAdminDetailClient from "@/components/admin/CustomOrderAdminDetailClient";

export const dynamic = "force-dynamic";

export default async function AdminCustomOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { request, signedImages, history, error } = await getAdminCustomOrderById(id);

  if (error || !request) {
    return (
      <div className="p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Custom Order Not Found</h1>
        <p className="text-sm text-slate-400">{error || "Unable to load request."}</p>
        <Link href="/admin/custom-orders" className="text-orange-400 hover:underline text-sm">
          Return to Custom Orders
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-6xl mx-auto pb-12">
      <div className="flex items-center gap-4">
        <Link
          href="/admin/custom-orders"
          className="p-2 rounded-lg hover:bg-slate-800 transition-colors text-slate-400 hover:text-white"
        >
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
            <span>{request.request_number}</span>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-orange-950/50 text-orange-300 border border-orange-500/30">
              {String(request.status).replace(/_/g, " ")}
            </span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Submitted on {new Date(request.created_at).toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Customer & Product Details */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Sparkles size={17} className="text-orange-400" />
              Customization Requirements
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Product</span>
                <span className="text-white font-semibold text-sm">{request.product_name_snapshot}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Requested Quantity</span>
                <span className="text-white font-semibold text-sm">{request.quantity}</span>
              </div>
              {request.preferred_size && (
                <div>
                  <span className="text-slate-500 block">Preferred Size</span>
                  <span className="text-slate-200">{request.preferred_size}</span>
                </div>
              )}
              {request.preferred_color && (
                <div>
                  <span className="text-slate-500 block">Preferred Colour</span>
                  <span className="text-slate-200">{request.preferred_color}</span>
                </div>
              )}
              {request.preferred_design && (
                <div>
                  <span className="text-slate-500 block">Preferred Design / Motif</span>
                  <span className="text-slate-200">{request.preferred_design}</span>
                </div>
              )}
              {request.preferred_material && (
                <div>
                  <span className="text-slate-500 block">Preferred Material</span>
                  <span className="text-slate-200">{request.preferred_material}</span>
                </div>
              )}
            </div>

            <div className="pt-2">
              <span className="text-xs text-slate-500 block mb-1">Description</span>
              <p className="text-sm text-slate-200 bg-slate-950 border border-slate-800 rounded-lg p-3.5 leading-relaxed">
                {request.customization_description}
              </p>
            </div>

            {request.other_specifications && (
              <div>
                <span className="text-xs text-slate-500 block mb-1">Additional Specifications</span>
                <p className="text-xs text-slate-300 bg-slate-950 border border-slate-800 rounded-lg p-3">
                  {request.other_specifications}
                </p>
              </div>
            )}
          </div>

          {/* Private Reference Images (Authorized Signed URLs) */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ImageIcon size={17} className="text-orange-400" />
              Customer Reference Images (Private Bucket)
            </h2>
            {signedImages && signedImages.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {signedImages.map((img, idx) => (
                  <a
                    key={img.path}
                    href={img.signedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative aspect-square rounded-xl overflow-hidden border border-slate-700 bg-slate-950 hover:border-orange-500 transition-colors"
                  >
                    <img
                      src={img.signedUrl}
                      alt={`Reference ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No reference images were uploaded.</p>
            )}
          </div>

          {/* Customer Contact */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-2 text-sm text-slate-300">
            <h2 className="text-base font-semibold text-white flex items-center gap-2 mb-2">
              <User size={17} className="text-slate-400" />
              Customer Information
            </h2>
            <p className="font-bold text-white">{request.customer_name}</p>
            <p>{request.customer_email}</p>
            <p>{request.customer_phone}</p>
            <p className="text-xs text-slate-400 pt-1">
              Destination: {request.destination_country || "IN"}{" "}
              {request.is_international ? "(International)" : "(Domestic)"}
            </p>
          </div>

          {/* Status History */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 space-y-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <History size={17} className="text-slate-400" />
              Status History
            </h2>
            {history && history.length > 0 ? (
              <div className="space-y-2.5">
                {history.map((h: any) => (
                  <div
                    key={h.id}
                    className="text-xs bg-slate-950 border border-slate-800 rounded-lg p-3 flex justify-between gap-4"
                  >
                    <div>
                      <span className="font-bold text-white uppercase">
                        {h.previous_status ? `${h.previous_status} → ` : ""}
                        {h.new_status}
                      </span>
                      {h.notes && <p className="text-slate-400 mt-0.5">{h.notes}</p>}
                    </div>
                    <span className="text-slate-500 shrink-0">
                      {new Date(h.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No status history recorded yet.</p>
            )}
          </div>
        </div>

        {/* Right Column: Quotation & Status Management */}
        <div>
          <CustomOrderAdminDetailClient request={request} />
        </div>
      </div>
    </div>
  );
}
