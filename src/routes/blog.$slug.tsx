
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  BookOpen,
} from "lucide-react";
import { getBlogArticle, blogArticles } from "@/data/blog";

export const Route = createFileRoute("/blog/$slug")({
  head: ({ params }) => {
    const article = getBlogArticle(params.slug);

    return {
      meta: [
        {
          title: article?.seoTitle ?? "Zealex Insights | Zealex Exchange",
        },
        {
          name: "description",
          content:
            article?.description ??
            "Explore practical digital finance guides and insights from Zealex Exchange.",
        },
        { name: "robots", content: "index, follow" },
        {
          property: "og:type",
          content: "article",
        },
        {
          property: "og:title",
          content: article?.title ?? "Zealex Insights",
        },
        {
          property: "og:description",
          content:
            article?.description ??
            "Practical guides and insights from Zealex Exchange.",
        },
        {
          property: "og:url",
          content: `https://www.zealexexchange.com/blog/${params.slug}`,
        },
      ],
      links: article
        ? [
            {
              rel: "canonical",
              href: `https://www.zealexexchange.com/blog/${article.slug}`,
            },
          ]
        : [],
    };
  },
  component: BlogArticlePage,
});

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function BlogArticlePage() {
  const { slug } = Route.useParams();
  const article = getBlogArticle(slug);

  if (!article) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-5 text-center">
        <h1 className="text-3xl font-bold text-foreground">
          Article not found
        </h1>
        <p className="mt-3 text-muted-foreground">
          The article you're looking for may have been moved or is unavailable.
        </p>
        <Link
          to="/blog"
          className="mt-7 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 font-semibold text-black"
        >
          <ArrowLeft size={17} />
          Back to Zealex Insights
        </Link>
      </main>
    );
  }

  const relatedArticles = blogArticles
    .filter(
      (item) =>
        item.slug !== article.slug && item.category === article.category,
    )
    .concat(
      blogArticles.filter(
        (item) =>
          item.slug !== article.slug && item.category !== article.category,
      ),
    )
    .slice(0, 2);

  return (
    <main className="min-h-screen bg-background">
      {/* Article header */}
      <header className="border-b border-border bg-gradient-to-br from-amber-500/10 via-background to-background">
        <div className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
          <Link
            to="/blog"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-amber-600"
          >
            <ArrowLeft size={16} />
            Back to Zealex Insights
          </Link>

          <div className="mt-10">
            <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-600">
              {article.category}
            </span>

            <h1 className="mt-6 text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              {article.title}
            </h1>

            <p className="mt-6 text-base leading-8 text-muted-foreground sm:text-lg">
              {article.excerpt}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <CalendarDays size={16} />
                {formatDate(article.publishedAt)}
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock3 size={16} />
                {article.readTime}
              </span>
              <span className="inline-flex items-center gap-2">
                <BookOpen size={16} />
                Zealex Editorial
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Article body */}
      <article className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-600">
            In this guide
          </p>
          <ul className="mt-4 space-y-3">
            {article.sections.map((section, index) => (
              <li key={section.heading}>
                <a
                  href={`#section-${index + 1}`}
                  className="text-sm leading-6 text-muted-foreground transition-colors hover:text-amber-600"
                >
                  {index + 1}. {section.heading}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="prose prose-neutral mt-10 max-w-none dark:prose-invert">
          <p className="text-lg leading-8 text-foreground">
            {article.introduction}
          </p>

          {article.sections.map((section, index) => (
            <section
              key={section.heading}
              id={`section-${index + 1}`}
              className="mt-12 scroll-mt-24"
            >
              <h2 className="text-2xl font-bold tracking-tight text-foreground">
                {section.heading}
              </h2>

              {section.paragraphs.map((paragraph, paragraphIndex) => (
                <p
                  key={paragraphIndex}
                  className="mt-5 text-base leading-8 text-muted-foreground"
                >
                  {paragraph}
                </p>
              ))}

              {section.bullets && (
                <ul className="mt-5 list-disc space-y-3 pl-6 text-base leading-7 text-muted-foreground marker:text-amber-500">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <section className="mt-12 border-t border-border pt-8">
            <h2 className="text-2xl font-bold text-foreground">
              Final thoughts
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              {article.conclusion}
            </p>
          </section>
        </div>

        {/* Service link */}
        <div className="mt-12 rounded-2xl border border-border bg-card p-7 sm:p-9">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">
            Explore Zealex
          </p>
          <h2 className="mt-3 text-2xl font-bold text-foreground">
            Ready to explore this service?
          </h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            Visit our {article.serviceLabel.toLowerCase()} page to review the
            service information and check the options currently available.
          </p>
          <a
            href={article.serviceHref}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 font-semibold text-black transition-colors hover:bg-amber-400"
          >
            {article.serviceCta}
            <ArrowRight size={17} />
          </a>
        </div>

        {/* Related articles */}
        <section className="mt-16">
          <h2 className="text-2xl font-bold text-foreground">
            Continue reading
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {relatedArticles.map((related) => (
              <Link
                key={related.slug}
                to="/blog/$slug"
                params={{ slug: related.slug }}
                className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-amber-500/50"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-600">
                  {related.category}
                </span>
                <h3 className="mt-3 font-bold leading-snug text-foreground group-hover:text-amber-600">
                  {related.title}
                </h3>
                <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-amber-600">
                  Read article
                  <ArrowRight size={15} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </main>
  );
}
