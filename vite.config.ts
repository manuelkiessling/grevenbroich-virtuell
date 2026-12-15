import { readFileSync } from 'node:fs'
import { application, api } from './server/http.ts'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { target: 'es2020' },
  plugins: [
    {
      name: 'grevenbroich-catalog',
      configureServer(server) {
        server.middlewares.use(api(application('public')))
      },
      configurePreviewServer(server) {
        server.middlewares.use(api(application('dist')))
      },
      generateBundle() {
        for (const [fileName, source] of application('public'))
          this.emitFile({ type: 'asset', fileName, source })
      },
    },
    {
      name: 'font-licenses',
      generateBundle() {
        for (const name of ['fraunces', 'dm-sans']) {
          this.emitFile({
            type: 'asset',
            fileName: 'licenses/' + name + '.txt',
            source: readFileSync('node_modules/@fontsource-variable/' + name + '/LICENSE', 'utf8'),
          })
        }
      },
    },
  ],
})
