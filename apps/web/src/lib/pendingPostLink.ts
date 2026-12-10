const pendingPostKey = 'heard.pendingPostLink';
const postPathPattern = /^\/post\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isCanonicalPostPath(path: string) {
    return postPathPattern.test(path);
}

export function rememberPostLink(path: string) {
    if (!isCanonicalPostPath(path)) return;
    try {
        sessionStorage.setItem(pendingPostKey, path);
    } catch {
        // Storage may be unavailable. The regular sign-in flow still works.
    }
}

export function pendingPostLink() {
    try {
        const path = sessionStorage.getItem(pendingPostKey);
        return path && isCanonicalPostPath(path) ? path : null;
    } catch {
        return null;
    }
}

export function clearPostLink() {
    try {
        sessionStorage.removeItem(pendingPostKey);
    } catch {
        // Storage may be unavailable.
    }
}
