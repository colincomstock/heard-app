import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getUserProfile, setUserAvatar } from '../services/userProfile';
import type { AuthVariables, Bindings } from '../types/bindings';

const maxAvatarBytes = 2 * 1024 * 1024;
const maxAvatarSide = 512;
const pngType = 'image/png';
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const avatarFilename = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png$/;
const avatarKey = (filename: string) => `avatars/${filename}`;

export const AvatarReadRoute = new Hono<{ Bindings: Bindings }>();
export const AvatarUploadRoute = new Hono<{ Bindings: Bindings, Variables: AuthVariables }>();

AvatarReadRoute.get('/:filename', async (c) => {
    const filename = c.req.param('filename');
    if (!avatarFilename.test(filename)) return c.notFound();

    const avatar = await c.env.PFPS.get(avatarKey(filename));
    if (!avatar) return c.notFound();

    return c.body(avatar.body, 200, {
        'Content-Type': pngType,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
    });
});

AvatarUploadRoute.put(
    '/',
    async (c, next) => {
        const { AVATAR_UPLOAD_MODE: mode, AVATAR_UPLOAD_USER_IDS: userIds, AVATAR_UPLOAD_RATE_LIMITER: limiter } = c.env;
        if (mode !== 'allowlist' && mode !== 'authenticated') {
            return c.json({ error: 'Photo uploads are currently unavailable.' }, 404);
        }

        const { userId } = c.var;
        if (mode === 'allowlist' && !userIds?.split(',').some((id) => id.trim() === userId)) {
            return c.json({ error: 'Photo uploads are unavailable for this account.' }, 403);
        }
        if (!limiter) return c.json({ error: 'Photo uploads are currently unavailable.' }, 503);

        const { success } = await limiter.limit({ key: `upload:${userId}` });
        if (!success) {
            c.header('Retry-After', '60');
            return c.json({ error: 'Too many photo uploads. Try again in a minute.' }, 429);
        }
        await next();
    },
    bodyLimit({
        maxSize: maxAvatarBytes,
        onError: (c) => c.json({ error: 'Avatar must be 2 MiB or smaller.' }, 413),
    }),
    async (c) => {
        const { supabase, userId } = c.var;
        const filename = `${userId}.png`;
        const base = URL.parse(c.env.AVATAR_PUBLIC_BASE_URL ?? '');
        const allowedProtocol = base?.protocol === 'https:'
            || (base?.protocol === 'http:' && c.env.HEARD_LOCAL_DEV === 'true');
        if (!base || !allowedProtocol || base.username || base.password || !avatarFilename.test(filename)) {
            return c.json({ error: 'Photo uploads are currently unavailable.' }, 503);
        }

        const contentType = c.req.header('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
        if (contentType !== pngType) {
            return c.json({ error: 'Send a PNG image as the request body.' }, 415);
        }

        const image = await c.req.arrayBuffer();
        const bytes = new Uint8Array(image);
        const header = new DataView(image);
        if (bytes.length < 33
            || !pngSignature.every((byte, index) => bytes[index] === byte)
            || header.getUint32(8) !== 13
            || header.getUint32(12) !== 0x49484452) {
            return c.json({ error: 'The request body is not a PNG image.' }, 415);
        }
        const width = header.getUint32(16);
        const height = header.getUint32(20);
        if (width === 0 || width > maxAvatarSide || width !== height) {
            return c.json({ error: 'Use a square photo no larger than 512 × 512 pixels.' }, 422);
        }

        const profile = await getUserProfile({ supabase, userId });
        if (!profile) return c.json({ error: 'Profile not found.' }, 404);

        const pfpUrl = new URL(`/avatars/${filename}`, base).href;
        await c.env.PFPS.put(avatarKey(filename), image, {
            httpMetadata: { contentType: pngType },
        });
        if (profile.pfpUrl === pfpUrl) return c.json({ profile });

        const updatedProfile = await setUserAvatar({ supabase, userId, pfpUrl });
        if (!updatedProfile) return c.json({ error: 'Profile not found.' }, 404);
        return c.json({ profile: updatedProfile });
    },
);
