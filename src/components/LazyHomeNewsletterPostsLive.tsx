"use client";

import dynamic from "next/dynamic";

import type { ComponentProps } from "react";

type Props = ComponentProps<
  typeof import("@/components/HomeNewsletterPostsLive").HomeArticlesBandLive
>;

const HomeArticlesBandLiveDynamic = dynamic(
  () =>
    import("@/components/HomeNewsletterPostsLive").then((m) => m.HomeArticlesBandLive),
  {
    loading: () => (
      <section aria-busy="true" aria-label="Loading articles" style={{ minHeight: 160 }} />
    ),
  },
);

/** Code-split home articles band off the main client chunk. */
export function LazyHomeArticlesBandLive(props: Props) {
  return <HomeArticlesBandLiveDynamic {...props} />;
}

/** @deprecated Use LazyHomeArticlesBandLive */
export const LazyHomeNewsletterPostsLive = LazyHomeArticlesBandLive;
