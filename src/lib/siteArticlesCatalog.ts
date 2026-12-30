import catalog from "@/data/articles/index.json";

export type SiteArticleCatalogItem = {
  slug: string;
  title: string;
  date: string;
  byline: string;
  summary: string;
  image: string;
};

/** On-site articles you add to `src/data/articles/index.json` (home shows all, in file order). */
export function siteArticlesCatalog(): SiteArticleCatalogItem[] {
  return catalog.articles as SiteArticleCatalogItem[];
}