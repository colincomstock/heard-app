import styles from './Auth.module.css';
import { useState, useEffect } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { pendingPostLink } from '@/lib/pendingPostLink';
import { isAuthError } from '@supabase/supabase-js';
import { useAuth } from "../../context/useAuth";
import { useAppChrome } from '@/context/useAppChrome';
import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import queueIcon from '../../assets/queue-icon-4.png';
import AuthBackground from './AuthBackground';
import ProviderSignIn from './ProviderSignIn';

export default function SignIn() {

    const [email, setEmail] = useState<string>('');
    const [password, setPassword] = useState<string>('')
    const [loading, setLoading] = useState<boolean>(false);
    const [isProviderRedirecting, setIsProviderRedirecting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
    const [passwordVisible, setPasswordVisible] = useState(false);

    const { isAuthenticated, signInUser } = useAuth();
    const { state } = useLocation();
    const navigate = useNavigate();
    const { setHeader, resetHeader, setBottomBarVisible } = useAppChrome();

    useEffect(() => {
        setHeader({
            visible: false,
            title: '',
            left: null,
            right: null,
        });

        setBottomBarVisible(false);

        return () => {
            resetHeader();
            setBottomBarVisible(true);
        };
    }, [setHeader, resetHeader, setBottomBarVisible]);

    async function handleSignIn(e: React.FormEvent) {
        e.preventDefault();
        if (loading || isProviderRedirecting) return;
        setError(null);
        setUnconfirmedEmail(null);
        setLoading(true);
        try {
            const address = email.trim();
            const result = await signInUser(address, password);
            if (result.success) {
                const postPath = pendingPostLink();
                navigate(postPath ?? '/', { replace: !!postPath });
            } else if (isAuthError(result.error) && result.error.code === 'email_not_confirmed') {
                setError('Confirm your email before signing in.');
                setUnconfirmedEmail(address);
            } else {
                setError('We couldn\'t sign you in. Check your email and password and try again.');
            }
        } catch {
            setError('Something went wrong. Please try again in a moment.');
        } finally {
            setLoading(false);
        }
    };


    const postPath = pendingPostLink();
    if (isAuthenticated && !loading && postPath) return <Navigate to={postPath} replace />;

    return (
        <main className={styles.authPage}>
            <AuthBackground />
            <div className={styles.authContent}>
                <div className={styles.brand} aria-label="Heard">
                    <img src={queueIcon} alt="" width={36} height={36} />
                    <span>heard</span>
                </div>
                <header className={styles.intro}>
                    <h1>Welcome back.</h1>
                    {state?.passwordUpdated === true
                        ? <p role="status">Password updated. Sign in with your new password.</p>
                        : <p>We missed you.</p>}
                </header>
                <form className={styles.form} onSubmit={handleSignIn} aria-busy={loading}>
                    <div className={styles.field}>
                        <label htmlFor="email">Email</label>
                        <div className={styles.inputShell}>
                            <Mail size={18} aria-hidden="true" />
                            <input
                                type="email" id="email" name="email"
                                autoComplete="username" autoCapitalize="none" spellCheck={false}
                                placeholder="you@example.com" value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                aria-describedby={error ? 'signin-error' : undefined}
                                readOnly={loading} required
                            />
                        </div>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor="password">Password</label>
                        <div className={styles.inputShell}>
                            <LockKeyhole size={18} aria-hidden="true" />
                            <input
                                type={passwordVisible ? 'text' : 'password'} id="password" name="password"
                                autoComplete="current-password" placeholder="Your password"
                                value={password} onChange={(e) => setPassword(e.target.value)}
                                aria-describedby={error ? 'signin-error' : undefined}
                                readOnly={loading} required
                            />
                            <button
                                type="button" className={styles.visibilityButton}
                                aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                                title={passwordVisible ? 'Hide password' : 'Show password'}
                                aria-controls="password"
                                onClick={() => setPasswordVisible((visible) => !visible)}
                            >
                                {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>
                    {error && (
                        <p className={styles.error} id="signin-error" role="alert">
                            <CircleAlert size={18} aria-hidden="true" />
                            <span>{error}</span>
                        </p>
                    )}
                    {unconfirmedEmail && unconfirmedEmail === email.trim() && (
                        <Link className={styles.authTextLink} to="/resend-confirmation" state={{ email: unconfirmedEmail }}>
                            Resend confirmation email
                        </Link>
                    )}
                    <button className={styles.submitButton} type="submit" disabled={loading || isProviderRedirecting}>
                        <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                        {loading
                            ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" />
                            : <ArrowRight size={18} aria-hidden="true" />}
                    </button>
                </form>
                <ProviderSignIn
                    disabled={loading}
                    isRedirecting={isProviderRedirecting}
                    setIsRedirecting={setIsProviderRedirecting}
                    returnFailed={state?.providerSignInFailed === true}
                />
            </div>
            <div className={`${styles.authFooter} ${styles.signInFooter}`}>
                <div className={styles.authFooterRow}>
                    <span>Don't have an account?</span>
                    <Link to='/signup'>Sign up</Link>
                </div>
                <Link to="/forgot-password" state={{ email: email.trim() }}>
                    Forgot password?
                </Link>
            </div>
        </main>
    )
}
