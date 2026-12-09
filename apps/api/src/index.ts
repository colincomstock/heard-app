import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { Bindings } from './types/bindings'
import { HealthRoute } from './routes/health'
import { requireAuth } from './lib/supabaseAuth'
import { ProfilesRoute } from './routes/profiles'
import { MeRoute } from './routes/me'
import { PostsRoute } from './routes/posts'
import { QueueRoute } from './routes/queue'
import { CommentsRoute } from './routes/comments'
import { AvatarReadRoute, AvatarUploadRoute } from './routes/avatars'

const app = new Hono<{ Bindings: Bindings }>()

app.use('*',
  cors({
    origin: (origin, c) => {
      const env = c.env as Bindings | undefined;
      if (env?.HEARD_LOCAL_DEV === 'true') return origin;
      const allowedOrigins = env?.CORS_ALLOWED_ORIGINS?.split(',').map((value) => value.trim());
      return allowedOrigins?.includes(origin) ? origin : null;
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.get('/', (c) => {
  return c.text('Heard API')
});

app.route('/health', HealthRoute);
app.route('/avatars', AvatarReadRoute);

app.use('*', requireAuth);

app.route('/profile', ProfilesRoute);

app.route('/me/avatar', AvatarUploadRoute);

app.route('/me', MeRoute);

app.route('/posts', PostsRoute);

app.route('/queue', QueueRoute);

app.route('/comments', CommentsRoute);

app.notFound((c) => {
  return c.json(
    { 
      error: 'Not Found' 
    }, 
    404
  );
});

app.onError((err, c) => {
  console.error('Error:', err);
  return c.json(
    { 
      error: 'Internal Server Error' 
    }, 
    500
  );
});

export default app
