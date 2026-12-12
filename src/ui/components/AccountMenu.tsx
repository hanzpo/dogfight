import { GoogleLogo, SignOut, UserCircle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { signInAsGuest, signIn } from "../auth";
import { useAccount } from "../hooks/useAccount";

export const OPEN_ACCOUNT_MENU = "dogfight:open-account-menu";

export function AccountMenu() {
  const account = useAccount();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const close = (event: Event) => {
      if (event.target instanceof Element && !event.target.closest(".account")) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    addEventListener("pointerdown", close);
    addEventListener("keydown", escape);
    const show = () => setOpen(true);
    addEventListener(OPEN_ACCOUNT_MENU, show);
    return () => {
      removeEventListener(OPEN_ACCOUNT_MENU, show);
      removeEventListener("pointerdown", close);
      removeEventListener("keydown", escape);
    };
  }, []);

  if (account.loading) return <span className="account-chip muted">…</span>;

  if (account.user) {
    return (
      <div className="account">
        <button className="account-chip" onClick={() => setOpen(!open)}>
          <UserCircle />
          <span className="account-name">{account.displayName}</span>
        </button>
        {open ? (
          <div className="account-menu">
            {account.isGuest ? (
              <>
                <p className="muted">
                  Sign in to list your guest rating on the leaderboard.
                </p>
                <SignInButtons guest onDone={() => setOpen(false)} />
                <hr />
              </>
            ) : null}
            <button
              className="ghost"
              onClick={() => {
                void account.signOut();
                setOpen(false);
              }}
            >
              <SignOut />
              Sign out
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="account">
      <button className="account-chip" onClick={() => setOpen(!open)}>
        <UserCircle size={19} aria-hidden /> Sign in
      </button>
      {open ? (
        <div className="account-menu">
          <p className="muted">
            Sign in to save replays and join the leaderboard.
          </p>
          <SignInButtons onDone={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

function SignInButtons({ guest, onDone }: { guest?: boolean; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<string | undefined>) => {
    setBusy(true);
    setError(undefined);
    const failure = await action();
    setBusy(false);
    if (failure) setError(failure);
    else onDone();
  };

  return (
    <>
      <div className="account-actions">
        <button disabled={busy} onClick={signIn}>
          <GoogleLogo weight="bold" />
          Continue with Google
        </button>
        {!guest && (
          <button className="ghost" disabled={busy} onClick={() => void run(signInAsGuest)}>
            Play as a guest
          </button>
        )}
      </div>
      {error ? <p className="account-error">{error}</p> : null}
    </>
  );
}
