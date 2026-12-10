import { lazy, Suspense, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { onboardingProfileQueryKey } from '@/hooks/useOnboardingProfile';
import { saveProfileAvatar, saveProfileBio } from '@/lib/api/me';
import AuthBackground from './AuthBackground';
import styles from './Auth.module.css';
import { pendingPostLink } from '@/lib/pendingPostLink';

const AvatarPicker = lazy(() => import('./AvatarPicker'));

export default function ProfileDetails() {
    const { accessToken, userId } = useAuth();
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [bio, setBio] = useState('');
    const [photo, setPhoto] = useState<Blob | null>(null);
    const [editingPhoto, setEditingPhoto] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const destination = pendingPostLink() ?? '/';

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!accessToken || !userId || saving || editingPhoto) return;
        if (!bio.trim() && !photo) {
            navigate(destination, { replace: true });
            return;
        }

        const queryKey = onboardingProfileQueryKey(userId);
        setSaving(true);
        setError('');
        try {
            await queryClient.cancelQueries({ queryKey });
            if (bio.trim()) {
                queryClient.setQueryData(queryKey, await saveProfileBio(accessToken, bio));
            }
            if (photo) {
                queryClient.setQueryData(queryKey, await saveProfileAvatar(accessToken, photo));
            }
            navigate(destination, { replace: true });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save your profile details.');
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
                {import.meta.env.VITE_AVATAR_UPLOADS_ENABLED === 'true' && accessToken && (
                    <Suspense fallback={<p role="status">Loading photo picker…</p>}>
                        <AvatarPicker editing={editingPhoto} disabled={saving}
                            onEditingChange={setEditingPhoto} onCropChange={setPhoto} />
                    </Suspense>
                )}
                <form className={styles.form} onSubmit={handleSubmit} aria-busy={saving}>
                    <div className={styles.field}>
                        <label htmlFor="profile-bio">Bio</label>
                        <textarea id="profile-bio" className={styles.bio} rows={3} value={bio}
                            onChange={(event) => setBio(event.target.value)} readOnly={saving} />
                    </div>
                    {error && <p className={styles.error} role="alert">{error}</p>}
                    <button className={styles.submitButton} type="submit" disabled={saving || editingPhoto}>
                        {saving ? 'Saving…' : 'Continue'}
                        <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    {saving
                        ? <button className={styles.backButton} type="button" disabled>Skip</button>
                        : <Link to={destination} replace className={styles.backButton}>Skip</Link>}
                </form>
            </div>
        </main>
    );
}
