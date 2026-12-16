import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig(({ command }) => ({
    plugins: [react()],

    base: command === 'serve' ? '/' : '/react/',

    input: resolve(import.meta.dirname, 'src/main.jsx'),

    server: {
        port: 5173,
        strictPort: true,

        cors: {
            origin: 'http://localhost:3000'
        },

        proxy: {
            '/auth': 'http://localhost:3000',
            '/customer-auth': {
                target: 'http://localhost:3000',
                changeOrigin: true
            },
            '^/cashier/(menu|orders)': 'http://localhost:3000',
            '/api': {
                target: 'http://localhost:3000',
                changeOrigin: true
            },
            '/react': {
                target: 'http://localhost:3000',
                changeOrigin: true
            },
            '/css': {
                target: 'http://localhost:3000',
                changeOrigin: true
            },
            '/manager': {
                target: 'http://localhost:3000',
                changeOrigin: true
            }
        }
    },

    build: {
        outDir: resolve(import.meta.dirname, '../public/react'),
        emptyOutDir: true,
        manifest: true
    }
}));