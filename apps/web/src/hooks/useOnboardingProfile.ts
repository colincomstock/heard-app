import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/useAuth';
import { getOnboardingProfile } from '@/lib/api/me';

export function onboardingProfileQueryKey(userId: string | null) {
    return ['onboarding-profile', userId] as const;
}

export function useOnboardingProfile() {
    const { accessToken, userId } = useAuth();

    return useQuery({
        queryKey: onboardingProfileQueryKey(userId),
        queryFn: ({ signal }) => {
            if (!accessToken) {
                throw new Error('Cannot load a profile without an access token.');
            }
            return getOnboardingProfile(accessToken, signal);
        },
        enabled: !!accessToken && !!userId,
    });
}
