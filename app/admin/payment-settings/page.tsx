"use client";

import AdminShell from "@/components/admin/AdminShell";
import AdminPaymentSettingsView from "@/components/admin/AdminPaymentSettingsView";

export default function AdminPaymentSettingsPage() {
  return (
    <AdminShell activeId={"payment-settings" as any}>
      {() => <AdminPaymentSettingsView />}
    </AdminShell>
  );
}
