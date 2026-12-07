
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock3,
  Search,
} from "lucide-react";
import { blogArticles } from "@/data/blog";

export const Route = createFileRoute("/blog")({
  head: () => ({
    meta: [
      { title: "Zealex Insights | Digital Finance Guides & Resources" },
      {
        name: "description",
        content:
          "Explore practical guides from Zealex on gift card exchange, cryptocurrency, virtual dollar cards, digital payments and eSIM services in Nigeria.",
      },
      { name: "robots", content: "index, follow" },
      {
        property: "og:title",
        content: "Zealex Insights | Guides for Smarter Digital Finance",
      },
      {
        property: "og:description",
        content:
          "Helpful guides and insights on gift cards, cryptocurrency, digital payments and eSIM services.",
      },
      {
        property: "og:url",
        content: "https://www.zealexexchange.com/blog",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://www.zealexexchange.com/blog",
      },
    ],
  }),
  component: BlogPage,
});

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function BlogPage() {
  const featuredArticle = blogArticles[0];
  const remainingArticles = blogArticles.slice(1);

  return (
    <main className="min-h-screen bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 via-transparent to-transparent" />

        <div className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-3xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-600">
              <BookOpen size={16} />
              The Zealex Knowledge Hub
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Insights for
              <span className="block text-amber-500">
                smarter digital finance.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-8 text-muted-foreground sm:text-lg">
              Practical guides, useful explanations and insights to help you
              make more informed decisions about gift cards, cryptocurrency,
              digital payments and eSIM connectivity.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <BookOpen size={16} />
                {blogArticles.length} articles
              </span>
              <span className="text-border">•</span>
              <span>Useful knowledge. Clear explanations.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Featured article */}
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="mb-7 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">
              Featured guide
            </p>
            <h2 className="mt-2 text-2xl font-bold text-foreground">
              Start here
            </h2>
          </div>
        </div>

        <Link
          to="/blog/$slug"
          params={{ slug: featuredArticle.slug }}
          className="group grid overflow-hidden rounded-3xl border border-border bg-card transition-all duration-300 hover:border-amber-500/50 hover:shadow-xl md:grid-cols-2"
        >
          <div className="flex min-h-64 items-center justify-center bg-gradient-to-br from-neutral-950 via-neutral-900 to-amber-950 p-10">
            <div className="max-w-sm text-center">
              <span className="text-sm font-semibold uppercase tracking-[0.25em] text-amber-400">
                ZEALEX INSIGHTS
              </span>
              <div className="mt-5 text-5xl font-bold text-white sm:text-6xl">
                Z<span className="text-amber-400">.</span>
              </div>
              <p className="mt-4 text-sm tracking-wide text-neutral-300">
                Knowledge for your next move.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-center p-7 sm:p-10">
            <span className="w-fit rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-600">
              {featuredArticle.category}
            </span>

            <h2 className="mt-5 text-2xl font-bold leading-tight text-foreground transition-colors group-hover:text-amber-600 sm:text-3xl">
              {featuredArticle.title}
            </h2>

            <p className="mt-4 leading-7 text-muted-foreground">
              {featuredArticle.excerpt}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} />
                {formatDate(featuredArticle.publishedAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 size={14} />
                {featuredArticle.readTime}
              </span>
            </div>

            <span className="mt-8 inline-flex items-center gap-2 font-semibold text-amber-600">
              Read article
              <ArrowRight
                size={17}
                className="transition-transform group-hover:translate-x-1"
              />
            </span>
          </div>
        </Link>
      </section>

      {/* Article collection */}
      <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">
              Explore our library
            </p>
            <h2 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
              Latest insights
            </h2>
            <p className="mt-2 text-muted-foreground">
              Explore practical guides across our service categories.
            </p>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {remainingArticles.map((article, index) => (
            <Link
              key={article.slug}
              to="/blog/$slug"
              params={{ slug: article.slug }}
              className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-amber-500/50 hover:shadow-lg"
            >
              <div className="flex h-44 items-center justify-center bg-gradient-to-br from-neutral-950 via-neutral-900 to-amber-950">
                <div className="text-center">
                  <span className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-400">
                    ZEALEX INSIGHTS
                  </span>
                  <div className="mt-3 text-4xl font-bold text-white">
                    0{index + 2}
                    <span className="text-amber-400">.</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-6">
                <span className="w-fit rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-600">
                  {article.category}
                </span>

                <h3 className="mt-4 text-xl font-bold leading-snug text-foreground transition-colors group-hover:text-amber-600">
                  {article.title}
                </h3>

                <p className="mt-3 flex-1 text-sm leading-7 text-muted-foreground">
                  {article.excerpt}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
                  <span>{formatDate(article.publishedAt)}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 size={13} />
                    {article.readTime}
                  </span>
                </div>

                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-amber-600">
                  Read article
                  <ArrowRight
                    size={16}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Service CTA */}
      <section className="border-t border-border bg-muted/30">
        <div className="mx-auto max-w-5xl px-5 py-16 text-center sm:px-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">
            Explore Zealex
          </p>
          <h2 className="mt-3 text-3xl font-bold text-foreground">
            Knowledge is just the beginning.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl leading-7 text-muted-foreground">
            Explore the digital financial services and options available
            through Zealex Exchange.
          </p>
          <a
            href="/"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-semibold text-black transition-colors hover:bg-amber-400"
          >
            Explore Zealex Exchange
            <ArrowRight size={17} />
          </a>
        </div>
      </section>
    </main>
  );
}
