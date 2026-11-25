"use client";

import React from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminVerificationsView from "../../../components/admin/AdminVerificationsView";


export default function Page() {
  return (
    <AdminShell activeId="verifications">
      {({ data, refresh, notify }) => (
        <AdminVerificationsView data={data} refresh={refresh} notify={notify} />
      )}
    </AdminShell>
  );
}
