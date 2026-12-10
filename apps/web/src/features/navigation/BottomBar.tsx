import styles from './BottomBar.module.css'
import { Link } from 'react-router-dom'
import queueIcon from '../../assets/queue-icon-4.png'
import discoverIcon from '../../assets/search-icon-2.png'
import newPostIcon from '../../assets/new-post-icon-2.png'
import savedIcon from '../../assets/saved-icon-2.png'
import profileIcon from '../../assets/profile-icon.png'

type BottomBarProps = {
    onOpenNewPostDrawer: () => void;
};

export default function BottomBar({ onOpenNewPostDrawer }: BottomBarProps) {
    return (
        <nav className={styles.bottomBar} aria-label="Main navigation">
            <Link to="/" aria-label="Queue">
                <img src={queueIcon} alt="" style={{ width: '1.35rem', height: '1.35rem' }} />
            </Link>
            <Link to="/discover" aria-label="Discover">
                <img src={discoverIcon} alt="" style={{ width: '1.35rem', height: '1.35rem' }} />
            </Link>
            <button type="button" aria-label="New Post" onClick={onOpenNewPostDrawer}>
                <img src={newPostIcon} alt="" style={{ width: '1.35rem', height: '1.35rem' }} />
            </button>
            <Link to="/saved" aria-label="Saved">
                <img src={savedIcon} alt="" style={{ width: '1.35rem', height: '1.35rem' }} />
            </Link>
            <Link to="/profile" aria-label="Profile">
                <img src={profileIcon} alt="" style={{ width: '1.35rem', height: '1.35rem' }} />
            </Link>
        </nav>
    )
};
