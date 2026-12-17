export interface WhatsAppSendResult {
  success: boolean;
  status: "sent" | "failed" | "skipped_unconfigured";
  messageId?: string;
  error?: string;
  attempts: number;
}

export interface WhatsAppMessageInput {
  to: string;
  text?: string;
  templateName?: string;
  languageCode?: string;
  templateParams?: string[];
  timeoutMs?: number;
  maxRetries?: number;
}

export function getWhatsAppConfigStatus() {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const adminNumber = process.env.WHATSAPP_ADMIN_NUMBER?.trim();
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || "v21.0";

  return {
    configured: Boolean(accessToken && phoneNumberId),
    hasAdminNumber: Boolean(adminNumber),
    apiVersion,
    // Masked phone number for admin UI display only; never expose tokens
    maskedAdminNumber: adminNumber
      ? `${adminNumber.slice(0, 3)}****${adminNumber.slice(-3)}`
      : null,
  };
}

export function normalizeWhatsAppRecipient(rawPhone: string): string | null {
  const digits = (rawPhone || "").replace(/[^\d]/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  return digits;
}

/**
 * Sends a WhatsApp Business Cloud API message (approved template or text).
 * Gracefully skips if credentials are not configured and retries transient failures.
 */
export async function sendWhatsAppCloudMessage(
  input: WhatsAppMessageInput
): Promise<WhatsAppSendResult> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || "v21.0";

  if (!accessToken || !phoneNumberId) {
    return {
      success: false,
      status: "skipped_unconfigured",
      error: "WhatsApp Business Cloud API credentials are not configured.",
      attempts: 0,
    };
  }

  const recipient = normalizeWhatsAppRecipient(input.to);
  if (!recipient) {
    return {
      success: false,
      status: "failed",
      error: "Invalid WhatsApp recipient phone number.",
      attempts: 0,
    };
  }

  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const payload = input.templateName
    ? {
        messaging_product: "whatsapp",
        to: recipient,
        type: "template",
        template: {
          name: input.templateName,
          language: { code: input.languageCode || "en" },
          ...(input.templateParams && input.templateParams.length > 0
            ? {
                components: [
                  {
                    type: "body",
                    parameters: input.templateParams.map((text) => ({
                      type: "text",
                      text,
                    })),
                  },
                ],
              }
            : {}),
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "text",
        text: {
          preview_url: false,
          body: input.text || "",
        },
      };

  const maxAttempts = Math.max(1, Math.min(3, input.maxRetries ?? 2));
  const timeoutMs = input.timeoutMs ?? 10000;
  let lastError = "Unknown WhatsApp API error";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const json: any = await response.json().catch(() => ({}));
      if (response.ok) {
        return {
          success: true,
          status: "sent",
          messageId: json?.messages?.[0]?.id,
          attempts: attempt,
        };
      }

      lastError =
        json?.error?.message || `WhatsApp Cloud API returned HTTP ${response.status}`;

      // Do not retry 4xx client errors (invalid recipient / template / auth)
      if (response.status >= 400 && response.status < 500) {
        return {
          success: false,
          status: "failed",
          error: lastError,
          attempts: attempt,
        };
      }
    } catch (err: any) {
      clearTimeout(timer);
      lastError =
        err?.name === "AbortError"
          ? `WhatsApp API request timed out after ${timeoutMs}ms`
          : err?.message || "Network error calling WhatsApp Cloud API";
    }
  }

  return {
    success: false,
    status: "failed",
    error: lastError,
    attempts: maxAttempts,
  };
}
