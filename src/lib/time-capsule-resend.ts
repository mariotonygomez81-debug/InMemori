export type ResendSandboxAttachment = {
  filename: string;
  content: Uint8Array;
  contentType?: string;
};

export type ResendSandboxMessage = {
  to: string;
  subject: string;
  text?: string;
  html?: string;
  idempotencyKey: string;
  attachments?: ResendSandboxAttachment[];
};

export type ResendSandboxResult = {
  provider: "resend";
  mode: "sandbox";
  id: string;
  accepted: true;
};

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const TEST_RECIPIENT = /^(?:(?:delivered|bounced|complained)(?:\+[a-zA-Z0-9._-]{1,40})?|suppressed)@resend\.dev$/;
const MAX_ATTACHMENT_BYTES = 40 * 1024 * 1024;

export function createResendSandboxAdapter(options: {
  mode: string;
  apiKey: string;
  fetchImpl?: FetchLike;
}) {
  if (options.mode !== "sandbox") throw new Error("RESEND_SANDBOX_MODE_REQUIRED");
  if (!/^re_[A-Za-z0-9_]+$/.test(options.apiKey)) throw new Error("RESEND_API_KEY_INVALID");
  const request = options.fetchImpl ?? fetch;

  return {
    async send(message: ResendSandboxMessage): Promise<ResendSandboxResult> {
      if (!TEST_RECIPIENT.test(message.to)) throw new Error("RESEND_SANDBOX_RECIPIENT_REQUIRED");
      if (!message.subject.trim() || message.subject.length > 200) throw new Error("RESEND_SUBJECT_INVALID");
      if (!(message.text?.trim() || message.html?.trim())) throw new Error("RESEND_CONTENT_REQUIRED");
      if (!message.idempotencyKey.trim() || message.idempotencyKey.length > 256) throw new Error("RESEND_IDEMPOTENCY_KEY_INVALID");

      const attachments = (message.attachments ?? []).map(item => {
        if (!item.filename.trim() || item.filename.length > 180 || /[\\/\u0000-\u001f]/.test(item.filename)) {
          throw new Error("RESEND_ATTACHMENT_NAME_INVALID");
        }
        if (!(item.content instanceof Uint8Array) || item.content.byteLength < 1) {
          throw new Error("RESEND_ATTACHMENT_EMPTY");
        }
        if (item.content.byteLength > MAX_ATTACHMENT_BYTES) throw new Error("RESEND_ATTACHMENT_TOO_LARGE");
        return {
          filename: item.filename,
          content: Buffer.from(item.content).toString("base64")
        };
      });
      const encodedAttachmentBytes = attachments.reduce((total, item) => total + Buffer.byteLength(item.content, "utf8"), 0);
      if (encodedAttachmentBytes > MAX_ATTACHMENT_BYTES) throw new Error("RESEND_ATTACHMENTS_TOO_LARGE");

      const response = await request("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": message.idempotencyKey
        },
        body: JSON.stringify({
          from: "InMemori Sandbox <onboarding@resend.dev>",
          to: [message.to],
          subject: message.subject,
          ...(message.text ? { text: message.text } : {}),
          ...(message.html ? { html: message.html } : {}),
          ...(attachments.length ? { attachments } : {})
        })
      });

      const payload = await response.json().catch(() => null) as { id?: unknown; name?: unknown; message?: unknown } | null;
      if (!response.ok || typeof payload?.id !== "string" || !payload.id) {
        const code = typeof payload?.name === "string" ? payload.name : "RESEND_PROVIDER_ERROR";
        throw new Error(`RESEND_SANDBOX_REQUEST_FAILED:${code}`);
      }
      return { provider: "resend", mode: "sandbox", id: payload.id, accepted: true };
    }
  };
}
