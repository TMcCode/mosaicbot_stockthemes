import type { Metadata } from "next";
import Link from "next/link";

import { PageSurface } from "@/components/PageSurface";
import catalog from "@/data/articles/index.json";
import { buildPageMetadata } from "@/lib/seoMetadata";

import pageStyles from "../page.module.css";
import styles from "@/components/articles/outlookArticle.module.css";

export const metadata: Metadata = buildPageMetadata({
  title: "All articles",
  description: "Long-form Stock Themes articles.",
  path: "/articles",
});

export default function ArticlesPage() {
  return (
    <PageSurface>
      <main className={pageStyles.main}>
        <div className={styles.listIntro}>
          <h1>All articles</h1>
        </div>
        {catalog.articles.map((item) => (
          <Link key={item.slug} href={`/articles/${item.slug}`} className={styles.card}>
            <img src={item.image} alt="" width={88} height={64} />
            <div>
              <h2>{item.title}</h2>
              <p className={styles.meta}>
                {item.byline} · {item.date}
              </p>
              <p>{item.summary}</p>
            </div>
          </Link>
        ))}
      </main>
    </PageSurface>
  );
}
