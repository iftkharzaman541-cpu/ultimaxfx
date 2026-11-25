"use client";

import React from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminWithdrawalsView from "../../../components/admin/AdminWithdrawalsView";


export default function Page() {
  return (
    <AdminShell activeId="withdrawals">
      {({ data, refresh, notify }) => (
        <AdminWithdrawalsView data={data} refresh={refresh} notify={notify} />
      )}
    </AdminShell>
  );
}
