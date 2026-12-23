import type { Metadata } from "next";

import { OutlookArticle } from "@/components/articles/OutlookArticle";
import { PageSurface } from "@/components/PageSurface";
import { buildPageMetadata } from "@/lib/seoMetadata";

import articleStyles from "@/components/articles/outlookArticle.module.css";
import pageStyles from "../../page.module.css";

export const metadata: Metadata = buildPageMetadata({
  title: "2027 Outlook: Who Gets the Next Dollar",
  description:
    "Heading into 2027, lower-income spending is recovering. The open question is whether that brings back deferred purchases or locks in the cheaper habits that replaced them.",
  path: "/articles/2027-outlook",
  image: {
    path: "/articles/2027-outlook.jpg",
    width: 1024,
    height: 535,
    alt: "2027 Outlook: Who Gets the Next Dollar",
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
