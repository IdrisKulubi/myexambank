import Header from "@/components/Header";
import Benefits from "@/components/home/Benefits";
import Footer from "@/components/home/Footer";
import FooterHero from "@/components/home/FooterHero";
import Hero from "@/components/home/Hero";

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
