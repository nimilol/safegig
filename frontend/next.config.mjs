/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { externalDir: true },
  // circuit files for TapeOut: force a download instead of showing raw text in the browser
  async headers() {
    return [
      { source: "/circuit/:file*", headers: [{ key: "Content-Disposition", value: "attachment" }] },
    ];
  }, // allow importing ../src/lib/tapeout.ts (the one TapeOut file)
  webpack: (config) => {
    config.externals.push("pino-pretty", "lokijs", "encoding");
    return config;
  },
};
export default nextConfig;
