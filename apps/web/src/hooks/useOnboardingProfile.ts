import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/useAuth';
import { getOnboardingProfile, OnboardingProfileError } from '@/lib/api/me';

export function onboardingProfileQueryKey(userId: string | null) {
    return ['onboarding-profile', userId] as const;
}

export function useOnboardingProfile() {
    const { accessToken, userId, recoverSession } = useAuth();

    return useQuery({
        queryKey: onboardingProfileQueryKey(userId),
        queryFn: async ({ signal }) => {
            if (!accessToken || !userId) {
                throw new Error('Cannot load a profile without an access token.');
            }
            try {
                return await getOnboardingProfile(accessToken, signal);
            } catch (error) {
                if (!(error instanceof OnboardingProfileError) || error.status !== 401) throw error;

                signal.throwIfAborted();
                const recovered = await recoverSession(accessToken);
                signal.throwIfAborted();
                if (!recovered || recovered.user.id !== userId) throw error;

                return getOnboardingProfile(recovered.access_token, signal);
            }
        },
        enabled: !!accessToken && !!userId,
    });
}
