import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { isAuthError, isAuthSessionMissingError } from '@supabase/supabase-js';
import { ArrowRight, CircleAlert, LoaderCircle, LockKeyhole } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import queueIcon from '@/assets/queue-icon-4.png';
import { createPasswordRecoveryClient } from '@/lib/supabaseClient';
import AuthBackground from './AuthBackground';
import AuthEmailForm from './AuthEmailForm';
import styles from './Auth.module.css';

export function PasswordRecoveryRedirect({ children }: { children: ReactNode }) {
    const { pathname, hash } = useLocation();
    if (pathname === '/') {
        const params = new URLSearchParams(hash.slice(1));
        const tokenHash = params.get('token_hash');
        if (tokenHash) {
            return <Navigate to={`/reset-password#${new URLSearchParams({ token_hash: tokenHash })}`} replace />;
        }
        if (params.get('type') === 'recovery') {
            return <Navigate to="/reset-password" replace />;
        }
    }

    return children;
}

function RecoveryPage({ title, description, children }: { title: string; description: ReactNode; children?: ReactNode }) {
    return (
        <main className={styles.authPage}>
            <AuthBackground />
            <div className={styles.authContent}>
                <div className={styles.brand} aria-label="Heard">
                    <img src={queueIcon} alt="" width={36} height={36} />
                    <span>heard</span>
                </div>
                <header className={styles.intro}>
                    <h1>{title}</h1>
                    {description && <p>{description}</p>}
                </header>
                {children}
            </div>
            <div className={styles.authFooter}>
                <Link to="/signin">Back to sign in</Link>
            </div>
        </main>
    );
}

export function ForgotPassword() {
    const { state } = useLocation();
    const [isSent, setIsSent] = useState(false);
    const email = typeof state?.email === 'string' ? state.email : '';

    return (
        <RecoveryPage
            title={isSent ? 'Check your email' : 'Forgot your password?'}
            description={isSent ? null : 'Enter your email to request a password reset link.'}
        >
            <AuthEmailForm type="reset" initialEmail={email} onSent={() => setIsSent(true)} />
        </RecoveryPage>
    );
}

export function ResendConfirmation() {
    const { state } = useLocation();
    const email = typeof state?.email === 'string' ? state.email : '';
    const confirmationLinkFailed = state?.confirmationLinkFailed === true;

    return (
        <RecoveryPage
            title={confirmationLinkFailed ? 'Confirmation link unavailable' : 'Confirm your email'}
            description={confirmationLinkFailed
                ? 'This link may have expired or already been used. Request a new link or sign in if you’ve already confirmed your email.'
                : 'Request another link to finish signing up.'}
        >
            <AuthEmailForm type="confirmation" initialEmail={email} />
        </RecoveryPage>
    );
}

export function ResetPassword() {
    const { hash } = useLocation();
    const navigate = useNavigate();
    const tokenHash = new URLSearchParams(hash.slice(1)).get('token_hash');
    const clientRef = useRef<ReturnType<typeof createPasswordRecoveryClient> | null>(null);
    const [hasRecoverySession, setHasRecoverySession] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => () => {
        void clientRef.current?.auth.dispose();
        clientRef.current = null;
    }, []);

    async function savePassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isSaving || (!tokenHash && !hasRecoverySession)) return;
        if (password !== confirmation) {
            setError('Passwords must match.');
            return;
        }

        setError(null);
        setIsSaving(true);
        const client = clientRef.current ?? createPasswordRecoveryClient();
        clientRef.current = client;

        try {
            if (tokenHash) {
                const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
                if (clientRef.current !== client) return;

                if (error && ![400, 403, 422].includes(error.status ?? 0)) throw error;
                setHasRecoverySession(!error && !!data.session);
                navigate('/reset-password', { replace: true });
                if (error || !data.session) return;
            }

            const { error } = await client.auth.updateUser({ password });
            if (clientRef.current !== client) return;
            if (error) throw error;

            // The password is saved even if revoking the in-memory session fails.
            await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
            if (clientRef.current === client) navigate('/signin', { replace: true, state: { passwordUpdated: true } });
        } catch (error) {
            if (clientRef.current !== client) return;
            if (isAuthSessionMissingError(error)) {
                setHasRecoverySession(false);
                return;
            }
            switch (isAuthError(error) ? error.code : undefined) {
                case 'session_expired':
                case 'session_not_found':
                case 'refresh_token_not_found':
                    setHasRecoverySession(false);
                    break;
                case 'weak_password':
                    setError('Choose a stronger password and try again.');
                    break;
                case 'same_password':
                    setError('Choose a different password from your current one.');
                    break;
                default:
                    setError('We couldn’t reset your password right now. Please try again.');
            }
        } finally {
            if (clientRef.current === client) setIsSaving(false);
        }
    }

    if (!tokenHash && !hasRecoverySession) {
        return (
            <RecoveryPage title="Reset link unavailable" description="This link may have expired or already been used.">
                <Link className={styles.submitButton} to="/forgot-password">
                    <span>Request a new reset link</span>
                    <ArrowRight size={18} aria-hidden="true" />
                </Link>
            </RecoveryPage>
        );
    }

    return (
        <RecoveryPage title="Reset your password" description="Choose a new password for your Heard account.">
            <form className={styles.form} onSubmit={savePassword} aria-busy={isSaving}>
                <div className={styles.field}>
                    <label htmlFor="recovery-password">New password</label>
                    <div className={styles.inputShell}>
                        <LockKeyhole size={18} aria-hidden="true" />
                        <input
                            type="password" id="recovery-password" name="password" autoComplete="new-password"
                            value={password} onChange={(event) => { setPassword(event.target.value); setError(null); }}
                            readOnly={isSaving} required
                        />
                    </div>
                </div>
                <div className={styles.field}>
                    <label htmlFor="recovery-password-confirmation">Confirm password</label>
                    <div className={styles.inputShell}>
                        <LockKeyhole size={18} aria-hidden="true" />
                        <input
                            type="password" id="recovery-password-confirmation" name="passwordConfirmation"
                            autoComplete="new-password" value={confirmation}
                            onChange={(event) => { setConfirmation(event.target.value); setError(null); }}
                            readOnly={isSaving} required
                        />
                    </div>
                </div>
                {error && (
                    <p className={styles.error} role="alert">
                        <CircleAlert size={18} aria-hidden="true" />
                        {error}
                    </p>
                )}
                <button className={styles.submitButton} type="submit" disabled={isSaving}>
                    <span>{isSaving ? 'Updating…' : 'Update password'}</span>
                    {isSaving ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
                </button>
            </form>
        </RecoveryPage>
    );
}
