export function compareObjects(whole: any, subset: any) {
    if (whole === subset) return true;

    if (
        typeof whole !== 'object' ||
        typeof subset !== 'object' ||
        whole == null ||
        subset == null
    )
        return false;

    const keysWhole = Object.keys(whole);
    const keysSubset = Object.keys(subset);

    if (keysWhole.length < keysSubset.length) return false;

    for (const key of keysSubset) {
        if (!keysWhole.includes(key)) return false;

        if (!compareObjects(whole[key], subset[key])) return false;
    }

    return true;
}

export function deepFind(p: string, o: any) {
    return p.split('.').reduce((a, v) => a[v], o);
}
