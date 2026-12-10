import type { Genre } from './genre';

export type TrackCore = {
  id: string;
  title: string;
  album: string | null;
  artistName: string;
  artistNames: string[];
  coverUrl: string | null;
  appleBgColor: string;
  appleTextColor1: string;
  appleTextColor2: string;
  appleTextColor3: string;
  appleTextColor4: string;
  genres: Genre[];
};

export type TrackViewer = TrackCore & {
  appleMusicUrl: string | null;
  spotifyUrl: string | null;
  songPreviewUrl: string | null;
  releaseDate: string | null;
};

export type TrackQueue = TrackViewer;
