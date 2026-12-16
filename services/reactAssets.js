const fs = require('node:fs');
const path = require('node:path');

// Vite's manifest supplies the hashed JS and CSS names for production builds.
module.exports = function reactAssets() {
    if (process.env.VITE_DEV_SERVER === 'true' && process.env.NODE_ENV !== 'production') {
        return { dev: true, script: null, styles: [] };
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/react/.vite/manifest.json'), 'utf8'));
    const entry = manifest['src/main.jsx'];
    if (!entry) throw new Error('React build missing. Run npm run build.');
    const styles = new Set();
    const visited = new Set();
    function collect(chunk) {
        if (visited.has(chunk)) return;
        visited.add(chunk);
        for (const key of chunk.imports || []) collect(manifest[key]);
        for (const css of chunk.css || []) styles.add(`/react/${css}`);
    }
    collect(entry);
    return { dev: false, script: `/react/${entry.file}`, styles: [...styles] };
};
