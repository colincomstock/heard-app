import styles from './Auth.module.css';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isAuthError } from '@supabase/supabase-js';
import { useAuth } from "../../context/useAuth";
import { useAppChrome } from '@/context/useAppChrome';
import { ArrowLeft, ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import queueIcon from '../../assets/queue-icon-4.png';
import googleIcon from '../../assets/google-signin.svg';
import appleIcon from '../../assets/apple-signin.svg';
import AuthBackground from './AuthBackground';

const passwordMismatch = 'Passwords must match.';

function signupErrorMessage(error: unknown) {
    switch (isAuthError(error) ? error.code : undefined) {
        case 'email_address_not_authorized':
            return 'Confirmation emails can’t be sent to this address right now.';
        case 'over_email_send_rate_limit':
            return 'Too many confirmation emails have been requested. Wait before trying again.';
        case 'over_request_rate_limit':
            return 'Too many signup attempts. Wait a few minutes before trying again.';
        case 'weak_password':
            return 'Choose a stronger password and try again.';
        case 'signup_disabled':
        case 'email_provider_disabled':
            return 'Email signup is unavailable right now.';
        default:
            return 'We couldn’t create your account. Please try again.';
    }
}

export default function SignUp() {
    const [step, setStep] = useState<'email' | 'password' | 'confirmation'>('email');
    const [email, setEmail] = useState<string>('');
    const [password, setPassword] = useState<string>('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [passwordVisible, setPasswordVisible] = useState(false);

    const { signUpNewUser } = useAuth();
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

    function continueToPassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setEmail(email.trim());
        setStep('password');
    }

    function editEmail() {
        setError(null);
        setPassword('');
        setPasswordConfirmation('');
        setPasswordVisible(false);
        setStep('email');
    }

    async function handleSignup(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (loading) return;
        if (password !== passwordConfirmation) {
            setError(passwordMismatch);
            return;
        }

        setError(null);
        setLoading(true);
        try {
            const result = await signUpNewUser(email.trim(), password);
            if (!result.success) {
                setError(signupErrorMessage(result.error));
            } else if (result.data?.session) {
                navigate('/', { replace: true });
            } else {
                setPassword('');
                setPasswordConfirmation('');
                setPasswordVisible(false);
                setStep('confirmation');
            }
        } catch {
            setError('Something went wrong. Please try again in a moment.');
        } finally {
            setLoading(false);
        }
    };


    return (
        <main className={styles.authPage}>
            <AuthBackground />
            <div className={styles.authContent}>
                <div className={styles.brand} aria-label="Heard">
                    <img src={queueIcon} alt="" width={36} height={36} />
                    <span>heard</span>
                </div>
                {step === 'confirmation' && (
                    <header className={styles.intro}>
                        <h1>Check your email</h1>
                        <p role="status">Open the confirmation link sent to <strong>{email}</strong> to finish signing up.</p>
                    </header>
                )}
                {step === 'email' && (
                    <>
                        <header className={styles.intro}>
                            <h1>Create an account.</h1>
                            <p>Good music starts with good company.</p>
                        </header>
                        <form className={styles.form} onSubmit={continueToPassword}>
                            <div className={styles.field}>
                                <label htmlFor="email">Email</label>
                                <div className={styles.inputShell}>
                                    <Mail size={18} aria-hidden="true" />
                                    <input
                                        type="email" id="email" name="email"
                                        autoComplete="email" autoCapitalize="none" spellCheck={false}
                                        placeholder="you@example.com" value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>
                            <button className={styles.submitButton} type="submit">
                                <span>Continue</span>
                                <ArrowRight size={18} aria-hidden="true" />
                            </button>
                        </form>
                        <div className={styles.divider} aria-hidden="true">or</div>
                        <div className={styles.socialSignIn} role="group" aria-label="Other signup options">
                            <button
                                type="button"
                                className={styles.providerButton}
                                aria-label="Continue with Google (not available yet)"
                                title="Google sign-up is not available yet"
                                disabled
                            >
                                <img src={googleIcon} alt="" width={22} height={22} />
                            </button>
                            <button
                                type="button"
                                className={styles.providerButton}
                                aria-label="Continue with Apple (not available yet)"
                                title="Apple sign-up is not available yet"
                                disabled
                            >
                                <img src={appleIcon} alt="" width={22} height={22} />
                            </button>
                        </div>
                    </>
                )}
                {step === 'password' && (
                    <>
                        <header className={styles.intro}>
                            <h1>Create a password</h1>
                            <p>{email}</p>
                        </header>
                        <form className={styles.form} onSubmit={handleSignup} aria-busy={loading}>
                            <div className={styles.field}>
                                <label htmlFor="password">Password</label>
                                <div className={styles.inputShell}>
                                    <LockKeyhole size={18} aria-hidden="true" />
                                    <input
                                        type={passwordVisible ? 'text' : 'password'} id="password" name="password"
                                        autoComplete="new-password" placeholder="Create a password"
                                        value={password}
                                        onChange={(e) => {
                                            setPassword(e.target.value);
                                            setError(null);
                                        }}
                                        readOnly={loading} required
                                    />
                                    <button
                                        type="button" className={styles.visibilityButton}
                                        aria-label={passwordVisible ? 'Hide passwords' : 'Show passwords'}
                                        title={passwordVisible ? 'Hide passwords' : 'Show passwords'}
                                        aria-controls="password password-confirmation"
                                        onClick={() => setPasswordVisible((visible) => !visible)}
                                    >
                                        {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="password-confirmation">Confirm password</label>
                                <div className={styles.inputShell}>
                                    <LockKeyhole size={18} aria-hidden="true" />
                                    <input
                                        type={passwordVisible ? 'text' : 'password'}
                                        id="password-confirmation" name="passwordConfirmation"
                                        autoComplete="new-password" value={passwordConfirmation}
                                        onChange={(e) => {
                                            setPasswordConfirmation(e.target.value);
                                            setError(null);
                                        }}
                                        aria-invalid={error === passwordMismatch}
                                        aria-describedby={error === passwordMismatch ? 'signup-error' : undefined}
                                        readOnly={loading} required
                                    />
                                </div>
                            </div>
                            {error && (
                                <p className={styles.error} id="signup-error" role="alert">
                                    <CircleAlert size={18} aria-hidden="true" />
                                    <span>{error}</span>
                                </p>
                            )}
                            <button className={styles.submitButton} type="submit" disabled={loading}>
                                <span>{loading ? 'Creating account...' : 'Create account'}</span>
                                {loading
                                    ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" />
                                    : <ArrowRight size={18} aria-hidden="true" />}
                            </button>
                            <button type="button" className={styles.backButton} onClick={editEmail} disabled={loading}>
                                <ArrowLeft size={16} aria-hidden="true" />
                                <span>Edit email</span>
                            </button>
                        </form>
                    </>
                )}
            </div>
            <div className={styles.authFooter}>
                {step !== 'confirmation' && <span>Already have an account?</span>}
                <Link to='/signin'>Sign in</Link>
            </div>
        </main>
    )
}
