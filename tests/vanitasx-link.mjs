// Run from the project root with Node 24+ against the isolated SQLite fixture.
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import './fixtures.mts';
registerHooks({resolve(spec,ctx,next){
 if(spec==='server-only')return {url:"data:text/javascript,export default {}",shortCircuit:true};
 if(spec==='next/server'||spec==='next/headers')return next(spec+'.js',ctx);
 if(spec.startsWith('.')&&ctx.parentURL?.endsWith('.ts')&&existsSync(new URL(spec+'.ts',ctx.parentURL)))return next(spec+'.ts',ctx);
 return next(spec,ctx)
}});
const {NextRequest}=await import("next/server.js");
const route=await import("../app/api/auth/[...path]/route.ts");
import assert from 'node:assert/strict';
const native=globalThis.fetch;
let email='qa@example.invalid',sub='vanitas-1';
globalThis.fetch=async (url,opts)=>{
 const res=await native(url,opts);
 if(String(url)==='https://vanitasx.com/api/v1/oauth/userinfo'){
  const data=await res.json();
  return Response.json({data:{...data.data,email,id:sub}});
 }
 return res;
};
const base='https://arabcode.bmg-inc.web.id';
async function call(path,cookie='',data){
 const method=data?'POST':'GET';
 return route[method](new NextRequest(base+'/api/auth/'+path,{method,headers:{cookie,origin:base,'content-type':'application/json'},body:data?JSON.stringify(data):undefined}),{params:Promise.resolve({path:path.split('?')[0].split('/')})});
}
function cookie(r,k){
 const name='__Host-arab-'+k;
 const v=r.cookies.get(name)?.value;
 return v?name+'='+v:'';
}
async function sign(provider,jar='',linkVanitas=false,forged=false){
 const start=await call('start/'+provider,jar,{lang:'ar',linkVanitas});
 assert.equal(start.status,200);
 const p=new URL((await start.json()).url).searchParams;
 return call('callback/'+provider+'?code='+p.get('code_challenge')+'.nonce&state='+(forged?'bad':p.get('state')),[cookie(start,'oauth'),jar].join('; '));
}
const session=r=>cookie(r,'session');
const link=r=>cookie(r,'vx-link');
const original=await sign('github');
assert.ok(session(original));
const duplicate=await sign('vanitasx');
assert.match(duplicate.headers.get('location'),/existing&link=vanitasx/);
assert.ok(!session(duplicate));
const pending=cookie(duplicate,'vx-pending');
assert.ok(pending);
assert.ok(!link(await sign('github',pending)));
const verified=await sign('github',pending,true);
assert.ok(link(verified));
assert.ok(!session(await sign('vanitasx',link(verified),false,true)));
assert.ok(!session(await sign('vanitasx',link(verified)+'broken')));
sub='another';
assert.ok(!session(await sign('vanitasx',link(verified))));
sub='vanitas-1';
const returned=await sign('vanitasx',link(verified));
assert.ok(session(returned));
const {store}=await import('../lib/auth/store.ts');
const {digest}=await import('../lib/auth/crypto.ts');
const user=async r=>store({op:'session',hash:digest(session(r).split('=')[1])});
assert.equal((await user(original)).id,(await user(returned)).id);
email='new@example.invalid';sub='fresh';
assert.ok(session(await sign('vanitasx')));
console.log('PASS collision, explicit consent, forged state, tampered link, different identity, same original account, fresh signup');
const {index,seal,passwordHash}=await import('../lib/auth/crypto.ts');
email='mailbox@example.invalid';sub='mailbox-subject';
const password='Only-used-in-the-local-fixture-57';
const key=index('email',email);
await store({op:'create',id:'mail-test',provider:'email',subject:key,emailKey:key,username:index('username','mailtest'),profile:seal('profile',{email,name:'Test'}),password:await passwordHash(password),verified:1});
const mailProof=cookie(await sign('vanitasx'),'vx-pending');
assert.ok(mailProof);
assert.ok(!link(await sign('github',mailProof,true)));
assert.ok(!link(await call('login',mailProof,{email,password:'wrong',linkVanitas:true})));
const mailLogin=await call('login',mailProof,{email,password,linkVanitas:true});
assert.ok(link(mailLogin));
assert.equal((await user(await sign('vanitasx',link(mailLogin)))).id,'mail-test');
const now=Date.now;
try {
 Date.now=()=>now()+31*86400000;
 assert.ok(!session(await sign('vanitasx',link(mailLogin))));
} finally { Date.now=now; }
console.log('PASS mismatched email, invalid password, email login, link expiry');
