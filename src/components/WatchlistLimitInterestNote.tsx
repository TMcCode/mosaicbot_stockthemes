import { WATCHLIST_FREE_PLAN_LINE } from "@/lib/watchlist/limitsCopy";

type Props = {
  /** Prefixed plan sentence (account / sign-in). */
  includePlanLine?: boolean;
  className?: string;
};

/** Free-plan cap line. Interest mailto is hidden for now. */
export function WatchlistLimitInterestNote({ includePlanLine = false, className }: Props) {
  if (!includePlanLine) return null;
  return <p className={className}>{WATCHLIST_FREE_PLAN_LINE}</p>;
}
