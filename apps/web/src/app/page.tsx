import type { Metadata } from "next";
import Header from "@/components/Header";
import Benefits from "@/components/home/Benefits";
import Footer from "@/components/home/Footer";
import FooterHero from "@/components/home/FooterHero";
import Hero from "@/components/home/Hero";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  absoluteTitle: "MyExamHub — Strathmore University past papers, exams and CATs",
  path: "/",
});

export default function Home() {
  return (
    <main>
      <Header />
      <Hero />
      <Benefits />
      <FooterHero />
      <Footer />
    </main>
  );
}
