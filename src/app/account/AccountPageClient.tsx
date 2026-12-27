"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import styles from "@/app/page.module.css";
import { PageSurface } from "@/components/PageSurface";

import accountStyles from "@/app/account/AccountPage.module.css";
import { AccountSignedInView } from "@/app/account/AccountSignedInView";
import { WatchlistLimitInterestNote } from "@/components/WatchlistLimitInterestNote";
import { useSupabaseAuth } from "@/components/SupabaseAuthProvider";
import { getBrowserSupabase } from "@/lib/supabase/browserClient";

export function AccountPageClient() {
  const router = useRouter();
  const { configured, loading, user, signOut } = useSupabaseAuth();
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSignOut = useCallback(async () => {
    setSignOutBusy(true);
    setError(null);
    try {
      await signOut();
      router.replace("/");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Sign out failed.");
    } finally {
      setSignOutBusy(false);
    }
  }, [signOut, router]);

  const onDeleteAccount = useCallback(async () => {
    const ok = window.confirm(
      "Delete your stockthemes.ai account permanently? Your watchlist will be removed. This cannot be undone.",
    );
    if (!ok) return;

    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Account deletion is not available.");
      return;
    }

    setDeleteBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { error: rpcErr } = await supabase.rpc("delete_own_account");
      if (rpcErr) {
        setError(
          rpcErr.message.includes("delete_own_account")
            ? "Account deletion is not enabled yet. Run supabase/migrations/002_delete_own_account.sql in your Supabase project."
            : rpcErr.message,
        );
        return;
      }
      await signOut();
      setMessage("Your account was deleted.");
      router.replace("/");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not delete account.");
    } finally {
      setDeleteBusy(false);
    }
  }, [signOut, router]);

  if (!configured) {
    return (
      <PageSurface>
        <main className={styles.main}>
          <div className={accountStyles.page}>
            <p className={accountStyles.eyebrow}>Account</p>
            <h1 className={accountStyles.title}>Not available</h1>
            <p className={accountStyles.lead}>Sign-in is not configured on this deployment.</p>
            <Link href="/" className={accountStyles.lead}>
              ← Home
            </Link>
          </div>
        </main>
      </PageSurface>
    );
  }

  if (loading) {
    return (
      <PageSurface>
        <main className={styles.main}>
          <p className={accountStyles.lead}>Loading…</p>
        </main>
      </PageSurface>
    );
  }

  if (!user) {
    return (
      <PageSurface>
        <main className={styles.main}>
          <div className={accountStyles.page}>
            <p className={accountStyles.eyebrow}>Account</p>
            <h1 className={accountStyles.title}>Sign in required</h1>
            <p className={accountStyles.lead}>Sign in to manage your stockthemes.ai account.</p>
            <p className={accountStyles.lead}>
              <Link href="/sign-in?next=%2Faccount">Sign in</Link>
              {" · "}
              <Link href="/">Home</Link>
            </p>
          </div>
        </main>
      </PageSurface>
    );
  }

  const email = user.email ?? "—";
  const created = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-US", {
        timeZone: "UTC",
        dateStyle: "medium",
      })
    : null;

  return (
    <PageSurface>
      <main className={styles.main}>
        <div className={accountStyles.page}>
          <p className={accountStyles.eyebrow}>Account</p>
          <h1 className={accountStyles.title}>Your account</h1>
          <p className={accountStyles.lead}>
            Free stockthemes.ai account — a watchlist of themes and tickers, plus home cards on{" "}
            <Link href="/radar?tab=watchlist">Narrative Radar</Link>.
          </p>
          <WatchlistLimitInterestNote includePlanLine className={accountStyles.lead} />

          <AccountSignedInView
            user={user}
            email={email}
            created={created}
            signOutBusy={signOutBusy}
            deleteBusy={deleteBusy}
            message={message}
            error={error}
            onSignOut={() => void onSignOut()}
            onDeleteAccount={() => void onDeleteAccount()}
          />

          <p className={accountStyles.footerLinks}>
            <Link href="/privacy">Privacy</Link>
            {" · "}
            <Link href="/">Home</Link>
          </p>
        </div>
      </main>
    </PageSurface>
  );
}
