import type { Metadata } from "next";
import Header from "@/components/Header";
import AdminShell from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Admin — MyExamHub",
  robots: { index: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
