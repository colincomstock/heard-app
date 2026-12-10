import { useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import appleIcon from '@/assets/apple-signin.svg';
import googleIcon from '@/assets/google-signin.svg';
import type { SignInProvider } from '@/context/AuthContext';
import { useAuth } from '@/context/useAuth';
import styles from './Auth.module.css';

const providers = [
    { id: 'google', name: 'Google', icon: googleIcon },
    { id: 'apple', name: 'Apple', icon: appleIcon },
] as const;

interface ProviderSignInProps {
    disabled?: boolean;
    isRedirecting: boolean;
    setIsRedirecting: (isRedirecting: boolean) => void;
    returnFailed?: boolean;
}

export default function ProviderSignIn({ disabled, isRedirecting, setIsRedirecting, returnFailed }: ProviderSignInProps) {
    const { signInWithProvider } = useAuth();
    const [error, setError] = useState<string | null>(returnFailed ? 'Sign-in didn’t finish. Please try again.' : null);
    const enabledProviders = providers.filter(({ id }) => (
        id === 'google' ? import.meta.env.VITE_GOOGLE_SIGN_IN_ENABLED : import.meta.env.VITE_APPLE_SIGN_IN_ENABLED
    ) === 'true');

    useEffect(() => {
        function restoreControls(event: PageTransitionEvent) {
            if (event.persisted) setIsRedirecting(false);
        }

        window.addEventListener('pageshow', restoreControls);
        return () => window.removeEventListener('pageshow', restoreControls);
    }, [setIsRedirecting]);

    async function beginSignIn(provider: SignInProvider, name: string) {
        if (disabled || isRedirecting) return;

        setError(null);
        setIsRedirecting(true);
        const result = await signInWithProvider(provider);
        if (!result.success) {
            setError(`Couldn’t start sign-in with ${name}. Please try again.`);
            setIsRedirecting(false);
        }
    }

    return (
        <>
            {enabledProviders.length > 0 && (
                <>
                    <div className={styles.divider} aria-hidden="true">or</div>
                    <div className={styles.socialSignIn} role="group" aria-label="Other sign-in options" aria-busy={isRedirecting}>
                        {enabledProviders.map(({ id, name, icon }) => (
                            <button
                                key={id}
                                type="button"
                                className={`${styles.providerButton} ${id === 'google' ? styles.googleButton : styles.appleButton}`}
                                disabled={disabled || isRedirecting}
                                onClick={() => void beginSignIn(id, name)}
                            >
                                <img src={icon} alt="" width={18} height={18} />
                                <span>Continue with {name}</span>
                            </button>
                        ))}
                    </div>
                </>
            )}
            {isRedirecting && <p className={styles.providerStatus} role="status">Opening sign-in…</p>}
            {error && (
                <p className={styles.error} role="alert">
                    <CircleAlert size={18} aria-hidden="true" />
                    <span>{error}</span>
                </p>
            )}
        </>
    );
}
