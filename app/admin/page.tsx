"use client";

import React from "react";
import AdminShell from "../../components/admin/AdminShell";
import AdminOverviewView from "../../components/admin/AdminOverviewView";


export default function Page() {
  return (
    <AdminShell activeId="overview">
      {({ data }) => <AdminOverviewView data={data} />}
    </AdminShell>
  );
}
