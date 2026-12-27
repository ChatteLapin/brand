// 主宰への「届いた」の知らせ (Discord)。 組み立てと送信は discord-agent-kit に任せる
// 中身・用件は載せない。 読むのは、 ログインの内側にある管理の画面で
import { buttonRows, linkButton } from '@chattelapin/discord-agent-kit/bot';
import { createDiscordRest, executeWebhook, type MessagePayload, type RestOptions } from '@chattelapin/discord-agent-kit/rest';

const ADMIN = 'https://admin.orz.cc/contact';

export function notice(id: string, isNew: boolean): MessagePayload {
  return {
    content: `@everyone ${isNew ? 'お問合せが届きました。' : 'お問合せに続きが届きました。'}`,
    components: buttonRows([linkButton({ label: '管理画面で開く', url: `${ADMIN}/${id}` })]),
    allowed_mentions: { parse: ['everyone'] },
  };
}

/** 失敗しても、 受け付けは済んでいる */
export async function tellOwner(webhook: string, id: string, isNew: boolean, options: RestOptions = {}): Promise<void> {
  try {
    await executeWebhook(createDiscordRest({ timeoutMs: 8000, ...options }), webhook, notice(id, isNew));
  } catch {
    // 送り先の住所は秘密なので、 理由も書かない
    console.error('contact: 知らせを送れない');
  }
}
