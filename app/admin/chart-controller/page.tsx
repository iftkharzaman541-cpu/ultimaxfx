"use client";

import React from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminChartControllerView from "../../../components/admin/AdminChartControllerView";

export default function Page() {
  return (
    <AdminShell activeId="chart-controller">
      {({ data, refresh, notify }) => (
        <AdminChartControllerView data={data} refresh={refresh} notify={notify} />
      )}
    </AdminShell>
  );
}
