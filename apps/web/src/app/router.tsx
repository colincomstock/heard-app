import { createBrowserRouter } from 'react-router-dom';
import App from './AppShell';
import QueueFeed from '../pages/queue/QueueFeed';
import Profile from '../pages/profile/Profile';
import PostDetails from '../pages/PostDetails';
import SignIn from '../pages/auth/SignIn';
import SignUp from '../pages/auth/SignUp';
import PrivateRoute, { profileDetailsPath, profileSetupPath } from './PrivateRoute';
import ProfileSetup from '../pages/auth/ProfileSetup';
import ProfileDetails from '../pages/auth/ProfileDetails';
import Saved from '../pages/saved/Saved';
import AuthCallback from '../pages/auth/AuthCallback';
import { ForgotPassword, PasswordRecoveryRedirect, ResendConfirmation, ResetPassword } from '../pages/auth/PasswordRecovery';
import { oauthCallbackPath, signupConfirmationPath } from '../context/AuthContext';

export const router = createBrowserRouter([
    { path: oauthCallbackPath, element: <AuthCallback type="oauth" /> },
    { path: signupConfirmationPath, element: <AuthCallback type="signup-confirmation" /> },
    { path: '/forgot-password', element: <ForgotPassword /> },
    { path: '/reset-password', element: <ResetPassword /> },
    { path: '/resend-confirmation', element: <ResendConfirmation /> },
    {
        element: <App />,
        children: [
            {
                path: '/signin',
                element: <SignIn />,
                handle: { title: 'heard' },
            },
            {
                path: '/signup',
                element: <SignUp />,
                handle: { title: 'heard' },
            },
        ],
    },
    {
        element: <PasswordRecoveryRedirect><PrivateRoute /></PasswordRecoveryRedirect>,
        children: [
            { path: profileSetupPath, element: <ProfileSetup /> },
            { path: profileDetailsPath, element: <ProfileDetails /> },
            {
                element: <App />,
                children: [
                    { index: true, element: <QueueFeed />, handle: { title: 'queue' } },
                    { path: '/discover', element: <div>Discover Page</div>, handle: { title: 'discover' } },
                    { path: '/saved', element: <Saved />, handle: { title: 'saved' } },
                    {
                        path: '/profile',
                        element: <Profile />,
                        handle: { title: 'profile' },
                        children: [{ path: 'post/:postId', element: null }],
                    },
                    { path: '/post/:postId', element: <PostDetails />, handle: { title: 'post' } },
                ],
            },
        ],
    },
]);
