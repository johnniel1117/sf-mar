
"use client";

import { useId } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight } from "lucide-react";

type RecapButtonProps = {
  onClick: () => void;
  period?: string;
  className?: string;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function RecapButton({
  onClick,
  period,
  className = "",
}: RecapButtonProps) {
  const shouldReduceMotion = useReducedMotion();
  const rawId = useId().replace(/:/g, "");
  const gradientId = `recap-gradient-${rawId}`;

  const now = new Date();

  const isYearOverride = period ? /^\d{4}$/.test(period) : false;
  const isYearInReview = isYearOverride || now.getMonth() === 0;

  const displayPeriod = period
    ? period
    : isYearInReview
      ? String(now.getFullYear() - 1)
      : MONTHS[now.getMonth() - 1];

  const displayLabel = isYearInReview ? "YEAR IN REVIEW" : "MONTHLY RECAP";

  const containerVariants: Variants = {
    rest: { y: 0, scale: 1 },
    hover: { y: -3, scale: 1.015 },
    tap: { y: 0, scale: 0.985 },
  };

  const visualVariants: Variants = {
    rest: { rotate: 0, scale: 1 },
    hover: { rotate: -5, scale: 1.08 },
  };

  const arrowVariants: Variants = {
    rest: { x: 0 },
    hover: { x: 4 },
  };

  return (
    <motion.button
      type="button"
      onClick={onClick}
      variants={containerVariants}
      initial="rest"
      animate="rest"
      whileHover={shouldReduceMotion ? undefined : "hover"}
      whileTap={shouldReduceMotion ? undefined : "tap"}
      className={`group relative isolate flex h-[74px] w-[280px] items-center overflow-hidden rounded-[22px] border border-white/10 bg-[#160d2b] px-4 text-left shadow-[0_8px_30px_rgba(20,8,45,0.3)] transition-shadow duration-300 ] ${className}`}
      aria-label={`Open ${displayLabel.toLowerCase()} for ${displayPeriod}`}
    >
      {/* Background */}
      <div className="absolute inset-0 -z-20 bg-gradient-to-br from-[#241044] via-[#190d32] to-[#10091f]" />

     
      {/* Abstract wrapped visual */}
      <motion.div
        variants={visualVariants}
        transition={{ type: "spring", stiffness: 180, damping: 18 }}
        className="pointer-events-none absolute -right-3 -top-7 h-[110px] w-[120px]"
      >
        <svg
          viewBox="0 0 140 120"
          className="h-full w-full"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="15" y1="10" x2="125" y2="110">
              <stop offset="0%" stopColor="#D6A5FF" />
              <stop offset="40%" stopColor="#9B55FF" />
              <stop offset="100%" stopColor="#5424C8" />
            </linearGradient>

            
          </defs>

          {/* Large curved layers */}
          <path
            d="M40 -15C80 -4 115 20 137 55C151 78 135 112 108 126C126 91 111 62 88 42C67 24 48 11 40 -15Z"
            fill="#6F35D5"
            opacity="0.45"
          />

          <path
            d="M61 -15C101 8 129 35 141 69C150 94 130 116 104 126C119 97 104 72 83 52C65 35 54 13 61 -15Z"
            fill={`url(#${gradientId})`}
          />

          <path
            d="M88 -9C116 13 139 40 143 68C145 91 128 111 108 120C128 91 115 67 97 49C82 34 76 13 88 -9Z"
            fill="#C99BFF"
            opacity="0.28"
          />

          {/* Curved highlight */}
         


          {/* Small decorative dots */}
          <circle cx="32" cy="75" r="2" fill="#E8D5FF" opacity="0.8" />
          <circle cx="47" cy="92" r="1.5" fill="#C99BFF" />
          <circle cx="117" cy="24" r="2" fill="#F0DFFF" />
        </svg>
      </motion.div>

      {/* Floating sparkles */}
      <div className="pointer-events-none absolute right-[90px] top-[13px] text-[#DAB9FF] opacity-80">
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor">
          <path d="M10 0L12.1 7.9 20 10 12.1 12.1 10 20 7.9 12.1 0 10 7.9 7.9 10 0Z" />
        </svg>
      </div>

      <div className="pointer-events-none absolute right-[36px] bottom-[15px] text-[#B98AFF] opacity-70">
        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="currentColor">
          <path d="M6 0L7.2 4.8 12 6 7.2 7.2 6 12 4.8 7.2 0 6 4.8 4.8 6 0Z" />
        </svg>
      </div>

      {/* Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-center gap-[5px]">
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-bold tracking-[0.2em] text-[#C5A3F9]">
            {displayLabel}
          </span>

          <span className="h-px w-5 bg-gradient-to-r from-[#A66AFF]/80 to-transparent" />
        </div>

        <div className="flex items-baseline gap-2">
          <span className="max-w-[175px] truncate text-[27px] font-black leading-none tracking-[-0.06em] text-white">
            {displayPeriod}
          </span>

          <span className="text-[9px] font-semibold tracking-[0.16em] text-[#A98ACF]">
            RECAP
          </span>
        </div>
      </div>

      {/* Open button indicator */}
      <motion.div
        variants={arrowVariants}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        className="relative z-10 ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white/90 backdrop-blur-sm transition-colors duration-300 group-hover:border-white/30 group-hover:bg-white/[0.16]"
      >
        <ArrowRight size={15} strokeWidth={2.2} />
      </motion.div>

      {/* Bottom accent */}
      <div className="pointer-events-none absolute bottom-0 left-5 right-5 h-px bg-gradient-to-r from-transparent via-[#A66AFF]/40 to-transparent" />
    </motion.button>
  );
}

