import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/context/useAuth';
import styles from './Auth.module.css';

export default function OAuthCallback() {
    const { isAuthLoading, isAuthenticated } = useAuth();
    const { search, hash } = useLocation();

    if (isAuthLoading) {
        return (
            <main className={styles.authPage}>
                <div className={styles.authLoading}>
                    <Spinner className="motion-reduce:animate-none" aria-label="Finishing sign-in" />
                </div>
            </main>
        );
    }

    // Supabase can preserve an existing session when a provider returns an error.
    const hasProviderError = [search, hash.slice(1)].some((value) => {
        const params = new URLSearchParams(value);
        return ['error', 'error_code', 'error_description'].some((key) => params.has(key));
    });

    if (hasProviderError || !isAuthenticated) {
        return <Navigate to="/signin" replace state={{ providerSignInFailed: true }} />;
    }

    return <Navigate to="/" replace />;
}
