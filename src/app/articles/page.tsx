import Link from "next/link";
import type { Metadata } from "next";

import { HomeNewsletterPostsLive } from "@/components/HomeNewsletterPostsLive";
import { PageSurface } from "@/components/PageSurface";
import { loadNewsletterPosts } from "@/lib/loadNewsletterPosts";
import { buildPageMetadata } from "@/lib/seoMetadata";

import pageStyles from "../page.module.css";
import articleStyles from "@/components/articles/outlookArticle.module.css";

export const metadata: Metadata = buildPageMetadata({
  title: "Articles",
  description:
    "Field of Themes and Alt Data Observer notes — thesis context and alternative-data signals.",
  path: "/articles",
});

export default async function ArticlesPage() {
  const loaded = await loadNewsletterPosts();
  const posts = loaded?.bundle?.posts ?? [];

  return (
    <PageSurface>
      <main className={pageStyles.main}>
        <div className={articleStyles.listIntro}>
          <p>
            <Link href="/">← Home</Link>
          </p>
          <h1>Articles</h1>
          <p>Field of Themes and Alt Data Observer — open any note on its publisher site.</p>
        </div>

        <HomeNewsletterPostsLive
          posts={posts}
          maxNewsletterCards={40}
          showViewAll={false}
          showHeading={false}
        />
      </main>
    </PageSurface>
  );
}