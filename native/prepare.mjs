import { mkdir,readFile,writeFile,copyFile,readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import Cube from 'cubejs'
import ts from 'typescript'
import { build } from 'vite'

const root=fileURLToPath(new URL('../',import.meta.url))
const dest=resolve(root,'native/generated')
await mkdir(dest,{recursive:true})
execFileSync(process.execPath,['scripts/models.mjs'],{cwd:root, stdio:'inherit'})
await build({root,configFile:false, logLevel:'warn', publicDir:false,plugins:[{
  name:'native-compute-only', enforce:'pre',
  resolveId(source,importer) {
    if(source==='../solve.js' && importer?.endsWith('pocket.js')) return '\0native-background'
  },
  load(id) { if(id==='\0native-background') return 'export function solveBetween(){throw Error("Use the native compute thread")}' }
}],build:{
  target:'es2015',outDir:dest,emptyOutDir:true,minify:false,
  lib:{entry:resolve(root,'native/rules.js'),name:'CubeRules',formats:['iife'],fileName:()=> 'rules.js'},
  commonjsOptions:{transformMixedEsModules:true}
}})
Cube.initSolver()
await writeFile(resolve(dest,'tables.json'),JSON.stringify({moves:Cube.moveTables,pruning:Cube.pruningTables}))
await copyFile(resolve(root,'node_modules/cubejs/LICENSE'),resolve(dest,'cubejs-LICENSE.txt'))
await copyFile(resolve(root,'vendor/liquid-glass/LICENSE'),resolve(dest,'liquid-glass-LICENSE.txt'))
await copyFile(resolve(root,'vendor/liquid-ui/LICENSE'),resolve(dest,'LiquidUI-LICENSE.txt'))
await copyFile(resolve(root,'vendor/liquid-ui/native/assets/fonts/OFL.txt'),resolve(dest,'fonts-OFL.txt'))
const polyfills=await readFile(resolve(root,'native/polyfills.js'),'utf8')
const rules=await readFile(resolve(dest,'rules.js'),'utf8')
// Qt V4 supports modern builtins but its destructuring implementation differs
// from V8. Lower syntax only; Set, Map and typed-array semantics are preserved.
const portable=ts.transpileModule(rules,{compilerOptions:{
  target:ts.ScriptTarget.ES5, downlevelIteration:true, module:ts.ModuleKind.None,
  removeComments:true, allowJs:true
}}).outputText
await writeFile(resolve(dest,'rules.js'),polyfills+'\n'+portable)

for(const file of await readdir(resolve(root,'public/models'))){
  if(file.endsWith('.json')) await copyFile(resolve(root,'public/models',file),resolve(dest,file))
}

for(const file of await readdir(resolve(root,'native/licenses')))await copyFile(resolve(root,'native/licenses',file),resolve(dest,file))

// Resolve the same normalized aliases, model IDs and original-host links as Web.
// Generate the display index on the build host to keep native startup inexpensive.
const referenceBuild=await build({root,configFile:false,logLevel:'warn',publicDir:false,
  build:{write:false,minify:false,lib:{entry:resolve(root,'src/catalog/library.js'),formats:['es']}}
})
const output=(Array.isArray(referenceBuild)?referenceBuild[0]:referenceBuild).output
const module=await import('data:text/javascript;base64,'+Buffer.from(output.find(x=>x.type==='chunk').code).toString('base64'))
await writeFile(resolve(dest,'reference-index.json'),JSON.stringify(module.references))
for(const file of ['references.json','collection.json'])await copyFile(resolve(root,'src/catalog',file),resolve(dest,file))
