import { lazy, Suspense, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { onboardingProfileQueryKey } from '@/hooks/useOnboardingProfile';
import { saveProfileBio } from '@/lib/api/me';
import AuthBackground from './AuthBackground';
import styles from './Auth.module.css';

const AvatarPicker = lazy(() => import('./AvatarPicker'));

export default function ProfileDetails() {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [bio, setBio] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!accessToken || !userId || saving) return;
        if (!bio.trim()) {
            navigate('/', { replace: true });
            return;
        }

        const queryKey = onboardingProfileQueryKey(userId);
        setSaving(true);
        setError('');
        try {
            const result = await saveProfileBio(accessToken, bio);
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData(queryKey, result);
            navigate('/', { replace: true });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save your bio.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <main className={styles.authPage}>
            <AuthBackground />
            <div className={styles.authContent}>
                <header className={styles.intro}>
                    <h1>Add to your profile</h1>
                    <p>This step is optional.</p>
                </header>
                {import.meta.env.DEV && accessToken && (
                    <Suspense fallback={<p role="status">Loading photo picker…</p>}>
                        <AvatarPicker token={accessToken} />
                    </Suspense>
                )}
                <form className={styles.form} onSubmit={handleSubmit} aria-busy={saving}>
                    <div className={styles.field}>
                        <label htmlFor="profile-bio">Bio</label>
                        <textarea id="profile-bio" className={styles.bio} rows={3} value={bio}
                            onChange={(event) => setBio(event.target.value)} readOnly={saving} />
                    </div>
                    {error && <p className={styles.error} role="alert">{error}</p>}
                    <button className={styles.submitButton} type="submit" disabled={saving}>
                        {saving ? 'Saving…' : 'Continue'}
                        <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    {saving
                        ? <button className={styles.backButton} type="button" disabled>Skip</button>
                        : <Link to="/" replace className={styles.backButton}>Skip</Link>}
                </form>
            </div>
        </main>
    );
}
