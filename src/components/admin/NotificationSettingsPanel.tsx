import { Bell, Mail, MessageSquare, CheckCircle2, AlertTriangle } from "lucide-react";

interface NotificationStatusProps {
  status: {
    emailConfigured: boolean;
    adminEmail: string;
    whatsappConfigured: boolean;
    whatsappHasAdminNumber: boolean;
    whatsappMaskedAdminNumber: string | null;
    whatsappApiVersion: string;
    recentLogs: any[];
  };
}

const ENABLED_EVENTS = [
  "New Buy Now Order",
  "New Pre-Order",
  "New Custom Order Request",
  "Custom Order Quotation Sent",
  "Order Status Changed",
  "Pre-Order Manufacturing / Dispatch",
  "Order Shipped & Delivered",
];

export default function NotificationSettingsPanel({ status }: NotificationStatusProps) {
  return (
    <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-6">
      <div className="border-b border-slate-800 pb-4 flex items-center gap-2.5">
        <Bell size={18} className="text-orange-500" />
        <div>
          <h2 className="text-lg font-bold text-white">Order &amp; Quotation Notification Channels</h2>
          <p className="text-xs text-slate-400">
            Read-only configuration status for Email (Resend) and WhatsApp Business Cloud API. Credentials are never exposed.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white flex items-center gap-2">
              <Mail size={15} className="text-orange-400" />
              Email Channel (Resend)
            </span>
            {status.emailConfigured ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 font-bold">
                <CheckCircle2 size={11} /> Configured
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 text-amber-400 border border-amber-500/30 font-bold">
                <AlertTriangle size={11} /> Not Configured
              </span>
            )}
          </div>
          <p className="text-slate-400">
            Admin Recipient: <span className="text-slate-200 font-medium">{status.adminEmail}</span>
          </p>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white flex items-center gap-2">
              <MessageSquare size={15} className="text-emerald-400" />
              WhatsApp Cloud API ({status.whatsappApiVersion})
            </span>
            {status.whatsappConfigured ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 font-bold">
                <CheckCircle2 size={11} /> Configured
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 text-amber-400 border border-amber-500/30 font-bold">
                <AlertTriangle size={11} /> Not Configured
              </span>
            )}
          </div>
          <p className="text-slate-400">
            Admin Number:{" "}
            <span className="text-slate-200 font-medium">
              {status.whatsappMaskedAdminNumber || "Not set (WHATSAPP_ADMIN_NUMBER)"}
            </span>
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
          Enabled Notification Events
        </span>
        <div className="flex flex-wrap gap-2">
          {ENABLED_EVENTS.map((ev) => (
            <span
              key={ev}
              className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300"
            >
              {ev}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
          Recent Delivery Logs
        </span>
        {status.recentLogs.length > 0 ? (
          <div className="space-y-1.5">
            {status.recentLogs.map((log: any) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs bg-slate-950 border border-slate-800 rounded-lg px-3 py-2"
              >
                <span className="text-slate-200 font-medium">
                  [{log.channel.toUpperCase()}] {log.event_type} ({log.recipient_type})
                </span>
                <span className="text-slate-400 uppercase font-bold">{log.status}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No delivery logs recorded yet (or Phase 2 migration pending).
          </p>
        )}
      </div>
    </div>
  );
}
