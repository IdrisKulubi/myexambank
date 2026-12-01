import type { Metadata } from "next";
import Header from "@/components/Header";
import FeatureRequestsAdmin from "@/components/admin/FeatureRequestsAdmin";

export const metadata: Metadata = {
  title: "Feature requests — MyExamHub admin",
  robots: { index: false },
};

export default function FeatureRequestsAdminPage() {
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="container max-w-3xl px-4 py-8 sm:py-12">
        <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
          Feature requests
        </h1>
        <p className="mt-2 font-montserrat text-gray-600">What students would like to see on MyExamHub.</p>
        <div className="mt-8">
          <FeatureRequestsAdmin />
        </div>
      </div>
    </main>
  );
}
