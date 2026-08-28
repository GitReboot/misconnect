import type { NextConfig } from "next";

/**
 * Next 16 blocks cross-origin dev-asset requests by default, so a phone hitting
 * http://<lan-ip>:3000 loads the HTML and none of the JS — the page renders and
 * then does nothing. Only affects `next dev`; production is unaffected.
 *
 * This IP changes with the network. On different wifi, read the "Network:" URL
 * that `npm run dev` prints and set DEV_ORIGIN in .env.local.
 */
const devOrigins = [process.env.DEV_ORIGIN, "172.16.104.2"].filter(
  (o): o is string => Boolean(o),
);

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,
  /**
   * Emits .next/standalone with a self-contained server.js, keeping the Cloud Run
   * image small. The 4.5MB delay aggregate is imported server-side only, so it
   * lives in the image and never reaches the browser.
   */
  output: "standalone",
};

export default nextConfig;
