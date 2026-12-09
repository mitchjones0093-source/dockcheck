import React, { Suspense } from "react";
import { AuditWorkstation } from "@/components/AuditWorkstation";

export default function AuditPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#080a0f] text-sm text-[#8b96b0]">
          Loading DockCheck workstation...
        </div>
      }
    >
      <AuditWorkstation />
    </Suspense>
  );
}
