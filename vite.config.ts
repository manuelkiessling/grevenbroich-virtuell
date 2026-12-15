import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { target: 'es2020' },
  plugins: [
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
