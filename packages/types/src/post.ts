import type { TrackViewer } from './track';
import type { ProfileCore } from './profile';

export type PostCore = {
    id: string;
    caption: string | null;
    trackId: string | null;
    likeCount: number;
    commentCount: number;
    visibility: 'public' | 'private';
    likedByMe: boolean;
    createdAt: string;
    updatedAt: string;
};

export type PostViewerData = PostCore & {
    track: TrackViewer;
    profile: ProfileCore;
};

export type ProfilePost = PostViewerData;
export type QueuePost = PostViewerData;
