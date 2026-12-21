import { api, type AccountSummary } from "./api";

let account: AccountSummary | null | undefined;
let loading: Promise<void> | undefined;
const subscribers = new Set<() => void>();

function publish(value: AccountSummary | null) {
  account = value;
  subscribers.forEach((notify) => notify());
}

export const currentAccount = () => account;
export function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (!loading && account === undefined) {
    loading = api.me().then(({ account }) => publish(account), () => publish(null));
  }
  return () => { subscribers.delete(notify); };
}

export function signIn() {
  location.assign("https://auth.hanzpo.com/login?" + new URLSearchParams({ return: location.href }));
}

export async function signInAsGuest(): Promise<string | undefined> {
  try {
    publish((await api.guest()).account);
    return undefined;
  } catch {
    return "Guest sign-in failed. Try again.";
  }
}

export async function signOut() {
  if (account && !account.anonymous) {
    location.assign("/.auth/logout");
    return;
  }
  await api.signOut();
  publish(null);
}
