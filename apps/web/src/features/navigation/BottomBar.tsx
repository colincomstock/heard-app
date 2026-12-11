import styles from './BottomBar.module.css'
import { useState } from 'react'
import { Link, matchPath, useLocation } from 'react-router-dom'
import queueIcon from '../../assets/queue-icon-4.png'
import discoverIcon from '../../assets/search-icon-2.png'
import newPostIcon from '../../assets/new-post-icon-2.png'
import savedIcon from '../../assets/saved-icon-2.png'
import profileIcon from '../../assets/profile-icon.png'

type BottomBarProps = {
    onOpenNewPostDrawer: () => void;
};

const tabPaths = ['/', '/discover', '/saved', '/profile'];

export default function BottomBar({ onOpenNewPostDrawer }: BottomBarProps) {
    const { pathname } = useLocation();
    const currentTab = tabPaths.find(path => matchPath({ path, end: path !== '/profile' }, pathname));
    const [lastTab, setLastTab] = useState(currentTab ?? '/');
    const activeTab = currentTab ?? lastTab;

    if (currentTab && currentTab !== lastTab) {
        setLastTab(currentTab);
    }

    function tabStatus(path: string) {
        if (activeTab !== path) return undefined;
        return currentTab ? 'page' : 'true';
    }

    return (
        <nav className={`${styles.bottomBar} ${styles.glassBlur}`} aria-label="Main navigation">
            <Link to="/" aria-label="Queue" aria-current={tabStatus('/')} className={styles.button}>
                <img src={queueIcon} alt="" className={styles.buttonImg} />
                <span>queue</span>
            </Link>
            <Link to="/discover" aria-label="Discover" aria-current={tabStatus('/discover')} className={styles.button}>
                <img src={discoverIcon} alt="" className={styles.buttonImg} />
                <span>discover</span>
            </Link>
            <button type="button" aria-label="New Post" onClick={onOpenNewPostDrawer} className={styles.button}>
                <img src={newPostIcon} alt="" className={styles.buttonImg} />
                <span>post</span>
            </button>
            <Link to="/saved" aria-label="Saved" aria-current={tabStatus('/saved')} className={styles.button}>
                <img src={savedIcon} alt="" className={styles.buttonImg} />
                <span>saved</span>
            </Link>
            <Link to="/profile" aria-label="Profile" aria-current={tabStatus('/profile')} className={styles.button}>
                <img src={profileIcon} alt="" className={styles.buttonImg} />
                <span>profile</span>
            </Link>
        </nav>
    )
};
