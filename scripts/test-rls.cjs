// This runner accepts no database URL and cannot target a remote database.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rigledger-rls-'));
const data = path.join(root, 'data'); const socket = path.join(root, 'socket');
fs.mkdirSync(socket);
function run(binary, args) {
    const result = spawnSync(binary, args, { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`${binary} failed: ${result.stderr || result.error?.message || 'unknown error'}`);
    return result.stdout;
}
let started = false;
try {
    run('initdb', ['-D', data, '-U', 'rls_test_admin', '-A', 'trust', '--no-locale']);
    run('pg_ctl', ['-D', data, '-l', path.join(root, 'postgres.log'), '-o', `-F -k ${socket} -h ''`, '-w', 'start']); started = true;
    for (const file of ['supabase/tests/bootstrap.sql', 'supabase/migrations/202610110001_ledger.sql', 'supabase/migrations/202610110002_private_receipts.sql', 'supabase/tests/isolation.sql', 'supabase/migrations/202610210000_work_week.sql', 'supabase/migrations/202610210001_cloud_ledger.sql', 'supabase/tests/cloud_ledger.sql', 'supabase/migrations/202610260001_financial_backend.sql', 'supabase/tests/financial_backend.sql']) {
        run('psql', ['-h', socket, '-U', 'rls_test_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-f', file]);
    }
    console.log('PASS: migrations and RLS isolation assertions on disposable local PostgreSQL (two user fixtures, authenticated and anon roles).');
    console.log('NOT VERIFIED: Supabase Auth JWT issuance, HTTP API/Storage enforcement, or policies on any remote database.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally {
    if (started) spawnSync('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop'], { stdio: 'ignore' });
    // Only removes the directory this process created for its disposable test cluster.
    fs.rmSync(root, { recursive: true, force: true });
}
