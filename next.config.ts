import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

const nextConfig: NextConfig = {
  experimental: {
    // Going back to a tab within 30 seconds is instant. Saving anything calls
    // router.refresh(), which clears this, so your own changes always show.
    staleTimes: { dynamic: 30 },
  },
};

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

export default withSerwist(nextConfig);
