import type { ProfileCore, ProfileFull, ProfilePost } from '@heard/types';

type OnboardingProfile = Omit<ProfileCore, 'pfpUrl'> & {
    pfpUrl: string | null;
    bio: string | null;
};

type ProfileInput = Pick<ProfileCore, 'handle' | 'displayName'>;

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
        throw new Error('Could not load your profile.');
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

type MeResponse = { 
    profile: ProfileFull; 
    posts: ProfilePost[];
};

type LikedPostsResponse = { 
        likedPosts: ProfilePost[]; 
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
