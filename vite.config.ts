import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function localJsonDbPlugin(): Plugin {
  const dbPath = path.resolve(__dirname, 'local-db.json');

  const readDb = (): Record<string, unknown> => {
    try {
      if (fs.existsSync(dbPath)) {
        const raw = fs.readFileSync(dbPath, 'utf-8');
        return raw ? JSON.parse(raw) : {};
      }
    } catch {
      // ignore parse/read errors
    }
    return {};
  };

  const writeDb = (data: Record<string, unknown>) => {
    const nextRaw = JSON.stringify(data, null, 2);
    try {
      if (fs.existsSync(dbPath) && fs.readFileSync(dbPath, 'utf-8') === nextRaw) {
        return;
      }
    } catch {
      // ignore read error
    }
    fs.writeFileSync(dbPath, nextRaw, 'utf-8');
  };

  const attachMiddleware = (middlewares: any) => {
    middlewares.use('/api/db', (req: any, res: any, next: any) => {
      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(readDb()));
        return;
      }
      if (req.method === 'POST') {
        let body = '';
        req.on('data', (chunk: Buffer) => {
          body += chunk.toString();
        });
        req.on('end', () => {
          try {
            const payload = body ? JSON.parse(body) : {};
            if (payload.__clear) {
              writeDb({
                prasat_v3_members: [],
                prasat_v3_expenses: [],
                prasat_v3_bank: [],
                prasat_v3_op2567p1: [],
                prasat_v3_op2567p2: [],
                prasat_v3_op2565: [],
                prasat_v3_auditlogs: [],
                prasat_v3_initial_imports: [],
              });
            } else {
              const current = readDb();
              if (payload.key) {
                current[payload.key] = payload.value;
              }
              writeDb(current);
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
          }
        });
        return;
      }
      next();
    });
  };

  return {
    name: 'local-json-db',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), localJsonDbPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: ['**/local-db.json'],
            },
    },
  };
});
