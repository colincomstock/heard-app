import type { ProfileCore, ProfileFull, PostViewerData } from '@heard/types';

type OnboardingProfile = Omit<ProfileCore, 'pfpUrl'> & {
    pfpUrl: string | null;
    bio: string | null;
};

type ProfileInput = Pick<ProfileCore, 'handle' | 'displayName'>;

export class OnboardingProfileError extends Error {
    readonly status: number;

    constructor(status: number) {
        super('Could not load your profile.');
        this.name = 'OnboardingProfileError';
        this.status = status;
    }
}

export class CreateProfileError extends Error {
    readonly code?: string;

    constructor(message: string, code?: string) {
        super(message);
        this.name = 'CreateProfileError';
        this.code = code;
    }
}

export async function getOnboardingProfile(
    token: string,
    signal: AbortSignal,
): Promise<{ profile: OnboardingProfile | null }> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/me/profile`, {
        headers: { Authorization: `Bearer ${token}` },
        signal,
    });

    if (!response.ok) {
        throw new OnboardingProfileError(response.status);
    }
    return response.json();
}

export async function createProfile(
    token: string,
    input: ProfileInput,
): Promise<{ profile: OnboardingProfile }> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/me/profile`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
    });

    if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new CreateProfileError(
            body?.error ?? 'Could not create your profile. Please try again.',
            body?.code,
        );
    }
    return response.json();
}

export async function saveProfileBio(token: string, bio: string): Promise<{ profile: OnboardingProfile }> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/me/profile`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ bio }),
    });
    if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? 'Could not save your bio. Please try again.');
    }
    return response.json();
}

async function encodeAvatar(image: Blob) {
    if (image.type === 'image/png' && image.size <= 2 * 1024 * 1024) return image;

    const bitmap = await createImageBitmap(image);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(bitmap.width, bitmap.height, 512);
    const context = canvas.getContext('2d');
    context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    if (!context) throw new Error('Could not prepare your photo.');

    return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((png) => png ? resolve(png) : reject(new Error('Could not prepare your photo.')), 'image/png');
    });
}

export async function saveProfileAvatar(token: string, image: Blob): Promise<{ profile: OnboardingProfile }> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/me/avatar`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
        body: await encodeAvatar(image),
    });
    if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? 'Could not save your photo. Please try again.');
    }
    return response.json();
}

type MeResponse = { 
    profile: ProfileFull; 
    posts: PostViewerData[];
};

type LikedPostsResponse = { 
        likedPosts: PostViewerData[];
        nextCursor: string | null;
    };

type GetLikedPostsOptions = {
    limit?: number;
    cursor?: string | null;
};

export async function getMe(token: string): Promise<MeResponse> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/me`, {
        method: "GET",
        headers: {
            "Authorization": `Bearer ${token}`
        },
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch me: ${response.statusText}`);
    }
    return response.json();
};

export async function getLikedPosts(
    token: string, 
    options: GetLikedPostsOptions = {},
): Promise<LikedPostsResponse> {
    const params = new URLSearchParams();

    params.set('limit', options.limit?.toString() ?? '10');

    if (options.cursor) {
        params.set('cursor', options.cursor);
    }

    const query = params.toString();

    const response = await fetch(`${import.meta.env.VITE_API_URL}/me/liked?${query}`, {
        method: "GET",
        headers: {
            "Authorization": `Bearer ${token}`
        },
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch liked posts: ${response.statusText}`);
    }
    
    return response.json();
}
