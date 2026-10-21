const { build } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');
exports.load = async function (entry, options = {}) {
    const result = await build({
        entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false,
        plugins: [{ name: 'isolated-services', setup(builder) {
            builder.onResolve({ filter: /async-storage|services\/syncService|services\/supabase$|^\.\/supabase$|expo-print|expo-sharing|^react-native$/ }, args => options.realSync && args.path.includes('syncService') ? undefined : ({ path: args.path, namespace: 'mock' }));
            builder.onLoad({ filter: /.*/, namespace: 'mock' }, args => {
                if (args.path.endsWith('/supabase')) return { contents: 'export const cloudConfigured = true; export const supabase = { auth: globalThis.__auth, ...globalThis.__client };' };
                if (args.path.includes('async-storage')) return { contents: 'export default { getItem: async key => globalThis.__storage.get(key) ?? null, setItem: async (key, value) => { globalThis.__storage.set(key, value) }, removeItem: async key => { globalThis.__storage.delete(key) } };' };
                if (args.path.includes('syncService')) return { contents: `
                    export class SyncConflictError extends Error {}
                    export const syncProfileUp = (...args) => globalThis.__cloud.syncProfileUp(...args);
                    export const syncFixedExpensesUp = (...args) => globalThis.__cloud.syncFixedExpensesUp(...args);
                    export const syncDriverInfoUp = (...args) => globalThis.__cloud.syncDriverInfoUp(...args);
                    export const syncTripUp = (...args) => globalThis.__cloud.syncTripUp(...args);
                    export const deleteTripRemote = (...args) => globalThis.__cloud.deleteTripRemote(...args);
                    export const syncStandaloneUp = (...args) => globalThis.__cloud.syncStandaloneUp(...args);
                    export const deleteStandaloneRemote = (...args) => globalThis.__cloud.deleteStandaloneRemote(...args);
                    export const fetchCloudSnapshot = async (...args) => {
                        if (globalThis.__cloud.fetchCloudSnapshot) return globalThis.__cloud.fetchCloudSnapshot(...args);
                        const [profile, fixedExpenses, trips] = await Promise.all([globalThis.__cloud.fetchProfile(...args), globalThis.__cloud.fetchFixedExpenses(...args), globalThis.__cloud.fetchTrips(...args)]);
                        return {profile, fixedExpenses, trips, flexibleExpenses: [], driverInfo: null, versions: {}};
                    };
                ` };
                if (args.path === 'react-native') return { contents: 'export const Platform = { OS: "web" };' };
                return { contents: 'export const printAsync = async data => { globalThis.__print = data; }; export const printToFileAsync = async () => ({ uri: "test.pdf" }); export const isAvailableAsync = async () => false; export const shareAsync = async () => {};' };
            });
        } }],
    });
    const compiled = new Module(path.resolve('tests/isolated.cjs'), module);
    compiled.filename = path.resolve('tests/isolated.cjs');
    compiled.paths = module.paths;
    compiled._compile(result.outputFiles[0].text, compiled.filename);
    return compiled.exports;
};
