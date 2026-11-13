import ts from 'typescript';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const src=path.join(root,'apps/client/src');
const output=path.join(root,'data/runtime/valentine/input-guards-2026-10-17/active-inputs.json');
const visited=new Set(),listeners=[],delegatedRegistrations=[],external=new Set();
async function visit(file){
  if(visited.has(file))return;visited.add(file);
  const text=await readFile(file,'utf8'),tree=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
  const imports=[];
  function node(n){
    if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier))imports.push(n.moduleSpecifier.text);
    if(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword&&ts.isStringLiteral(n.arguments[0]))imports.push(n.arguments[0].text);
    if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='addEventListener'){
      listeners.push({file:path.relative(root,file).replaceAll('\\','/'),line:tree.getLineAndCharacterOfPosition(n.getStart(tree)).line+1,target:n.expression.expression.getText(tree),event:n.arguments[0]?.getText(tree),callback:n.arguments[1]?.getText(tree).split('\n')[0].slice(0,100)});
    }
    if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='listen'){
      delegatedRegistrations.push({file:path.relative(root,file).replaceAll('\\','/'),line:tree.getLineAndCharacterOfPosition(n.getStart(tree)).line+1,target:n.arguments[0]?.getText(tree),event:n.arguments[1]?.getText(tree)});
    }
    ts.forEachChild(n,node);
  }
  node(tree);
  for(const name of imports){
    if(!name.startsWith('.')){external.add(name);continue;}
    if(/\.(css|json)$/.test(name))continue;
    const candidate=path.resolve(path.dirname(file),name.endsWith('.ts')?name:name+'.ts');
    if(!candidate.startsWith(src+path.sep))continue;
    await visit(candidate);
  }
}
await visit(path.join(src,'main.ts'));
const files=[...visited].map(f=>path.relative(root,f).replaceAll('\\','/')).sort();
const legacy=['apps/client/src/menu.ts','apps/client/src/world/ThreeWorld.ts','apps/client/src/world/MinimapSystem.ts'];
const report={timestamp:new Date().toISOString(),scope:'Reachable local TS modules from main.ts including DEV dynamic imports; external packages excluded; callback semantics require tests/manual review',files,listeners,delegatedRegistrations,external:[...external].sort(),legacyNotReachable:legacy.filter(f=>!files.includes(f))};
await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2));
console.log(JSON.stringify({activeFiles:files.length,directRegistrationSites:listeners.length,delegatedRegistrations:delegatedRegistrations.length,legacyNotReachable:report.legacyNotReachable}));
