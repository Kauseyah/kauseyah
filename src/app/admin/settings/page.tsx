import { createClient as createAdminClient } from "@supabase/supabase-js";
import SettingsForm from "./SettingsForm";
import NotificationSettingsPanel from "@/components/admin/NotificationSettingsPanel";
import { getNotificationSystemStatus } from "@/lib/notifications";

export default async function AdminSettings() {
  const supabase = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  
  // Fetch the single settings row & notification channel status
  const [{ data: settings }, notificationStatus] = await Promise.all([
    supabase.from('store_settings').select('*').limit(1).single(),
    getNotificationSystemStatus(),
  ]);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Store Settings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage your global store configurations, contact information, and social links.
        </p>
      </div>

      <SettingsForm initialSettings={settings} />
      <NotificationSettingsPanel status={notificationStatus} />
    </div>
  );
}
