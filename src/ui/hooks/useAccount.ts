import { useSyncExternalStore } from "react";
import { currentAccount, signOut, subscribe } from "../auth";

export function useAccount() {
  const account = useSyncExternalStore(subscribe, currentAccount);
  return {
    user: account ?? undefined,
    displayName: account?.displayName ?? "Guest",
    isGuest: account?.anonymous === true,
    loading: account === undefined,
    signOut,
  };
}
