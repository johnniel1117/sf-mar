'use client'

import React from 'react'

export default function LogoGridBackground() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {/* Large Haier watermark behind SF Express */}
      {/* <img
        src="/haier3.png"
        alt="Haier"
        className="
          absolute left-[23%] top-1/2 -translate-x-1/2 -translate-y-1/2
          opacity-[0.10] brightness-0 invert object-contain
          w-[640px] h-[460px]
          sm:w-[620px] sm:h-[360px]
          md:w-[760px] md:h-[430px]
          lg:w-[900px] lg:h-[500px]
        "
      /> */}

      {/* Center watermark — SF Express */}
      <img
        src="/sf-express.png"
        alt="SF Express"
        className="
          absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2
          z-10 opacity-[0.50] grayscale brightness-0 invert object-contain
          w-[min(55dvh,55vw)] h-[min(55dvh,55vw)]
          sm:w-[min(48dvh,48vw)] sm:h-[min(48dvh,48vw)]
          lg:w-[min(58dvh,55vw)] lg:h-[min(58dvh,55vw)]
        "
      />
    </div>
  )
}