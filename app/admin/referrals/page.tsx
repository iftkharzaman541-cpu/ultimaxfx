"use client";

import React from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminReferralsView from "../../../components/admin/AdminReferralsView";


export default function Page() {
  return (
    <AdminShell activeId="referrals">
      {({ data }) => <AdminReferralsView data={data} />}
    </AdminShell>
  );
}
