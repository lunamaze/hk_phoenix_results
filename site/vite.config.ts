import { defineConfig, type Plugin } from 'vite'

// GitHub Pages serves 404.html for unknown paths. Emitting a copy of index.html as 404.html
// lets deep links like /hk_phoenix_results/players/<name> load the single-page app.
function spaFallback404(): Plugin {
  return {
    name: 'spa-fallback-404',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const indexHtml = bundle['index.html']
      if (indexHtml && indexHtml.type === 'asset') {
        this.emitFile({
          type: 'asset',
          fileName: '404.html',
          source: indexHtml.source,
        })
      }
    },
  }
}

export default defineConfig({
  base: '/hk_phoenix_results/',
  plugins: [spaFallback404()],
})
