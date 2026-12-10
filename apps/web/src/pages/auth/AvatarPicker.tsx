import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Pencil, X } from 'lucide-react';
import Uppy, { type Meta } from '@uppy/core';
import ImageEditor from '@uppy/image-editor';
import Dashboard from '@uppy/dashboard';
import '@uppy/core/css/style.min.css';
import '@uppy/dashboard/css/style.min.css';
import '@uppy/image-editor/css/style.min.css';
import styles from './Auth.module.css';

type AvatarPickerProps = {
    editing: boolean;
    disabled: boolean;
    onEditingChange: (editing: boolean) => void;
    onCropChange: (crop: Blob | null) => void;
};

export default function AvatarPicker({ editing, disabled, onEditingChange, onCropChange }: AvatarPickerProps) {
    const [uppy] = useState(() => new Uppy({
        restrictions: { maxNumberOfFiles: 1, allowedFileTypes: ['image/png', 'image/jpeg', 'image/webp'] },
    }));
    const container = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const original = useRef<File | null>(null);
    const objectUrl = useRef('');
    const [dragging, setDragging] = useState(false);
    const [preview, setPreview] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (!container.current) return;
        uppy.use(Dashboard, {
            target: container.current, inline: true, hideUploadButton: true, disableStatusBar: true,
            theme: 'dark', width: '100%', height: 'calc(100cqi + 100px)', proudlyDisplayPoweredByUppy: false,
        }).use(ImageEditor, {
            actions: { cropSquare: false, cropWidescreen: false, cropWidescreenVertical: false },
            cropperOptions: { aspectRatio: 1, viewMode: 1, croppedCanvasOptions: { maxWidth: 512, maxHeight: 512 } },
        });

        uppy.on('file-editor:complete', onCrop);
        function onCrop(file: { data: unknown }) {
            if (!original.current || !(file.data instanceof Blob)) return;
            uppy.getPlugin<Dashboard<Meta, Record<string, never>>>('Dashboard')?.closeFileEditor();
            URL.revokeObjectURL(objectUrl.current);
            objectUrl.current = URL.createObjectURL(file.data);
            onCropChange(file.data);
            setPreview(objectUrl.current);
            setError('');
            onEditingChange(false);
        }
        return () => {
            URL.revokeObjectURL(objectUrl.current);
            uppy.off('file-editor:complete', onCrop);
            const editor = uppy.getPlugin('ImageEditor');
            const dashboard = uppy.getPlugin('Dashboard');
            if (editor) uppy.removePlugin(editor);
            if (dashboard) uppy.removePlugin(dashboard);
        };
    }, [uppy, onCropChange, onEditingChange]);

    function openEditor() {
        const [file] = uppy.getFiles();
        const source = original.current;
        if (!file || !source) return;
        uppy.setFileState(file.id, { data: source, size: source.size, type: source.type });
        setError('');
        onEditingChange(true);
        uppy.getPlugin<Dashboard<Meta, Record<string, never>>>('Dashboard')?.openFileEditor(uppy.getFile(file.id));
    }

    function chooseFile(file: File) {
        if (disabled) return;
        try {
            uppy.addFile({ name: file.name, type: file.type, data: file });
            original.current = file;
            openEditor();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not open your photo.');
        }
    }

    function dropPhoto(event: DragEvent<HTMLDivElement>) {
        event.preventDefault();
        setDragging(false);
        if (event.dataTransfer.files.length === 1) {
            chooseFile(event.dataTransfer.files[0]);
        } else {
            setError('Choose one photo.');
        }
    }

    function removePhoto() {
        uppy.cancelAll();
        original.current = null;
        URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = '';
        onCropChange(null);
        setPreview('');
        setError('');
    }

    function closeEditor() {
        uppy.getPlugin<Dashboard<Meta, Record<string, never>>>('Dashboard')?.closeFileEditor();
        onEditingChange(false);
        if (!preview) removePhoto();
    }

    return (
        <section className={styles.avatarPicker} aria-label="Profile photo">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) chooseFile(file);
            }} />
            {!editing && (preview ? (
                <div className={styles.avatarPreview}>
                    <img src={preview} alt="Profile photo preview"
                        onError={() => setError('Could not load your photo preview.')} />
                    <div className={styles.avatarPreviewActions}>
                        <button type="button" aria-label="Edit photo" disabled={disabled} onClick={openEditor}><Pencil aria-hidden="true" /></button>
                        <button type="button" aria-label="Cancel photo selection" disabled={disabled} onClick={removePhoto}><X aria-hidden="true" /></button>
                    </div>
                </div>
            ) : (
                <div className={styles.avatarDrop} data-dragging={dragging} onDragOver={(event) => {
                    if (!event.dataTransfer.types.includes('Files')) return;
                    event.preventDefault();
                    if (disabled) return;
                    event.dataTransfer.dropEffect = 'copy';
                    setDragging(true);
                }} onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
                }} onDrop={dropPhoto}>
                    <button type="button" className={styles.avatarChoose} disabled={disabled} onClick={() => input.current?.click()}>
                        <ImagePlus aria-hidden="true" size={22} />
                        <span>Choose a photo</span>
                    </button>
                    <span className={styles.avatarDropHint}>{dragging ? 'Release to add photo' : 'or drop it here'}</span>
                </div>
            ))}
            <div className={styles.avatarEditor} hidden={!editing}>
                <div className={styles.avatarEditorHeader}>
                    <button type="button" onClick={closeEditor}>Cancel</button>
                    <span>Crop photo</span>
                    <button type="button" onClick={() => uppy.getPlugin<ImageEditor<Meta, Record<string, never>>>('ImageEditor')?.save()}>Save</button>
                </div>
                <div ref={container} />
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
        </section>
    );
}
