import { createReadStream, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Connect, type Plugin } from 'vite';

/** Serves the 5 GB of stars that pipeline/stars_all.py makes, if they are there, to use them without putting them on a server first. */
function moreStars(): Plugin {
  const folder = fileURLToPath(new URL('../../data/stars-deep/', import.meta.url));
  const serve = ({ middlewares }: { middlewares: Connect.Server }) => {
    middlewares.use('/stars-deep', (request, response, next) => {
      const name = ['index.json', 'stars.bin', 'ids.bin'].find((file) => request.url === `/${file}`);
      if (!name || !existsSync(folder + name)) return next();
      const { size } = statSync(folder + name);
      const [, first, last] = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? '')?.map(Number) ?? [];
      const type = name.endsWith('.json') ? 'application/json' : 'application/octet-stream';
      if (first === undefined || last === undefined) {
        response.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
        createReadStream(folder + name).pipe(response);
      } else if (first > last || last >= size) {
        response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
      } else {
        response.writeHead(206, { 'Content-Type': type, 'Content-Length': last - first + 1, 'Content-Range': `bytes ${first}-${last}/${size}` });
        createReadStream(folder + name, { start: first, end: last }).pipe(response);
      }
    });
  };
  return { name: 'more-stars', configureServer: serve, configurePreviewServer: serve };
}

export default defineConfig({
  // Relative links, because GitHub Pages serves the site from /universe-explorer/ rather than the root.
  base: './',
  server: { port: 5180, strictPort: true },
  plugins: [moreStars()],
});
