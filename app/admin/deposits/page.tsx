"use client";

import React from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminDepositsView from "../../../components/admin/AdminDepositsView";


export default function Page() {
  return (
    <AdminShell activeId="deposits">
      {({ data, refresh, notify }) => (
        <AdminDepositsView data={data} refresh={refresh} notify={notify} />
      )}
    </AdminShell>
  );
}
