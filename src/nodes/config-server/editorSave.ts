import { normalizeBaseUrl } from '../../helpers/url';
import { isNodeRedEnvVar } from '../../helpers/utils';

/** The normalized base URL, as a trailing slash breaks the connection. */
export const hostToSave = (host: string) => normalizeBaseUrl(host) || host;

/** Whether the base URL is only an origin, or an environment variable. */
export function hasBaseUrlFormat(host: string): boolean {
    if (isNodeRedEnvVar(host)) return true;
    try {
        return new URL(host).origin === host;
    } catch {
        return false;
    }
}

/**
 * What the add-on box and the "accept unauthorized certificates" box, the
 * inverse of the stored flag, save.
 */
export const savedFlags = (addon: boolean, acceptUnauthorized: boolean) =>
    addon
        ? { addon: true, rejectUnauthorizedCerts: true }
        : {
              rejectUnauthorizedCerts: !acceptUnauthorized,
              connectionDelay: false,
          };
