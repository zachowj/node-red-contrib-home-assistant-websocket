/** Why an admin request failed. Its message is the server's reason, if any. */
export class AdminRequestError extends Error {
    constructor(
        /** The HTTP status, 0 when there was no response */
        readonly status: number,
        /** jQuery's word for the failure, such as `error` or `parsererror` */
        readonly textStatus: string,
        reason: string,
    ) {
        super(reason || textStatus);
        this.name = 'AdminRequestError';
    }
}

// Through jQuery, as Node-RED adds the auth token and the API root URL in
// `$.ajaxSetup`, which `fetch` bypasses
function request<T>(settings: JQuery.AjaxSettings): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        $.ajax(settings)
            .done((result: T) => resolve(result))
            .fail(({ status }, textStatus, reason) =>
                reject(new AdminRequestError(status, textStatus, reason)),
            );
    });
}

/**
 * Gets JSON from the admin API. Rejects with an `AdminRequestError`.
 *
 * `path` has no leading slash: Node-RED adds the auth token and the API root
 * URL only to a relative one. This goes for every request here.
 */
export function adminGet<T>(
    path: string,
    params?: Record<string, unknown>,
): Promise<T> {
    return request<T>({ url: path, data: params, dataType: 'json' });
}

/** Gets text from the admin API. Rejects with an `AdminRequestError`. */
export function adminGetText(path: string): Promise<string> {
    return request<string>({ url: path, dataType: 'text' });
}

/**
 * Posts `body` as JSON to the admin API and gives the JSON it answers with.
 * Rejects with an `AdminRequestError`.
 */
export function adminPost<T>(path: string, body?: unknown): Promise<T> {
    return request<T>({
        url: path,
        method: 'POST',
        dataType: 'json',
        ...(body !== undefined && {
            contentType: 'application/json',
            data: JSON.stringify(body),
        }),
    });
}
