const ALPHABET =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const LENGTH = 32;

/**
 * A new webhook id. The id is the webhook's only secret, so it comes from a
 * CSPRNG.
 */
export default function generateWebhookId(): string {
    // Bytes past the largest multiple of the alphabet size would favour its
    // first characters
    const limit = 256 - (256 % ALPHABET.length);
    let id = '';
    while (id.length < LENGTH) {
        for (const n of crypto.getRandomValues(new Uint8Array(LENGTH))) {
            if (n < limit && id.length < LENGTH) {
                id += ALPHABET[n % ALPHABET.length];
            }
        }
    }
    return id;
}
