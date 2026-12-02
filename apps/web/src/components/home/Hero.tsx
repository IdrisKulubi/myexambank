import Link from "next/link";
import HeroGraphic from "./HeroGraphic";
import StoreBadges from "../app/StoreBadges";

const Hero = () => {
  return (
    <section className="bg_image">
      <div className="container py-16 sm:py-36 px-6 sm:px-0">
        <div className="flex flex-wrap justify-between items-center">
          <div className="">
            <h2 className="font-montserrat pb-7 sm:pb-[26px] text-black text-[44px] sm:text-[75px] not-italic font-medium leading-[111.3%] tracking-[-1.1px] sm:tracking-[-1.875px]">
              Every Strathmore <br /> past paper, searchable
            </h2>
            <p className="font-montserrat sm:pb-16 max-w-[680px] text-black text-xl sm:text-3xl not-italic font-normal leading-[103.3%] tracking-[-0.5px] sm:tracking-[-0.75px] pb-11">
              Search past exams and CATs by course code or name, then open the
              PDF instantly. No more hunting through group chats or the School ExamBank🥴
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link href={"/papers"}>
                <button className="button gap-2.5 px-8 py-4 font-montserrat text-white text-xl sm:text-3xl not-italic font-semibold leading-[90.3%] tracking-[-0.5px] sm:tracking-[-0.75px]">
                  Find a paper
                </button>
              </Link>
              <Link
                href={"/upload"}
                className="rounded-lg border-2 border-primary bg-white/70 px-8 py-[14px] font-montserrat text-primary text-xl sm:text-3xl not-italic font-semibold leading-[90.3%] tracking-[-0.5px] sm:tracking-[-0.75px] transition-colors hover:bg-white"
              >
                Upload a paper
              </Link>
            </div>
            <p className="font-montserrat pt-4 text-[#475467] text-base sm:text-lg">
              Got a paper that&apos;s missing? Upload it and help other students.
            </p>
            <StoreBadges size="lg" className="pt-8" />
            {/* StoreBadges renders nothing until NEXT_PUBLIC_IOS_APP_URL / NEXT_PUBLIC_ANDROID_APP_URL are set. */}
          </div>
          <div className="max-w-[570px] w-full mt-10 sm:mt-0">
            <HeroGraphic />
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
