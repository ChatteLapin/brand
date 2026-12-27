// Cloudflare Access の印 (JWT) を確かめる。 設定が欠けていれば通さない
/** team は <チーム名>.cloudflareaccess.com の形 */
export interface AccessConfig { team?: string; aud?: string }
interface Jwk extends JsonWebKey { kid?: string }

let cached: { team: string; at: number; keys: Jwk[] } | undefined;

const bytes = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (s: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(bytes(s))) as Record<string, unknown>;

async function keyFor(team: string, kid: unknown, send: typeof fetch, now: number): Promise<Jwk | undefined> {
  const hit = cached?.team === team ? cached.keys.find((k) => k.kid === kid) : undefined;
  if (hit && now - cached!.at < 3_600_000) return hit;
  // 知らない kid を並べて何度も取りに行かせない
  if (cached?.team === team && now - cached.at < 60_000) return undefined;
  const res = await send(`https://${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error('access: 鍵を取れない');
  cached = { team, at: now, keys: ((await res.json()) as { keys: Jwk[] }).keys };
  return cached.keys.find((k) => k.kid === kid);
}

export async function allowed(request: Request, { team, aud }: AccessConfig, send: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token || !team || !aud || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team)) return false;
  try {
    const [head, body, sign, extra] = token.split('.');
    if (!head || !body || !sign || extra !== undefined) return false;
    const { alg, kid } = part(head);
    if (alg !== 'RS256' || typeof kid !== 'string') return false;
    const jwk = await keyFor(team, kid, send, now);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(sign), new TextEncoder().encode(`${head}.${body}`)))) return false;
    const claim = part(body);
    const to = Array.isArray(claim.aud) ? claim.aud : [claim.aud];
    const at = now / 1000;
    return claim.iss === `https://${team}` && to.includes(aud)
      && typeof claim.exp === 'number' && claim.exp > at
      && (claim.nbf === undefined || (typeof claim.nbf === 'number' && claim.nbf <= at + 60))
      // 人のログインだけ。 サービストークンには email が無い
      && typeof claim.email === 'string' && claim.email !== '';
  } catch {
    return false;
  }
}
