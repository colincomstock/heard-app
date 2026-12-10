import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

const origins = (process.env.CORS_ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim());
if (origins.some((origin) => !origin.startsWith('https://') || URL.parse(origin)?.origin !== origin)) {
    console.error('Set CORS_ALLOWED_ORIGINS to a comma-separated list of HTTPS web origins without paths or trailing slashes.');
    process.exit(1);
}

const require = createRequire(import.meta.url);
const wranglerPackage = require.resolve('wrangler/package.json');
const wrangler = resolve(wranglerPackage, '..', require(wranglerPackage).bin.wrangler);
const result = spawnSync(process.execPath, [
    wrangler, 'deploy', '--minify', ...process.argv.slice(2),
    '--var', `CORS_ALLOWED_ORIGINS:${origins.join(',')}`,
], { stdio: 'inherit' });

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
