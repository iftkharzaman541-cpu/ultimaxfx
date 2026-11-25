"use client";

import React from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminUsersView from "../../../components/admin/AdminUsersView";


export default function Page() {
  return (
    <AdminShell activeId="users">
      {({ data, refresh, notify }) => (
        <AdminUsersView data={data} refresh={refresh} notify={notify} />
      )}
    </AdminShell>
  );
}
