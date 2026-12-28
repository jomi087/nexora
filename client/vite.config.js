import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const standardFontsDir = path.resolve(
  __dirname,
  'node_modules/pdfjs-dist/standard_fonts'
);

function pdfjsStandardFontsPlugin() {
  return {
    name: 'pdfjs-standard-fonts',
    configureServer(server) {
      server.middlewares.use('/pdfjs-standard-fonts', (req, res, next) => {
        const fileName = path.basename((req.url || '').split('?')[0]);
        const filePath = path.join(standardFontsDir, fileName);
        if (
          fileName &&
          fs.existsSync(filePath) &&
          fs.statSync(filePath).isFile()
        ) {
          res.setHeader('Content-Type', 'application/octet-stream');
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        next();
      });
    },
    generateBundle() {
      if (!fs.existsSync(standardFontsDir)) return;
      for (const fileName of fs.readdirSync(standardFontsDir)) {
        const filePath = path.join(standardFontsDir, fileName);
        if (fs.statSync(filePath).isFile()) {
          this.emitFile({
            type: 'asset',
            fileName: `pdfjs-standard-fonts/${fileName}`,
            source: fs.readFileSync(filePath),
          });
        }
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsStandardFontsPlugin()],
  server: {
    fs: {
      allow: [__dirname, path.resolve(__dirname, '../server/src/upload')],
    },
  },
});
