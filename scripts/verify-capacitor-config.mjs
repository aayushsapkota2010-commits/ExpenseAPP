import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const tsConfig = readFileSync(join(root, 'capacitor.config.ts'), 'utf8')
const androidConfigPath = join(root, 'android', 'app', 'src', 'main', 'assets', 'capacitor.config.json')
const androidPublic = join(root, 'android', 'app', 'src', 'main', 'assets', 'public')

if (/server\s*:\s*\{[\s\S]*?\burl\s*:/.test(tsConfig)) {
  throw new Error('capacitor.config.ts must not define server.url in production')
}
if (!existsSync(androidConfigPath)) {
  throw new Error('Missing android/app/src/main/assets/capacitor.config.json — run npx cap sync android')
}
const androidConfig = JSON.parse(readFileSync(androidConfigPath, 'utf8'))
if (androidConfig.server?.url) {
  throw new Error(`Android config has a development server.url override: ${androidConfig.server.url}`)
}
if (/localhost:5173/.test(JSON.stringify(androidConfig))) {
  throw new Error('Android config references localhost:5173')
}
if (!existsSync(join(androidPublic, 'index.html'))) {
  throw new Error('Missing bundled production index.html in android assets — run npx cap sync android')
}
const assetsDir = join(androidPublic, 'assets')
const assetFiles = existsSync(assetsDir) ? readdirSync(assetsDir) : []
if (!assetFiles.some((name) => /^index-.*\.js$/.test(name)) || !assetFiles.some((name) => /^index-.*\.css$/.test(name))) {
  throw new Error('Bundled Vite production JS/CSS chunks are missing from android assets')
}
console.log('Capacitor production config OK: bundled dist assets, no server.url override.')
