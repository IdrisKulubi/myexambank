import Link from "next/link";
import BrandMark from "./BrandMark";

interface Props {
  isMobile?: boolean;
}

const Logo = ({ isMobile }: Props) => {
  return (
    <Link href={"/"} aria-label="MyExamHub home">
      <div className="flex gap-2 items-center">
        <BrandMark className="h-9 w-9 shrink-0" />
        {!isMobile ? (
          <span className="font-montserrat text-black text-3xl sm:text-[35px] not-italic font-normal leading-[90.3%] tracking-[-0.875px]">
            MyExamHub
          </span>
        ) : null}
      </div>
    </Link>
  );
};

export default Logo;
