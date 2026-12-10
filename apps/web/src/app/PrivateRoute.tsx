import { Navigate, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { useOnboardingProfile } from '@/hooks/useOnboardingProfile';
import { useAuth } from '../context/useAuth';
import styles from '../pages/auth/Auth.module.css';
import { isCanonicalPostPath, pendingPostLink, rememberPostLink } from '@/lib/pendingPostLink';

export const profileSetupPath = '/profile/setup';
export const profileDetailsPath = '/profile/setup/details';

function RedirectFromPost({ path, to }: { path: string; to: string }) {
    const navigate = useNavigate();
    useEffect(() => {
        rememberPostLink(path);
        navigate(to, { replace: true });
    }, [navigate, path, to]);
    return null;
}

export default function PrivateRoute() {
    const { isAuthLoading, isAuthenticated, userId } = useAuth();
    const profileQuery = useOnboardingProfile();
    const isProfileSetup = !!useMatch(profileSetupPath);
    const isProfileDetails = !!useMatch(profileDetailsPath);
    const { pathname, state } = useLocation();
    const isPostLink = isCanonicalPostPath(pathname);

    if (isAuthLoading || (isAuthenticated && profileQuery.isPending)) {
        return (
            <main className={styles.authPage}>
                <div className={styles.authLoading}>
                    <Spinner className="motion-reduce:animate-none" aria-label="Checking your profile" />
                </div>
            </main>
        );
    }

    if (!isAuthenticated) {
        return isPostLink
            ? <RedirectFromPost path={pathname} to="/signin" />
            : <Navigate to="/signin" replace />;
    }

    const profile = profileQuery.data?.profile;
    if (profileQuery.isError && !profile) {
        return (
            <main className={styles.authPage}>
                <div className={styles.authContent}>
                    <header className={styles.intro}>
                        <h1 role="alert">Couldn’t load your profile.</h1>
                    </header>
                    <button
                        type="button"
                        className={styles.submitButton}
                        disabled={profileQuery.isFetching}
                        onClick={() => void profileQuery.refetch()}
                    >
                        {profileQuery.isFetching ? 'Checking…' : 'Try again'}
                        <ArrowRight size={18} aria-hidden="true" />
                    </button>
                </div>
            </main>
        );
    }

    if (profile && (isProfileSetup || (isProfileDetails && state?.newProfileUserId !== userId))) {
        return <Navigate to={pendingPostLink() ?? '/'} replace />;
    }

    if (!profile && !isProfileSetup) {
        return isPostLink
            ? <RedirectFromPost path={pathname} to={profileSetupPath} />
            : <Navigate to={profileSetupPath} replace />;
    }

    return <Outlet key={userId} />;
}
