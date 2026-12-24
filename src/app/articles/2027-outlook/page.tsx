import type { Metadata } from "next";

import { OutlookArticle } from "@/components/articles/OutlookArticle";
import { PageSurface } from "@/components/PageSurface";
import { buildPageMetadata } from "@/lib/seoMetadata";

import articleStyles from "@/components/articles/outlookArticle.module.css";
import pageStyles from "../../page.module.css";

export const metadata: Metadata = buildPageMetadata({
  title: "The Great American Trade-Off: 15 Consumer Themes for 2027",
  description:
    "Heading into 2027, lower-income spending is recovering. The open question is whether that brings back deferred purchases or locks in the cheaper habits that replaced them.",
  path: "/articles/2027-outlook",
  image: {
    path: "/articles/2027-outlook.jpg?v=tradeoff",
    width: 1024,
    height: 535,
    alt: "The Great American Trade-Off: 15 Consumer Themes for 2027",
  },
});

export default function Outlook2027Page() {
  return (
    <PageSurface className={articleStyles.articleSurface}>
      <main className={`${pageStyles.main} ${articleStyles.articleMain}`}>
        <OutlookArticle />
      </main>
    </PageSurface>
  );
}
