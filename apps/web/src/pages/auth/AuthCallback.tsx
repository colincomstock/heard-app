import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/context/useAuth';
import styles from './Auth.module.css';
import { pendingPostLink } from '@/lib/pendingPostLink';

export default function AuthCallback({ type }: { type: 'oauth' | 'signup-confirmation' }) {
    const { isAuthLoading, isAuthenticated } = useAuth();
    const { search, hash } = useLocation();

    if (isAuthLoading) {
        return (
            <main className={styles.authPage}>
                <div className={styles.authLoading}>
                    <Spinner
                        className="motion-reduce:animate-none"
                        aria-label={type === 'signup-confirmation' ? 'Confirming your email' : 'Finishing sign-in'}
                    />
                </div>
            </main>
        );
    }

    // Supabase can preserve an existing session when a callback returns an error.
    const hasCallbackError = [search, hash.slice(1)].some((value) => {
        const params = new URLSearchParams(value);
        return ['error', 'error_code', 'error_description'].some((key) => params.has(key));
    });

    if (hasCallbackError || !isAuthenticated) {
        if (type === 'signup-confirmation') {
            return <Navigate to="/resend-confirmation" replace state={{ confirmationLinkFailed: true }} />;
        }
        return <Navigate to="/signin" replace state={{ providerSignInFailed: true }} />;
    }

    return <Navigate to={pendingPostLink() ?? '/'} replace />;
}
