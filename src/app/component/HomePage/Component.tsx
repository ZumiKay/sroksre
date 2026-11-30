"use client";
import { Button, Card, Skeleton } from "@heroui/react";
import { AnimatePresence, motion } from "framer-motion";

import { CSSProperties, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { Orderpricetype } from "@/src/types/order.type";

export const BannerSkeleton = () => {
  return (
    <Card
      className="w-87.5 h-67.5 space-y-5 p-4 max-small_phone:w-68.75 bg-linear-to-br from-gray-100 to-gray-200 border border-gray-200 shadow-lg"
      style={{ backgroundColor: "transparent" }}
      radius="lg"
    >
      <Skeleton className="rounded-xl">
        <div className="h-50 rounded-xl bg-linear-to-r from-gray-200 via-gray-300 to-gray-200 animate-pulse"></div>
      </Skeleton>
      <div className="space-y-3">
        <Skeleton className="w-4/5 rounded-lg">
          <div className="h-4 w-full rounded-lg bg-linear-to-r from-gray-200 via-gray-300 to-gray-200 animate-pulse"></div>
        </Skeleton>
        <Skeleton className="w-3/5 rounded-lg">
          <div className="h-3 w-full rounded-lg bg-linear-to-r from-gray-200 via-gray-300 to-gray-200 animate-pulse"></div>
        </Skeleton>
      </div>
    </Card>
  );
};

interface bannerprops {
  type?: "slide" | "banner";
  data: {
    img: string;
    name?: string;
    link?: string;
  }[];
}

export const SlideShow = (props: bannerprops) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const router = useRouter();

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % props.data.length);
    }, 10000); // 5 seconds per slide

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [props.data.length]);

  const handleIndicatorClick = (index: number) => {
    setCurrentSlide(index);

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    intervalRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % props.data.length);
    }, 10000);
  };

  const handleNavigate = (side: "next" | "prev") => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    intervalRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % props.data.length);
    }, 10000);

    if (side === "next") {
      setCurrentSlide((prev) => (prev + 1) % props.data.length);
    } else {
      setCurrentSlide((prev) =>
        prev === 0 ? props.data.length - 1 : prev - 1,
      );
    }
  };

  return (
    <div className="banner__container w-full max-w-[142vh] mx-auto h-fit relative overflow-x-hidden shadow-2xl rounded-2xl">
      <div className="w-full aspect-video relative overflow-hidden">
        <AnimatePresence initial={false} mode="wait">
          {props.data.map(
            (data, idx) =>
              idx === currentSlide && (
                <div key={idx} className="w-full h-full relative">
                  <motion.div
                    initial={{ opacity: 0, scale: 1.1 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 1.2, ease: "easeOut" }}
                    className="absolute inset-0 overflow-hidden bg-gray-900"
                  >
                    <Image
                      alt={data.name ?? `Slide ${idx + 1}`}
                      src={data.img}
                      preload={true}
                      fill
                      sizes="90vw"
                      className="object-cover object-center"
                    />
                  </motion.div>
                  {/* Gradient overlay for better text readability */}
                  <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
                  <motion.h3
                    initial={{ left: "10px", opacity: 0 }}
                    animate={{ left: "5%", opacity: 1 }}
                    transition={{
                      duration: 1.5,
                      ease: "easeInOut",
                      delay: 0.3,
                    }}
                    onClick={() =>
                      data.link && (window.location.href = data.link)
                    }
                    className="title w-[80%] cursor-pointer text-lg sm:text-4xl md:text-5xl text-white font-bold absolute bottom-3 sm:bottom-12 left-3 sm:left-8 drop-shadow-2xl hover:text-blue-300 transition-colors duration-300 line-clamp-2"
                  >
                    {data.name}
                  </motion.h3>
                </div>
              ),
          )}
        </AnimatePresence>
      </div>

      <div className="control_item h-fit min-h-15 w-full flex flex-row justify-between items-center bg-linear-to-r from-gray-800 via-gray-700 to-gray-800 flex-wrap px-4 py-2 shadow-lg">
        {props.data[currentSlide].link && (
          <Button
            className="bg-linear-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold max-w-md rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105"
            size="lg"
            onPress={() =>
              router.replace(props.data[currentSlide].link as string)
            }
          >
            <span className="flex items-center gap-2">
              Learn More
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </span>
          </Button>
        )}
        <div className="indicator justify-end w-full flex flex-row gap-x-2 pr-2">
          {props.data.map((data, idx) => (
            <div
              key={idx}
              onClick={() => handleIndicatorClick(idx)}
              className="w-12.5 h-12.5 flex flex-col justify-center cursor-pointer group"
            >
              <Image
                className={`object-cover w-11 h-11 rounded-lg transition-all duration-300 ${
                  currentSlide === idx
                    ? "border-3 border-blue-400 ring-2 ring-blue-300 ring-offset-2 ring-offset-gray-800 shadow-lg scale-110"
                    : "border-2 border-gray-600 opacity-60 hover:opacity-100 hover:border-gray-400 hover:scale-105"
                }`}
                src={data.img}
                alt={data.name ?? `slide${idx}`}
                width={200}
                height={200}
              />
              {currentSlide === idx && (
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: "44px" }}
                  transition={{ duration: 10, ease: "linear" }}
                  className="h-0.75 bg-linear-to-r from-blue-400 via-blue-500 to-blue-400 rounded-full shadow-lg mt-1"
                ></motion.span>
              )}
            </div>
          ))}
        </div>
      </div>
      <div
        className="w-fit h-fit absolute top-[45%] cursor-pointer left-2 sm:left-4 transition-all opacity-70 hover:scale-110 hover:opacity-100 active:scale-95 z-10"
        onClick={() => handleNavigate("prev")}
      >
        <div className="arrow text-[28px] grid place-content-center bg-linear-to-br from-gray-900 to-black backdrop-blur-xs border-2 border-white/30 w-9 h-9 sm:w-15 sm:h-15 rounded-full text-white shadow-2xl hover:shadow-blue-500/50 transition-all duration-300 hover:border-blue-400">
          <svg
            className="w-4 h-4 sm:w-6 sm:h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={3}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </div>
      </div>
      <div
        className="w-fit h-fit absolute top-[45%] cursor-pointer right-2 sm:right-4 transition-all opacity-70 hover:scale-110 hover:opacity-100 active:scale-95 z-10"
        onClick={() => handleNavigate("next")}
      >
        <div className="arrow text-[28px] grid place-content-center bg-linear-to-br from-gray-900 to-black backdrop-blur-xs border-2 border-white/30 w-9 h-9 sm:w-15 sm:h-15 rounded-full text-white shadow-2xl hover:shadow-blue-500/50 transition-all duration-300 hover:border-blue-400">
          <svg
            className="w-4 h-4 sm:w-6 sm:h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={3}
              d="M9 5l7 7-7 7"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};

type CategoryBannerSize = "small" | "normal";

/** Image shape per banner size: Normal is 16:9, Small is cropped at 4:3 */
const CATEGORY_RATIO: Record<CategoryBannerSize, number> = {
  normal: 16 / 9,
  small: 4 / 3,
};

interface CategoryItem {
  image: {
    url: string;
    name: string;
  };
  name: string;
  link?: string;
  size?: CategoryBannerSize;
}

const CategoryCard = ({ data }: { data: CategoryItem }) => {
  const ratio = CATEGORY_RATIO[data.size ?? "normal"];

  const content = (
    <>
      <Image
        fill
        sizes="(min-width: 1024px) 50vw, 90vw"
        className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        src={data.image.url}
        alt={data.image.name || data.name}
      />
      <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
        <h3 className="text-lg sm:text-2xl font-extrabold text-white leading-tight drop-shadow-md line-clamp-2">
          {data.name}
        </h3>
        {data.link && (
          <span className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center transition-all duration-300 sm:opacity-0 sm:translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100">
            <svg
              className="w-4 h-4 sm:w-5 sm:h-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </span>
        )}
      </div>
    </>
  );

  const cardClass =
    "group relative block w-full h-full rounded-2xl overflow-hidden bg-gray-200 shadow-md hover:shadow-xl transition-shadow duration-300 outline-none focus-visible:ring-4 focus-visible:ring-blue-300";

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      style={{
        flex: `${ratio} 1 calc(${ratio} * var(--row-h))`,
        maxWidth: `calc(${ratio} * var(--row-h) * 1.6)`,
        aspectRatio: `${ratio}`,
      }}
      className="cate_card min-w-0"
    >
      {data.link ? (
        <Link href={data.link} className={cardClass}>
          {content}
        </Link>
      ) : (
        <div className={cardClass}>{content}</div>
      )}
    </motion.div>
  );
};

interface CategoryContainerProps {
  name?: string;
  data: CategoryItem[];
}

export const CategoryContainer = ({ name, data }: CategoryContainerProps) => {
  return (
    <section className="w-full h-fit flex flex-col gap-6">
      {name && (
        <h2 className="title w-full text-2xl sm:text-4xl text-left text-gray-900 font-black flex items-center gap-3">
          <span className="w-1.5 sm:w-2 h-7 sm:h-10 bg-linear-to-b from-blue-500 to-purple-600 rounded-full shrink-0" />
          {name}
        </h2>
      )}

      {/* Row height for the justified layout, per screen size */}
      <div className="categories w-full flex flex-row flex-wrap justify-center gap-3 sm:gap-4 [--row-h:11rem] sm:[--row-h:12.5rem] lg:[--row-h:16rem]">
        {data.map((cate, idx) => (
          <CategoryCard key={idx} data={cate} />
        ))}
      </div>
    </section>
  );
};

interface BannerProps {
  data: {
    image: {
      url: string;
      name: string;
    };
    name: string;
    link?: string;
  };
  style?: CSSProperties;
}

export const Banner: React.FC<BannerProps> = (props) => {
  const { name, link, image } = props.data;
  const hasText = !!name || !!link;
  return (
    <div
      key={name}
      style={props.style}
      className="w-full max-w-[142vh] mx-auto aspect-video overflow-hidden bg-gray-900 relative rounded-2xl shadow-2xl"
    >
      <Image
        src={image.url}
        alt={image.name}
        preload={true}
        fill
        sizes="(min-width: 1280px) 1280px, 100vw"
        className="object-cover object-center"
      />
      {hasText && (
        // Gradient overlay for better text visibility
        <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
      )}
      {name && (
        <motion.h3
          initial={{ paddingLeft: "0px", opacity: 0 }}
          whileInView={{ paddingLeft: "20px", opacity: 1 }}
          transition={{
            duration: 1.5,
            ease: "easeOut",
          }}
          className={`w-[90%] h-fit absolute left-0 text-white font-black text-lg sm:text-4xl md:text-5xl drop-shadow-2xl line-clamp-2 ${
            link
              ? "bottom-14 sm:bottom-28 md:bottom-32"
              : "bottom-4 sm:bottom-10"
          }`}
        >
          {name}
        </motion.h3>
      )}
      {link && (
        <button
          type="button"
          onClick={() => (window.location.href = link)}
          className="absolute bottom-3 sm:bottom-10 left-4 sm:left-12.5 h-9 sm:h-12.5 px-4 sm:px-0 sm:w-55 rounded-lg sm:rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-sm sm:text-[15px] font-semibold shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5"
        >
          Learn More
        </button>
      )}
    </div>
  );
};

/** Spinner over a product card while its page is loading */
const ProductCardPending = () => {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`absolute inset-0 z-10 grid place-content-center bg-white/50 transition-opacity duration-200 ${
        pending ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <span className="w-9 h-9 rounded-full border-3 border-gray-300 border-t-gray-900 animate-spin" />
    </span>
  );
};

interface ProductCardProps {
  id: number;
  img: {
    name: string;
    url: string;
  };
  name: string;
  price: Orderpricetype;
}
export const ProductCard = (props: ProductCardProps) => {
  return (
    <Link
      href={`/product/detail/${props.id}`}
      className="card relative w-68 sm:w-80 md:w-87.5 shrink-0 h-fit flex flex-col bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-500 overflow-hidden group cursor-pointer border border-gray-100 outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
    >
      <ProductCardPending />
      <div className="relative overflow-hidden bg-gray-50">
        <Image
          src={props.img.url}
          alt={props.img.name}
          width={600}
          height={600}
          sizes="(min-width: 768px) 350px, (min-width: 640px) 320px, 272px"
          loading="lazy"
          className="w-full h-80 sm:h-110 md:h-125 object-contain transition-transform duration-700 group-hover:scale-110"
        />
        {props.price.discount && (
          <div className="absolute top-4 right-4 bg-linear-to-r from-red-500 to-red-600 text-white px-4 py-2 rounded-full font-bold text-sm shadow-lg">
            -{props.price.discount.percent}%
          </div>
        )}
      </div>

      <div className="detail w-full h-fit flex flex-col gap-y-4 p-6">
        <h3 className="text-lg font-bold w-full h-fit text-left text-gray-800 line-clamp-2 group-hover:text-blue-600 transition-colors duration-300">
          {props.name}
        </h3>
        {props.price.discount ? (
          <div className="w-full h-fit flex flex-row items-center gap-x-3 flex-wrap">
            <h3 className="font-bold text-2xl text-blue-600">
              {`$${props.price.discount.newprice?.toFixed(2)}`}
            </h3>
            <h3 className="font-normal line-through text-base text-gray-400">
              {`$${props.price.price.toFixed(2)}`}
            </h3>
            <div className="ml-auto bg-red-50 text-red-600 px-3 py-1 rounded-full text-sm font-semibold">
              Save $
              {(
                props.price.price - (props.price.discount.newprice || 0)
              ).toFixed(2)}
            </div>
          </div>
        ) : (
          <h3 className="font-bold text-2xl w-full h-fit text-blue-600">{`$${props.price.price.toFixed(
            2,
          )}`}</h3>
        )}
      </div>
    </Link>
  );
};

interface ScrollableContainerProps {
  title: string;
  items: {
    id: number;
    img: {
      url: string;
      name: string;
    };
    name: string;
    price: Orderpricetype;
  }[];
}
export const ScrollableContainer = (props: ScrollableContainerProps) => {
  const scrollref = useRef<HTMLDivElement>(null);

  const handleScroll = (pos: "left" | "right") => {
    if (scrollref.current) {
      if (pos === "left") {
        scrollref.current.scrollBy({ left: -300, behavior: "smooth" });
      } else {
        scrollref.current.scrollBy({ left: 300, behavior: "smooth" });
      }
    }
  };
  return (
    <div key={props.title} className="w-full h-fit">
      <div className="header w-full min-h-16 h-auto flex flex-row items-center justify-between bg-linear-to-r from-gray-800 via-gray-700 to-gray-800 px-4 sm:px-6 py-3 rounded-t-2xl shadow-lg gap-3">
        <h3 className="text-xl sm:text-2xl md:text-3xl text-white font-bold text-left flex items-center gap-2 sm:gap-3 truncate">
          <div className="w-1.5 h-6 sm:h-8 bg-linear-to-b from-blue-400 to-purple-600 rounded-full shrink-0"></div>
          <span className="truncate">{props.title}</span>
        </h3>
        <div className="flex flex-row items-center justify-end gap-x-2 sm:gap-x-3 select-none shrink-0">
          <div
            onClick={() => handleScroll("left")}
            className="w-fit h-fit cursor-pointer transition-all hover:scale-110 active:scale-95 group"
          >
            <div className="arrow flex items-center justify-center bg-linear-to-br from-white to-gray-100 hover:from-blue-500 hover:to-blue-600 text-gray-800 hover:text-white w-9 h-9 sm:w-11 sm:h-11 rounded-full shadow-lg hover:shadow-xl transition-all duration-300">
              <svg
                className="w-4 h-4 sm:w-5 sm:h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </div>
          </div>
          <div
            onClick={() => handleScroll("right")}
            className="w-fit h-fit cursor-pointer transition-all hover:scale-110 active:scale-95 group"
          >
            <div className="arrow flex items-center justify-center bg-linear-to-br from-white to-gray-100 hover:from-blue-500 hover:to-blue-600 text-gray-800 hover:text-white w-9 h-9 sm:w-11 sm:h-11 rounded-full shadow-lg hover:shadow-xl transition-all duration-300">
              <svg
                className="w-4 h-4 sm:w-5 sm:h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div
        className="w-full overflow-x-auto scrollbar-hide overflow-y-hidden pb-20 bg-linear-to-b from-gray-50 to-white rounded-b-2xl"
        ref={scrollref}
      >
        <div className="productlist w-fit h-fit flex flex-row items-center gap-x-6 mt-8 px-6 pb-6">
          {props.items.map((data, idx) => (
            <ProductCard
              key={idx}
              id={data.id}
              img={data.img}
              name={data.name}
              price={data.price}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
