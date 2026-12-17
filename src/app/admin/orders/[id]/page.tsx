import { createClient } from "@supabase/supabase-js";
import { ArrowLeft, Package, User, CreditCard, Truck, Gift, Clock, Globe, History } from "lucide-react";
import Link from "next/link";
import UpdateStatusForm from "./UpdateStatusForm";

export default async function OrderDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Fetch Order robustly without relying on foreign key joins
  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .single();

  if (order && order.user_id) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, phone")
      .eq("user_id", order.user_id)
      .single();
    order.customer = profile || null;
  }

  if (!order) {
    return (
      <div className="p-6 text-center">
        <h1 className="text-2xl font-bold mb-4">Order Not Found</h1>
        <Link href="/admin/orders" className="text-blue-600 hover:underline">Return to Orders</Link>
      </div>
    );
  }

  // Fetch Order Items
  const { data: items } = await supabase
    .from("order_items")
    .select("*, product:products(name, images)")
    .eq("order_id", id);

  // Fetch Status History (best-effort if Phase 2 migration applied)
  let history: any[] = [];
  try {
    const { data: histRows } = await supabase
      .from("order_status_history")
      .select("*")
      .eq("order_id", id)
      .order("created_at", { ascending: false });
    history = histRows || [];
  } catch {
    history = [];
  }

  // Derive order-level gift packaging charge from verified item-level variant_details
  const totalGiftCharge = items?.reduce((sum, item) => {
    const isGift = Boolean(item.variant_details?.is_gift);
    const packaging = isGift ? Boolean(item.variant_details?.gift_packaging) : false;
    if (packaging) {
      const charge = typeof item.variant_details?.gift_charge === "number"
        ? item.variant_details.gift_charge
        : (100 * item.quantity);
      return sum + charge;
    }
    return sum;
  }, 0) || 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl mx-auto pb-12">
      <div className="flex items-center gap-4">
        <Link 
          href="/admin/orders"
          className="p-2 rounded-lg hover:bg-slate-800 transition-colors text-slate-400 hover:text-white"
        >
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold font-sans text-white tracking-tight flex flex-wrap items-center gap-3">
            Order #{order.id.split('-')[0]}
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-slate-900 text-orange-300 border border-orange-500/30">
              {(order.order_type || "buy_now").replace(/_/g, " ")}
            </span>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-slate-900 text-slate-300 border border-slate-700 inline-flex items-center gap-1">
              <Globe size={11} />
              {order.shipping_scope === "international"
                ? `International (${order.destination_country || "INTL"})`
                : `Domestic (${order.destination_country || "IN"})`}
            </span>
            <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider
              ${order.order_status === 'processing' ? 'bg-blue-900/30 text-blue-400 border border-blue-500/30' : ''}
              ${order.order_status === 'shipped' ? 'bg-purple-900/30 text-purple-400 border border-purple-500/30' : ''}
              ${order.order_status === 'delivered' ? 'bg-emerald-900/30 text-emerald-400 border border-emerald-500/30' : ''}
              ${order.order_status === 'cancelled' ? 'bg-red-900/30 text-red-400 border border-red-900/50' : ''}
            `}>
              {String(order.order_status).replace(/_/g, " ")}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Placed on {new Date(order.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Order Items */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6">
            <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
              <Package size={18} className="text-slate-500" />
              Order Items
            </h2>
            <div className="divide-y divide-slate-800">
              {items?.map((item) => {
                const isGift = Boolean(item.variant_details?.is_gift);
                const packaging = isGift ? Boolean(item.variant_details?.gift_packaging) : false;
                const giftMessage = isGift ? item.variant_details?.gift_message : null;
                const giftCharge = packaging
                  ? (typeof item.variant_details?.gift_charge === "number" ? item.variant_details.gift_charge : 100 * item.quantity)
                  : 0;

                return (
                  <div key={item.id} className="py-6 flex gap-6">
                    <div className="h-32 w-32 flex-shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                      {item.product?.images?.[0] ? (
                        <img src={item.product.images[0]} alt={item.product.name} className="h-full w-full object-cover object-center" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-slate-500"><Package size={28} /></div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-center gap-2">
                      <div>
                        <div className="flex justify-between text-[20px] font-bold text-white tracking-wide">
                          <h3>{item.product?.name || 'Unknown Product'}</h3>
                          <p className="ml-4 text-[#FF6B00]">₹{item.price_at_time}</p>
                        </div>
                        {(item.order_type || item.variant_details?.order_type) === "pre_order" && (
                          <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-950/40 border border-amber-500/30 text-amber-300 text-[11px] font-semibold">
                            <Clock size={12} />
                            <span>
                              Pre-Order
                              {(item.manufacturing_days_snapshot || item.variant_details?.manufacturing_days)
                                ? ` · Mfg ~${item.manufacturing_days_snapshot || item.variant_details?.manufacturing_days}d`
                                : ""}
                              {(item.dispatch_days_snapshot || item.variant_details?.dispatch_days)
                                ? ` · Dispatch ~${item.dispatch_days_snapshot || item.variant_details?.dispatch_days}d`
                                : ""}
                            </span>
                          </div>
                        )}
                        {item.variant_details && (
                          <div className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-400">
                            {item.variant_details.color && (
                              <span className="flex items-center gap-1.5">
                                Color: {item.variant_details.color}
                                {item.variant_details.colorHex && (
                                  <span
                                    className="w-3 h-3 rounded-full border border-slate-600 inline-block"
                                    style={{ backgroundColor: item.variant_details.colorHex }}
                                  />
                                )}
                              </span>
                            )}
                            {item.variant_details.color && item.variant_details.size && <span>|</span>}
                            {item.variant_details.size && <span>Size: {item.variant_details.size}</span>}
                          </div>
                        )}

                        {/* Gift information */}
                        {isGift && (
                          <div className="mt-2.5 p-3 rounded-lg bg-slate-950 border border-[#FF6B00]/30 text-xs space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[#FF6B00] font-semibold">
                              <Gift size={14} />
                              <span>Gift Item</span>
                              {packaging ? (
                                <span className="text-slate-400 font-normal">
                                  (Handcrafted Packaging Included · ₹{giftCharge})
                                </span>
                              ) : (
                                <span className="text-slate-400 font-normal">
                                  (Message Only · Free)
                                </span>
                              )}
                            </div>
                            {giftMessage && (
                              <div className="text-slate-300 pt-0.5">
                                <span className="text-slate-500 font-medium">Card Message: </span>
                                <span className="italic text-white">&ldquo;{giftMessage}&rdquo;</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[18px] mt-1">
                        <p className="text-slate-400 font-medium">Qty: {item.quantity}</p>
                        <p className="font-bold text-white">₹{(item.quantity * item.price_at_time).toFixed(2)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            
            <div className="border-t border-slate-800 mt-4 pt-4 space-y-2">
              <div className="flex justify-between text-sm text-slate-400">
                <span>Subtotal</span>
                <span>₹{order.subtotal}</span>
              </div>
              <div className="flex justify-between text-sm text-slate-400">
                <span>Shipping</span>
                <span>₹{order.shipping_charge}</span>
              </div>
              {totalGiftCharge > 0 && (
                <div className="flex justify-between text-sm text-slate-400">
                  <span>Gift Packaging</span>
                  <span className="text-[#FF6B00] font-medium">₹{totalGiftCharge}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-medium text-white pt-2 border-t border-slate-800">
                <span>Total</span>
                <span>₹{order.total_amount}</span>
              </div>
            </div>
          </div>

          {/* Customer and Shipping Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-white mb-2 flex items-center gap-2">
                <User size={18} className="text-slate-500" />
                Customer
              </h2>
              <div className="text-sm text-slate-400">
                <p className="font-medium text-white">{order.customer?.full_name || 'Guest Checkout'}</p>
                <p>{order.customer?.email || 'No email'}</p>
                <p className="mt-2 text-slate-500 text-xs">ID: {order.user_id || 'N/A'}</p>
              </div>
            </div>

            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-white mb-2 flex items-center gap-2">
                <Truck size={18} className="text-slate-500" />
                Shipping Info
              </h2>
              <div className="text-sm text-slate-400 space-y-1">
                <p className="font-medium text-white">{order.shipping_address?.name}</p>
                <p>{order.shipping_address?.address}</p>
                <p>{order.shipping_address?.city}, {order.shipping_address?.state} {order.shipping_address?.pincode}</p>
                <p className="pt-2 flex items-center gap-2">
                  <span className="text-slate-500">Phone:</span> {order.shipping_address?.phone}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Status & History */}
        <div className="space-y-6">

          {/* Update Status Form */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6">
            <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
              <CreditCard size={18} className="text-slate-500" />
              Manage Status
            </h2>
            <UpdateStatusForm order={order} />
          </div>

          {/* Order Status History */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-sm p-6 space-y-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <History size={16} className="text-slate-500" />
              Status History
            </h2>
            {history.length > 0 ? (
              <div className="space-y-2">
                {history.map((h: any) => (
                  <div key={h.id} className="text-xs bg-slate-950 border border-slate-800 rounded-lg p-3">
                    <div className="font-bold text-white uppercase">
                      {h.previous_status ? `${h.previous_status} → ` : ""}
                      {h.new_status}
                    </div>
                    {h.notes && <p className="text-slate-400 mt-0.5">{h.notes}</p>}
                    <span className="text-[11px] text-slate-500 block mt-1">
                      {new Date(h.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No status transitions recorded yet.</p>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
