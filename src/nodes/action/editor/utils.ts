export function getNormalizedDomainServices(): string[] {
    const action = $('#ha-action').val() as string;
    const [domain, service] = action.toLowerCase().split('.');

    return [domain, service];
}
