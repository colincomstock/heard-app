import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, LoaderCircle, Mail } from 'lucide-react';
import { signupConfirmationPath } from '@/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import styles from './Auth.module.css';

const cooldownMs = 60_000;
const addressSpecificErrors = new Set(['user_not_found', 'user_already_exists', 'over_email_send_rate_limit']);

const emailActions = {
    confirmation: {
        label: 'Resend confirmation email',
        confirmation: 'If there’s an account waiting for confirmation at that address, you’ll receive an email.',
        send: (email: string) => supabase.auth.resend({
            type: 'signup', email,
            options: { emailRedirectTo: new URL(signupConfirmationPath, window.location.origin).href },
        }),
    },
    reset: {
        label: 'Send reset link',
        confirmation: 'If an account exists for that address, you’ll receive a password reset link.',
        send: (email: string) => supabase.auth.resetPasswordForEmail(email, {
            redirectTo: new URL('/reset-password', window.location.origin).href,
        }),
    },
};

interface AuthEmailFormProps {
    type: keyof typeof emailActions;
    initialEmail: string;
    signupEmailSent?: boolean;
    onSent?: () => void;
}

export default function AuthEmailForm({ type, initialEmail, signupEmailSent = false, onSent }: AuthEmailFormProps) {
    const action = emailActions[type];
    const [email, setEmail] = useState(initialEmail);
    const [isSending, setIsSending] = useState(false);
    const [isSent, setIsSent] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cooldownUntil, setCooldownUntil] = useState(() => signupEmailSent ? Date.now() + cooldownMs : 0);

    useEffect(() => {
        if (!cooldownUntil) return;
        const timer = window.setTimeout(() => setCooldownUntil(0), Math.max(0, cooldownUntil - Date.now()));
        return () => window.clearTimeout(timer);
    }, [cooldownUntil]);

    async function sendEmail(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isSending || Date.now() < cooldownUntil) return;
        setError(null);
        setIsSent(false);
        setIsSending(true);

        try {
            const { error } = await action.send(email.trim());
            if (error?.code === 'over_request_rate_limit') {
                setCooldownUntil(Date.now() + cooldownMs);
                setError('Too many requests. Wait a minute before trying again.');
                return;
            }
            if (error && !addressSpecificErrors.has(error.code ?? '')) throw error;

            // Address-specific responses use the same message and cooldown as a successful request.
            setCooldownUntil(Date.now() + cooldownMs);
            setIsSent(true);
            onSent?.();
        } catch {
            setError('We couldn’t request an email right now. Please try again in a moment.');
        } finally {
            setIsSending(false);
        }
    }

    const label = type === 'reset' && isSent ? 'Send another reset link' : action.label;

    return (
        <form className={styles.form} onSubmit={sendEmail} aria-busy={isSending}>
            {!signupEmailSent && (
                <div className={styles.field}>
                    <label htmlFor="auth-request-email">Email</label>
                    <div className={styles.inputShell}>
                        <Mail size={18} aria-hidden="true" />
                        <input
                            type="email" id="auth-request-email" name="email" autoComplete="email"
                            autoCapitalize="none" spellCheck={false} placeholder="you@example.com"
                            value={email} onChange={(event) => setEmail(event.target.value)}
                            readOnly={isSending || !!cooldownUntil} required
                        />
                    </div>
                </div>
            )}
            {isSent && <p className={styles.fieldHint} role="status">{action.confirmation}</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button
                className={styles.submitButton} type="submit" disabled={isSending || !!cooldownUntil}
                aria-describedby={cooldownUntil && !error ? 'auth-email-cooldown' : undefined}
            >
                <span>{isSending ? 'Sending…' : label}</span>
                {isSending ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
            </button>
            {cooldownUntil > 0 && !error && (
                <p className={styles.fieldHint} id="auth-email-cooldown">You can request another email in a minute.</p>
            )}
        </form>
    );
}
