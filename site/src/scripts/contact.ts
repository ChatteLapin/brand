// お問合せの画面 (送る・読む) が使う、 サーバーとの受け渡し
import { attachAction, createAction, type ActionResult } from '@chattelapin/hedon/action';
import { randomLetters } from '../../contact/operations';

export interface Case {
  id: string;
  topic: string;
  service: string;
  status: 'received' | 'checking' | 'replied' | 'closed';
  deletes_at: number | null;
  messages: { author: 'visitor' | 'owner'; body: string; at: number }[];
}
export type Answer = { ok: true; cases: Case[] } | { ok: false; error: string };

export const newKey = (): string => randomLetters(20);
export const showKey = (key: string): string => key.match(/.{4}/g)!.join('-');

/** 画面が入れ替わったあと、 次に読む所を画面の上へ出す。 focus() まかせのなめらかな動きは、 ページが急に短くなると途中でずれる */
export function show(el: HTMLElement): void {
  const go = () => el.scrollIntoView({ behavior: 'instant', block: 'start' });
  el.focus({ preventScroll: true });
  go();
  // 短くなったページにブラウザが位置を合わせ直すことがあるので、 描いたあとにもう一度
  requestAnimationFrame(() => requestAnimationFrame(go));
}

async function read(send: Promise<Response>): Promise<Answer> {
  try {
    const res = await send;
    const body = (await res.json()) as { cases?: Case[]; error?: string };
    return res.ok ? { ok: true, cases: body.cases ?? [] } : { ok: false, error: body.error ?? 'unavailable' };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}
export const mine = (): Promise<Answer> => read(fetch('/api/contact/mine', { signal: AbortSignal.timeout(20000) }));
export const call = (path: string, input: object): Promise<Answer> =>
  read(fetch(`/api/contact${path && `/${path}`}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(20000),
  }));

/** 断られたら、 その理由の名前で投げる */
export function must(a: Answer): Case[] {
  if (!a.ok) throw new Error(a.error);
  return a.cases;
}

/**
 * 押したあとの様子を見せるボタンを host の中に置く。 文字は host の data-label・data-running・data-done (省けば data-label のまま)
 * why は、 断られた理由の名前を、 見せる文に変える。 free が false を返す間は、 押しても何も起きない
 */
export function pressable(host: HTMLElement, look: string, run: () => Promise<unknown>, why: (reason: string) => string, free = () => true): { start(): Promise<ActionResult>; busy(): boolean } {
  const { label = '', running = label, done = label } = host.dataset;
  const action = createAction({ labels: { idle: label, running, done }, run, errorText: (e) => why((e as Error).message) });
  const form = host.closest('form');
  // フォームの中では、 欄の確かめと Enter での送信も通るように、 フォームの送信から始める
  attachAction(host, action, { classes: { button: look, message: 'error' }, onPress: () => (form ? form.requestSubmit() : free() && void action.start()) });
  return { start: () => action.start(), busy: () => action.getSnapshot().busy };
}
