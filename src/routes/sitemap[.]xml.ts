
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

const BASE_URL = "https://www.zealexexchange.com";

interface SitemapEntry {
  path: string;
  changefreq: "weekly" | "monthly";
  priority: string;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries: SitemapEntry[] = [
          // Main website
          { path: "/", changefreq: "weekly", priority: "1.0" },

          // Core services
          { path: "/gift-card-exchange", changefreq: "weekly", priority: "0.9" },
          { path: "/crypto-to-naira", changefreq: "weekly", priority: "0.9" },
          { path: "/virtual-dollar-card", changefreq: "monthly", priority: "0.9" },
          { path: "/bill-payments", changefreq: "monthly", priority: "0.8" },
          { path: "/esim", changefreq: "monthly", priority: "0.8" },

          // Zealex Insights
          { path: "/blog", changefreq: "weekly", priority: "0.9" },

          // Articles
          {
            path: "/blog/how-to-sell-gift-cards-in-nigeria",
            changefreq: "monthly",
            priority: "0.8",
          },
          {
            path: "/blog/how-to-convert-cryptocurrency-to-naira",
            changefreq: "monthly",
            priority: "0.8",
          },
          {
            path: "/blog/virtual-dollar-cards-how-they-work",
            changefreq: "monthly",
            priority: "0.8",
          },
          {
            path: "/blog/choose-a-reliable-gift-card-exchange-platform",
            changefreq: "monthly",
            priority: "0.8",
          },
          {
            path: "/blog/what-is-an-esim-and-how-does-it-work",
            changefreq: "monthly",
            priority: "0.8",
          },
        ];

        const urls = entries.map((entry) =>
          [
            "  <url>",
            `    <loc>${BASE_URL}${entry.path}</loc>`,
            `    <changefreq>${entry.changefreq}</changefreq>`,
            `    <priority>${entry.priority}</priority>`,
            "  </url>",
          ].join("\n"),
        );

        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls,
          "</urlset>",
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
