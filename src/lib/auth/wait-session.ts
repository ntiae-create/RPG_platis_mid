/**
 * Wait until the auth session is actually readable after a successful
 * sign-in/sign-up.
 *
 * Bug (APK/WebView): signIn resolves as soon as the server answers, but the
 * session cookie can take a moment to land in the WebView cookie jar, and the
 * client's session store still holds the pre-login `null`. Navigating home
 * right away made the landing screen read "signed out" and bounce straight
 * back to /login with empty fields — clicking again sometimes worked because
 * by then the cookie/session had settled.
 *
 * Poll `getSession` a few times until it returns a session (or attempts run
 * out) so callers only navigate once the session is confirmed.
 */
export type SessionProbe<T> = () => Promise<{ data: T | null }>;

export async function waitForSession<T>(
  probe: SessionProbe<T>,
  opts: { attempts?: number; delayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T | null> {
  const attempts = opts.attempts ?? 6;
  const delayMs = opts.delayMs ?? 350;
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  for (let i = 0; i < attempts; i++) {
    try {
      const { data } = await probe();
      if (data) return data;
    } catch {
      /* transient — keep polling */
    }
    if (i < attempts - 1) await sleep(delayMs);
  }
  return null;
}
