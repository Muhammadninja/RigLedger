const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
function jwtRole(value) {
    try { return JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString()).role; }
    catch { return null; }
}
function containsPrivateCredential(text) {
    if (/(?:github_pat_|ghp_)[A-Za-z0-9_]{20,}/.test(text)) return true;
    if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(text)) return true;
    if (/postgres(?:ql)?:\/\/[^\s:/]+:[^\s@]+@/.test(text)) return true;
    return (text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || []).some(token => jwtRole(token) === 'service_role');
}
const failures = [];
const envValues = { ...process.env };
if (fs.existsSync('.env')) {
    for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
        const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/);
        if (match && envValues[match[1]] === undefined) envValues[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
    }
}
for (const [name, value] of Object.entries(envValues)) {
    if (name.startsWith('EXPO_PUBLIC_') && (containsPrivateCredential(value || '') || /SECRET|SERVICE_ROLE|PASSWORD|DATABASE_URL|GITHUB_TOKEN|TESTER_CODE/.test(name))) failures.push('Unsafe public environment variable (value suppressed).');
}
const tracked = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
if (tracked.status !== 0) failures.push('Git scan unavailable.');
for (const file of (tracked.stdout || '').split('\0').filter(Boolean)) {
    if (/^\.env(?:\.|$)/.test(file) && file !== '.env.example') failures.push(`Environment file tracked in Git: ${file}`);
    if (fs.existsSync(file) && fs.statSync(file).isFile() && containsPrivateCredential(fs.readFileSync(file, 'utf8'))) failures.push(`Potential private credential in tracked file: ${file}`);
}
for (const directory of ['src', 'app', 'supabase', 'scripts', 'server', 'api']) {
    if (!fs.existsSync(directory)) continue;
    function scanSource(folder) {
        for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const file = path.join(folder, entry.name);
            if (entry.isDirectory()) scanSource(file);
            else if (/\.(?:js|cjs|mjs|ts|tsx|sql)$/.test(file) && containsPrivateCredential(fs.readFileSync(file, 'utf8'))) failures.push(`Potential private credential in source: ${file}`);
        }
    }
    scanSource(directory);
}
const history = spawnSync('git', ['log', '-p', '--all', '--format='], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
if (history.status !== 0) failures.push('Git history scan unavailable.');
else if (containsPrivateCredential(history.stdout)) failures.push('Potential private credential found in Git history (value suppressed).');
if (process.argv.includes('--bundle')) {
    function scan(directory) {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const file = path.join(directory, entry.name);
            if (entry.isDirectory()) scan(file);
            else if (/\.(?:js|html|json|map)$/.test(file) && containsPrivateCredential(fs.readFileSync(file, 'utf8'))) failures.push(`Potential private credential in client output: ${file}`);
        }
    }
    if (fs.existsSync('dist')) scan('dist'); else failures.push('Client output is missing.');
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log('PASS: public environment, source, and Git history' + (process.argv.includes('--bundle') ? ', plus client output' : '') + ' contain no detected service_role JWT, secret key, or database password URL. Values suppressed.');
