import { describe, expect, it } from "vitest";

import {
  buildHomeArticlesFeed,
  splitFeaturedHomeArticles,
  siteArticleSortMs,
} from "./homeArticlesFeed";

describe("homeArticlesFeed", () => {
  it("sorts publisher posts after newer on-site dates", () => {
    const feed = buildHomeArticlesFeed(
      [
        {
          slug: "outlook",
          title: "On site",
          date: "December 22, 2026",
          byline: "Editor",
          summary: "",
          image: "",
        },
      ],
      [
        {
          id: "n1",
          source: "substack",
          source_label: "Alt Data Observer",
          title: "Older note",
          subtitle: "",
          url: "https://example.com/1",
          published_at: "2026-12-14T12:00:00.000Z",
        },
      ],
    );
    expect(feed[0]?.kind).toBe("site");
    const split = splitFeaturedHomeArticles(feed);
    expect(split.featured?.kind).toBe("site");
    expect(split.grid).toHaveLength(1);
  });

  it("features the newest publisher post when it is latest", () => {
    const feed = buildHomeArticlesFeed(
      [
        {
          slug: "outlook",
          title: "On site",
          date: "June 1, 2026",
          byline: "Editor",
          summary: "",
          image: "",
        },
      ],
      [
        {
          id: "n1",
          source: "substack",
          source_label: "Alt Data Observer",
          title: "Fresh",
          subtitle: "",
          url: "https://example.com/1",
          published_at: "2026-12-14T12:00:00.000Z",
        },
      ],
    );
    expect(feed[0]?.kind).toBe("newsletter");
  });

  it("parses catalog display dates", () => {
    expect(siteArticleSortMs("December 22, 2026")).toBeGreaterThan(
      siteArticleSortMs("June 1, 2026"),
    );
  });
});