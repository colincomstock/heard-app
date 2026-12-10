import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { profileDetailsPath } from '@/app/PrivateRoute';
import { ArrowRight, AtSign, CircleAlert, LoaderCircle, UserRound } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { onboardingProfileQueryKey } from '@/hooks/useOnboardingProfile';
import { createProfile, CreateProfileError } from '@/lib/api/me';
import queueIcon from '@/assets/queue-icon-4.png';
import AuthBackground from './AuthBackground';
import styles from './Auth.module.css';

export default function ProfileSetup() {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [handle, setHandle] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [handleError, setHandleError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isSaving || !accessToken || !userId) return;

        setIsSaving(true);
        setHandleError(null);
        setError(null);

        const queryKey = onboardingProfileQueryKey(userId);
        try {
            const result = await createProfile(accessToken, { handle, displayName });
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData(queryKey, result);
            navigate(profileDetailsPath, { replace: true, flushSync: true, state: { newProfileUserId: userId } });
        } catch (error) {
            if (error instanceof CreateProfileError) {
                if (error.code === 'HANDLE_TAKEN') {
                    setHandleError(error.message);
                } else if (error.code === 'PROFILE_EXISTS') {
                    await queryClient.invalidateQueries({ queryKey });
                } else {
                    setError(error.message);
                }
            } else {
                setError('Could not create your profile. Please try again.');
            }
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <main className={styles.authPage}>
            <AuthBackground />
            <div className={styles.authContent}>
                <div className={styles.brand} aria-label="Heard">
                    <img src={queueIcon} alt="" width={36} height={36} />
                    <span>heard</span>
                </div>
                <header className={styles.intro}>
                    <h1>Set up your profile.</h1>
                </header>
                <form className={styles.form} onSubmit={handleSubmit} aria-busy={isSaving}>
                    <div className={styles.field}>
                        <label htmlFor="profile-handle">Handle</label>
                        <div className={styles.inputShell}>
                            <AtSign size={18} aria-hidden="true" />
                            <input
                                id="profile-handle"
                                name="handle"
                                autoComplete="username"
                                autoCapitalize="none"
                                spellCheck={false}
                                value={handle}
                                onChange={(event) => {
                                    setHandle(event.target.value);
                                    setHandleError(null);
                                }}
                                aria-invalid={!!handleError}
                                aria-describedby={handleError ? 'profile-handle-hint profile-handle-error' : 'profile-handle-hint'}
                                readOnly={isSaving}
                                required
                            />
                        </div>
                        <p id="profile-handle-hint" className={styles.fieldHint}>3–30 letters, numbers, or underscores.</p>
                        {handleError && (
                            <p className={styles.error} id="profile-handle-error" role="alert">
                                <CircleAlert size={18} aria-hidden="true" />
                                <span>{handleError}</span>
                            </p>
                        )}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor="profile-display-name">Display name</label>
                        <div className={styles.inputShell}>
                            <UserRound size={18} aria-hidden="true" />
                            <input
                                id="profile-display-name"
                                name="displayName"
                                autoComplete="nickname"
                                value={displayName}
                                onChange={(event) => setDisplayName(event.target.value)}
                                readOnly={isSaving}
                                required
                            />
                        </div>
                    </div>
                    {error && (
                        <p className={styles.error} role="alert">
                            <CircleAlert size={18} aria-hidden="true" />
                            <span>{error}</span>
                        </p>
                    )}
                    <button className={styles.submitButton} type="submit" disabled={isSaving}>
                        <span>{isSaving ? 'Saving profile…' : 'Create profile'}</span>
                        {isSaving
                            ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" />
                            : <ArrowRight size={18} aria-hidden="true" />}
                    </button>
                </form>
            </div>
        </main>
    );
}
