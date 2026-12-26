import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createEmptyState } from '../dist/finance.js';
import { FirebaseLedgerSync, parseFirebaseConfig, loadFirebaseConfig, storeFirebaseConfig, fingerprint } from '../dist/firebase-sync.js';
import { MAX_ENVELOPE_BYTES, utf8ByteLength, serializeEnvelope, shouldFallbackToRedirect, signInGoogleWithFallback } from '../dist/firebase-transport.js';

const config={apiKey:'test-public-api-key',authDomain:'money-test.firebaseapp.com',projectId:'money-test',appId:'1:123:web:abc'};
const clone=x=>structuredClone(x);
const settle = async(ms = 15)=>{await new Promise(resolve=>setTimeout(resolve,ms));};
async function waitUntil(check, label = 'condition', timeoutMs = 2000){
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  assert.ok(check(), `Timed out waiting for ${label} after ${timeoutMs}ms`);
}
class MemStorage{
  constructor(){this.store=new Map()}
  getItem(k){return this.store.has(k)?this.store.get(k):null}
  setItem(k,v){this.store.set(k,String(v))}
  removeItem(k){this.store.delete(k)}
}
class Vault{
  enabled=true;
  meta={};
  getMetadata(name){return clone(this.meta[name]||null)}
  async setMetadata(name,value){if(value===null)delete this.meta[name];else this.meta[name]=clone(value)}
}
class Server{
  constructor(){this.docs=new Map();this.watchers=new Map();}
  key(uid){return uid}
  transport(uid){
    const backend=this;
    return {
      currentUser:()=>({uid,email:'money@example.com'}),
      get:async who=>clone(backend.docs.get(who)||null),
      async put(who,expectedRevision,envelope){
        const found=backend.docs.get(who)||null;
        if((found?.revision||0)!==expectedRevision)throw Object.assign(new Error('Remote has changed'),{code:'REVISION_CONFLICT'});
        const entry={revision:(found?.revision||0)+1,envelope:clone(envelope)};
        backend.docs.set(who,entry);
        queueMicrotask(()=>{for(const f of backend.watchers.get(who)||[])f(clone(entry));});
        return clone(entry);
      },
      subscribe(who,fn){let watchers=backend.watchers.get(who);if(!watchers){watchers=new Set();backend.watchers.set(who,watchers);}watchers.add(fn);return()=>watchers.delete(fn)},
      signIn:async()=>({user:{uid,email:'money@example.com'}}),
      signUp:async()=>({user:{uid,email:'money@example.com'}}),
      signOut:async()=>{},resetPassword:async email=>{backend.lastResetEmail=email;},close:()=>{},
    };
  }
}
function makeDevice(server,{uid='same-user',onlineState=true,initial=null,crypto=webcrypto}={}){
  const vault=new Vault(),storage=new MemStorage();storeFirebaseConfig(config,storage);
  let ledger=initial?clone(initial):createEmptyState('2026-11-27');
  let safe=true; let online=onlineState;
  const sync=new FirebaseLedgerSync({vault,storage,crypto,readState:()=>clone(ledger),
    applyRemote:async value=>{ledger=clone(value);return true},canApplyRemote:()=>safe,
    online:()=>online,makeTransport:async()=>server.transport(uid)});
  return {sync,vault,storage,getLedger:()=>clone(ledger),putLedger:value=>{ledger=clone(value)},
    safe:value=>safe=value,online:value=>online=value};
}
const withTransaction=(device,amount,id)=>{
  const data=device.getLedger();
  data.transactions.push({id,type:'expense',amount,date:'2026-11-27',categoryId:'food',accountId:data.accounts[0].id,note:'Mẫu',createdAt:'2026-11-27T00:00:00.000Z'});
  device.putLedger(data);
};

test('Firebase config rejects secret/admin configuration and accepts only web config fields',()=>{
  assert.throws(()=>parseFirebaseConfig({projectId:'test'}));
  assert.throws(()=>parseFirebaseConfig('{bad json'));
  assert.deepEqual(parseFirebaseConfig({...config,privateKey:'secret'}),config);
  const storage=new MemStorage();storeFirebaseConfig({...config,privateKey:'secret'},storage);
  assert.equal(JSON.stringify(loadFirebaseConfig(storage)).includes('secret'),false);
});

test('new account explicitly creates encrypted cloud then second device unlocks and receives it',async()=>{
  const server=new Server();const a=makeDevice(server), b=makeDevice(server);
  await a.sync.start();assert.equal(a.sync.status().status,'empty-remote');
  let s=a.getLedger();s.profile.name='Máy A';a.putLedger(s);
  await a.sync.createCloud('a long independent password');
  assert.equal(a.sync.status().linked,true);
  assert.equal(server.docs.get('same-user').revision,1);
  assert.equal(JSON.stringify(server.docs.get('same-user')).includes('Máy A'),false);
  await b.sync.start();assert.equal(b.sync.status().status,'needs-key');
  await assert.rejects(b.sync.connectCloud('wrong password length enough'),/Sai mật khẩu/);
  assert.equal(b.getLedger().profile.name,'Bạn');
  await b.sync.connectCloud('a long independent password');
  assert.equal(b.sync.status().incoming,true);
  await b.sync.useRemote();
  assert.equal(b.getLedger().profile.name,'Máy A');
  assert.equal(b.sync.status().linked,true);
});

test('online changes automatically sync and appear on another clean device',async()=>{
  const server=new Server();const a=makeDevice(server),b=makeDevice(server);
  await a.sync.start();await a.sync.createCloud('a long independent password');
  await b.sync.start();await b.sync.connectCloud('a long independent password');await b.sync.useRemote();
  let s=a.getLedger();s.profile.name='Thay đổi A';a.putLedger(s);
  await a.sync.localChanged();
  await waitUntil(()=>b.sync.status().revision===2 && b.getLedger().profile.name==='Thay đổi A','b receives rev 2');
  assert.equal(server.docs.get('same-user').revision,2);
  assert.equal(b.getLedger().profile.name,'Thay đổi A');
  assert.equal(b.sync.status().conflict,false);
});

test('offline edits stay local and a later connection flushes only against expected revision',async()=>{
  const server=new Server();const a=makeDevice(server);
  await a.sync.start();await a.sync.createCloud('a long independent password');
  a.online(false);let s=a.getLedger();s.profile.name='Offline A';a.putLedger(s);
  await a.sync.localChanged();assert.equal(server.docs.get('same-user').revision,1);
  a.online(true);await a.sync.check();await a.sync.flush();
  await waitUntil(()=>server.docs.get('same-user').revision===2 && !a.sync.status().dirty,'a flushes rev 2');
  assert.equal(server.docs.get('same-user').revision,2);
  assert.equal(a.sync.status().dirty,false);
});

test('two offline devices making different changes never overwrite silently',async()=>{
  const server=new Server();const a=makeDevice(server), b=makeDevice(server);
  await a.sync.start();await a.sync.createCloud('a long independent password');
  await b.sync.start();await b.sync.connectCloud('a long independent password');await b.sync.useRemote();
  b.online(false);
  let bs=b.getLedger();bs.profile.name='B offline';b.putLedger(bs);await b.sync.localChanged();
  let as=a.getLedger();as.profile.name='A online';a.putLedger(as);await a.sync.localChanged();
  await waitUntil(()=>server.docs.get('same-user').revision===2,'a publishes rev 2');
  assert.equal(server.docs.get('same-user').revision,2);
  assert.equal(b.getLedger().profile.name,'B offline');
  b.online(true);await b.sync.check();
  assert.equal(b.sync.status().conflict,true);
  assert.equal(b.getLedger().profile.name,'B offline');
  await b.sync.useRemote();
  assert.equal(b.getLedger().profile.name,'A online');
  assert.equal(b.sync.status().conflict,false);
});

test('owner can explicitly keep local after conflict, with CAS preserving new external revisions',async()=>{
  const server=new Server();const a=makeDevice(server), b=makeDevice(server);
  await a.sync.start();await a.sync.createCloud('a long independent password');
  await b.sync.start();await b.sync.connectCloud('a long independent password');await b.sync.useRemote();
  b.online(false);let bs=b.getLedger();bs.profile.name='B wants to keep';b.putLedger(bs);await b.sync.localChanged();
  let as=a.getLedger();as.profile.name='A';a.putLedger(as);await a.sync.localChanged();
  await waitUntil(()=>server.docs.get('same-user').revision===2,'a publishes rev 2 before keepLocal');
  b.online(true);await b.sync.check();assert.equal(b.sync.status().conflict,true);
  await b.sync.keepLocal();assert.equal(server.docs.get('same-user').revision,3);
  assert.equal(b.sync.status().conflict,false);
});

test('open form prevents remote auto-replace until user explicitly accepts',async()=>{
  const server=new Server();const a=makeDevice(server),b=makeDevice(server);
  await a.sync.start();await a.sync.createCloud('a long independent password');
  await b.sync.start();await b.sync.connectCloud('a long independent password');await b.sync.useRemote();
  b.safe(false);const initial=b.getLedger().profile.name;
  let s=a.getLedger();s.profile.name='New remote';a.putLedger(s);await a.sync.localChanged();
  await waitUntil(()=>b.sync.status().incoming===true,'b flags incoming while form open');
  assert.equal(b.getLedger().profile.name,initial);
  assert.equal(b.sync.status().incoming,true);
  b.safe(true);await b.sync.useRemote();assert.equal(b.getLedger().profile.name,'New remote');
});

test('fingerprint captures state changes without exposing plaintext in remote envelope',async()=>{
  const a=createEmptyState('2026-11-27'),b=clone(a);b.profile.name='Secret';
  assert.notEqual(await fingerprint(a,webcrypto),await fingerprint(b,webcrypto));
});

test('repository rules are owner-scoped and deny public access', async()=>{
  const rules=await readFile(new URL('../firestore.rules',import.meta.url),'utf8');
  assert.match(rules,/request\.auth\.uid == uid/);
  assert.match(rules,/allow list, delete: if false/);
  assert.match(rules,/request\.resource\.data\.revision == resource\.data\.revision \+ 1/);
  assert.match(rules,/request\.resource\.data\.updatedAt == request\.time/);
  assert.doesNotMatch(rules,/allow read, write:\s*if true/);
});

test('service worker caches new local Firebase modules but not remote SDK or private data',async()=>{
  const sw=await readFile(new URL('../dist/sw.js',import.meta.url),'utf8');
  assert.ok(sw.includes(JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version));
  assert.match(sw,/firebase-sync\.js/);
  assert.match(sw,/firebase-transport\.js/);
  assert.doesNotMatch(sw,/www\.gstatic\.com.*APP_FILES/);
});


test('a local edit during async remote decryption never gets overwritten automatically', async()=>{
  const server = new Server();
  let pause = false;
  let signalStarted;
  const started = new Promise(resolve => { signalStarted = resolve; });
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const slowCrypto = {
    getRandomValues: array => webcrypto.getRandomValues(array),
    subtle: {
      digest: (...args) => webcrypto.subtle.digest(...args),
      importKey: (...args) => webcrypto.subtle.importKey(...args),
      deriveBits: (...args) => webcrypto.subtle.deriveBits(...args),
      encrypt: (...args) => webcrypto.subtle.encrypt(...args),
      async decrypt(...args) {
        if (pause) { pause = false; signalStarted(); await blocked; }
        return webcrypto.subtle.decrypt(...args);
      },
    },
  };
  const a=makeDevice(server),b=makeDevice(server,{crypto:slowCrypto});
  await a.sync.start();await a.sync.createCloud('a long independent password');
  await b.sync.start();await b.sync.connectCloud('a long independent password');await b.sync.useRemote();
  pause = true;
  const aData=a.getLedger();aData.profile.name='Cập nhật cloud';a.putLedger(aData);
  await a.sync.localChanged();
  await started;
  const bData=b.getLedger();bData.profile.name='Giao dịch lưu tại máy';b.putLedger(bData);
  release();
  await waitUntil(()=>b.sync.status().conflict===true && b.sync.status().incoming===true,'b flags conflict after slow decrypt');
  assert.equal(b.getLedger().profile.name,'Giao dịch lưu tại máy');
  assert.equal(b.sync.status().conflict,true);
  assert.equal(b.sync.status().incoming,true);
});

test('password reset uses Firebase Auth without revealing whether the account exists', async()=>{
  const server=new Server(),a=makeDevice(server);
  await a.sync.start();
  await assert.rejects(a.sync.resetPassword('not-an-email'),/email hợp lệ/);
  await a.sync.resetPassword('user@example.com');
  assert.equal(server.lastResetEmail,'user@example.com');
});

test('sign-out invalidates in-flight remote decryption', async()=>{
  const server=new Server(),a=makeDevice(server),b=makeDevice(server);
  await a.sync.start(); await a.sync.createCloud('a long independent password');
  await b.sync.start(); await b.sync.connectCloud('a long independent password'); await b.sync.useRemote();
  // Receive for an old identity must not apply to a signed-out ledger.
  const remote = await b.sync.transport.get('same-user');
  const receiving = b.sync._receive({...remote,revision:remote.revision+1});
  await b.sync.signOut();
  await receiving;
  assert.equal(b.sync.status().signedIn,false);
  assert.equal(b.sync.status().linked,false);
});

test('app checks pending vault writes and PWA update, and cloud-key confirmation before overwriting',async()=>{
  const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
  assert.match(app,/await cloud\.flush\(\)/);
  assert.match(app,/if \(savingLedger \|\| cloudBusy\) return false/);
  assert.match(app,/firebase-cloud-confirm/);
  assert.match(app,/firebase-reset-password/);
});

test('older remote decrypt completion cannot roll back a newer Firestore revision', async()=>{
  const server = new Server();
  let pauseNext = false, signalPause, release;
  const paused = new Promise(resolve => { signalPause = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const slowCrypto = {
    getRandomValues: array => webcrypto.getRandomValues(array),
    subtle: {
      digest: (...args) => webcrypto.subtle.digest(...args),
      importKey: (...args) => webcrypto.subtle.importKey(...args),
      deriveBits: (...args) => webcrypto.subtle.deriveBits(...args),
      encrypt: (...args) => webcrypto.subtle.encrypt(...args),
      async decrypt(...args) {
        if (pauseNext) { pauseNext = false; signalPause(); await gate; }
        return webcrypto.subtle.decrypt(...args);
      },
    },
  };
  const a=makeDevice(server),b=makeDevice(server,{crypto:slowCrypto});
  await a.sync.start();await a.sync.createCloud('a long independent password');
  await b.sync.start();await b.sync.connectCloud('a long independent password');await b.sync.useRemote();
  pauseNext = true;
  let ledger=a.getLedger();ledger.profile.name='Old remote';a.putLedger(ledger);
  await a.sync.localChanged(); await paused;
  ledger=a.getLedger();ledger.profile.name='Newest remote';a.putLedger(ledger);
  await a.sync.localChanged();
  await waitUntil(()=>b.sync.status().revision===3 && b.getLedger().profile.name==='Newest remote','b applies rev 3');
  assert.equal(b.getLedger().profile.name,'Newest remote');
  release(); await settle();
  assert.equal(b.getLedger().profile.name,'Newest remote');
  assert.equal(b.sync.status().revision,3);
});

test('fresh devices use the site config and existing devices keep their project', () => {
  const storage = new MemStorage();
  assert.equal(loadFirebaseConfig(storage).projectId, 'money-management-9dd1f');
  assert.equal(loadFirebaseConfig(storage, null), null);
  assert.deepEqual(loadFirebaseConfig(storage, config), config);
  const previous = { ...config, projectId: 'previous-project' };
  storeFirebaseConfig(previous, storage);
  assert.deepEqual(loadFirebaseConfig(storage, config), previous);
});

test('Google opens from the click and signing in never publishes the local book', async () => {
  const server = new Server(), device = makeDevice(server);
  device.vault.enabled = false;
  const ledger = device.getLedger();
  let opened = 0;
  device.sync.makeTransport = async () => ({
    ...server.transport('google-uid'),
    currentUser: () => null,
    signInGoogle: () => {
      opened++;
      return Promise.resolve({ user: { uid: 'google-uid', email: 'sample@example.com' } });
    },
  });
  await device.sync.start();
  const signingIn = device.sync.signInGoogle();
  assert.equal(opened, 1);
  await signingIn;
  assert.equal(device.sync.status().email, 'sample@example.com');
  assert.equal(device.sync.status().linked, false);
  assert.equal(server.docs.size, 0);
  assert.deepEqual(device.getLedger(), ledger);
  await device.sync.signOut();
  assert.equal(device.sync.status().signedIn, false);
});

test('cancelled Google sign-in leaves the device ledger and connection untouched', async () => {
  const server = new Server(), device = makeDevice(server);
  const ledger = device.getLedger();
  device.sync.makeTransport = async () => ({
    ...server.transport('sample'),
    currentUser: () => null,
    signInGoogle: async () => { throw Object.assign(new Error('Closed'), { code: 'auth/popup-closed-by-user' }); },
  });
  await device.sync.start();
  await assert.rejects(device.sync.signInGoogle(), { code: 'auth/popup-closed-by-user' });
  assert.equal(device.sync.status().signedIn, false);
  assert.equal(server.docs.size, 0);
  assert.deepEqual(device.getLedger(), ledger);
});

function automaticDevice(server, options = {}) {
  const device = makeDevice(server, options);
  device.sync.automatic = true;
  device.vault.enabled = false;
  return device;
}

test('Google account opens without passwords or downloads and both devices save automatically', async () => {
  const server = new Server(), a = automaticDevice(server);
  withTransaction(a, 25000, 'e1');
  await a.sync.start();
  assert.equal(server.docs.get('same-user').revision, 1);
  const b = automaticDevice(server);
  await b.sync.start();
  assert.deepEqual(b.getLedger(), a.getLedger());
  withTransaction(b, 12000, 'e2');
  await b.sync.localChanged();
  await waitUntil(()=>a.sync.status().revision===2 && a.sync.status().status==='synced' && a.getLedger().transactions.length===2,'a syncs e2');
  assert.deepEqual(a.getLedger(), b.getLedger());
  assert.equal(a.sync.status().status,'synced');
});

test('empty sign-in never seeds an empty cloud and conflicting first connections keep both books', async () => {
  const server = new Server(), a = automaticDevice(server), b = automaticDevice(server);
  await a.sync.start(); assert.equal(server.docs.size, 0);
  withTransaction(a, 27, 'on-a'); await a.sync.localChanged();
  withTransaction(b, 53, 'on-b'); await b.sync.start();
  assert.equal(b.sync.status().conflict,true);
  assert.equal(b.getLedger().transactions[0].id,'on-b');
  assert.equal(server.docs.get('same-user').envelope.state.transactions[0].id,'on-a');
  await b.sync.keepLocal();
  await waitUntil(()=>a.sync.status().revision===2 && a.getLedger().transactions[0]?.id==='on-b','a receives keepLocal rev 2');
  assert.equal(a.getLedger().transactions[0].id,'on-b');
});

test('offline edits catch up after a reload through the durable account checkpoint', async () => {
  const server = new Server(), a = automaticDevice(server);
  withTransaction(a, 400, 'first'); await a.sync.start();
  a.online(false); withTransaction(a, 700, 'queued'); await a.sync.localChanged();
  assert.equal(server.docs.get('same-user').revision,1);
  const reloaded = automaticDevice(server, {initial:a.getLedger()});
  reloaded.sync.bookStorage=a.storage;
  await reloaded.sync.start(); await reloaded.sync.flush();
  await waitUntil(()=>server.docs.get('same-user').revision===2,'reloaded flushes queued edit');
  assert.equal(server.docs.get('same-user').revision,2);
  assert.deepEqual(server.docs.get('same-user').envelope.state.transactions.map(t=>t.id),['first','queued']);
});

test('legacy protection stays in place until migration is explicitly selected', async () => {
  const server = new Server(), old = makeDevice(server);
  withTransaction(old, 300, 'protected'); await old.sync.start();
  await old.sync.createCloud('example ledger password');
  // 1. New device sees needs-key and cannot silently migrate protected cloud
  const b = automaticDevice(server); await b.sync.start();
  assert.equal(b.sync.status().status, 'needs-key');
  const before=clone(server.docs.get('same-user'));
  await assert.rejects(()=>b.sync.enableAccountSync());
  assert.deepEqual(server.docs.get('same-user'),before);
  // 2. Owner explicitly selects migration on unlocked device; b converges to same revision & single transaction
  old.sync.automatic=true;
  await old.sync.enableAccountSync();
  const targetRev = server.docs.get('same-user').revision;
  await waitUntil(()=>b.sync.status().revision===targetRev && b.sync.status().status==='synced','b converges after explicit migration');
  assert.equal(old.sync.status().revision, targetRev);
  assert.equal(b.sync.status().revision, targetRev);
  assert.equal(b.getLedger().transactions.length, 1);
  assert.equal(b.getLedger().transactions[0].id, 'protected');
  assert.deepEqual(b.getLedger(),old.getLedger());
  assert.equal(old.sync.status().accountMode,true);
});

test('device books isolate local records, vault settings and backup scopes across sign-outs and users', async () => {
  const {openDeviceBooks}=await import('../dist/device-books.js');
  const storage=new MemStorage();
  const first=openDeviceBooks(storage);
  first.storage.setItem('vi-minh:v1','old ledger');
  assert.equal(first.select('project','A'),true);
  assert.equal(first.select('project',null),false);
  const guest=openDeviceBooks(storage);
  assert.equal(guest.storage.getItem('vi-minh:v1'),null);
  assert.equal(guest.select('project','B'),false);
  const second=openDeviceBooks(storage); assert.notEqual(first.prefix,second.prefix);
  assert.equal(second.storage.getItem('vi-minh:v1'),null);
  second.storage.setItem('vi-minh:v1','second ledger');
  second.select('project','A');
  assert.equal(openDeviceBooks(storage).storage.getItem('vi-minh:v1'),'old ledger');
});

test('independent offline edits stay on their respective devices until the owner resolves them', async () => {
  const server = new Server(), a=automaticDevice(server), b=automaticDevice(server);
  withTransaction(a, 1200, 'seed'); await a.sync.start(); await b.sync.start();
  b.online(false);
  withTransaction(b, 350, 'phone-only'); await b.sync.localChanged();
  withTransaction(a, 650, 'desktop-only'); await a.sync.localChanged();
  await waitUntil(()=>server.docs.get('same-user').revision===2,'a pushes desktop-only');
  b.online(true); await b.sync.resume();
  await waitUntil(()=>b.sync.status().conflict===true,'b detects offline conflict');
  assert.equal(b.sync.status().conflict,true);
  assert.ok(b.getLedger().transactions.some(t=>t.id==='phone-only'));
  assert.ok(server.docs.get('same-user').envelope.state.transactions.some(t=>t.id==='desktop-only'));
  await b.sync.useRemote();
  assert.deepEqual(b.getLedger(),a.getLedger());
});

test('an account cannot claim a surviving legacy vault owned by another account',async()=>{
  const {openDeviceBooks}=await import('../dist/device-books.js');
  const storage=new MemStorage(), book=openDeviceBooks(storage);
  book.storage.setItem('vi-minh:v1','first account');
  assert.equal(book.select('project','B',{projectId:'project',uid:'A'}),false);
  const second=openDeviceBooks(storage);
  assert.equal(second.belongsTo('project','B'),true);
  assert.equal(second.storage.getItem('vi-minh:v1'),null);
});

test('Firestore envelope limit checks UTF-8 byte length instead of UTF-16 length', () => {
  assert.equal(utf8ByteLength('ắ'), 3);
  const vietnamesePayload = { note: 'ắ'.repeat(270_000) };
  const raw = JSON.stringify(vietnamesePayload);
  assert.ok(raw.length < MAX_ENVELOPE_BYTES, 'UTF-16 length is below 780k');
  assert.ok(utf8ByteLength(raw) > MAX_ENVELOPE_BYTES, 'UTF-8 byte length exceeds 780k');
  assert.throws(() => serializeEnvelope(vietnamesePayload), error => error.code === 'TOO_LARGE');
  const smallPayload = { note: 'ắ'.repeat(1000) };
  assert.equal(serializeEnvelope(smallPayload), JSON.stringify(smallPayload));
});

test('Google sign-in falls back to redirect on popup-blocked/unsupported environments and restores redirect result on init', async () => {
  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-blocked' }), true);
  assert.equal(shouldFallbackToRedirect({ code: 'auth/operation-not-supported-in-this-environment' }), true);
  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-closed-by-user' }), false);

  let redirected = 0;
  const fakeAuthApi = {
    signInWithPopup: async () => { throw Object.assign(new Error('Blocked'), { code: 'auth/popup-blocked' }); },
    signInWithRedirect: async () => { redirected++; },
  };
  const fallbackResult = await signInGoogleWithFallback(fakeAuthApi, {}, {});
  assert.deepEqual(fallbackResult, { redirected: true });
  assert.equal(redirected, 1);

  const closedAuthApi = {
    signInWithPopup: async () => { throw Object.assign(new Error('Closed'), { code: 'auth/popup-closed-by-user' }); },
    signInWithRedirect: async () => { redirected++; },
  };
  await assert.rejects(() => signInGoogleWithFallback(closedAuthApi, {}, {}), { code: 'auth/popup-closed-by-user' });
  assert.equal(redirected, 1);

  const server = new Server(), device = makeDevice(server);
  let redirectCalls = 0;
  device.sync.makeTransport = async () => ({
    ...server.transport('redirect-uid'),
    currentUser: () => null,
    signInGoogle: async () => { throw Object.assign(new Error('Unsupported'), { code: 'auth/operation-not-supported-in-this-environment' }); },
    signInGoogleRedirect: async () => { redirectCalls++; },
    getRedirectResult: async () => null,
  });
  await device.sync.start();
  const signRes = await device.sync.signInGoogle();
  assert.equal(redirectCalls, 1);
  assert.equal(signRes.redirected, true);

  // Returning from redirect on a fresh app load picks up getRedirectResult().
  const returned = makeDevice(server);
  returned.sync.makeTransport = async () => ({
    ...server.transport('redirect-uid'),
    currentUser: () => null,
    getRedirectResult: async () => ({ user: { uid: 'redirect-uid', email: 'ios@example.com' } }),
  });
  await returned.sync.start();
  assert.equal(returned.sync.status().signedIn, true);
  assert.equal(returned.sync.status().email, 'ios@example.com');
});

test('needsSignOutWarning flags dirty offline edits and conflicts before sign-out', async () => {
  const server = new Server(), a = automaticDevice(server), b = automaticDevice(server);
  withTransaction(a, 10000, 'seed');
  await a.sync.start();
  assert.equal(a.sync.needsSignOutWarning(), false);

  a.online(false);
  withTransaction(a, 25000, 'offline-edit');
  await a.sync.localChanged();
  assert.equal(a.sync.status().dirty, true);
  assert.equal(a.sync.needsSignOutWarning(), true);

  await b.sync.start();
  withTransaction(b, 35000, 'remote-edit');
  await b.sync.localChanged();
  await waitUntil(()=>server.docs.get('same-user').revision===2,'b pushes remote-edit');
  a.online(true);
  await a.sync.check();
  assert.equal(a.sync.status().conflict, true);
  assert.equal(a.sync.needsSignOutWarning(), true);

  await a.sync.signOut();
  assert.equal(a.sync.needsSignOutWarning(), false);
});

test('app UI wires sign-out guard, undo toast, bookEpoch cross-book protection, partial search, accordions, quick-entry and reimbursable toggle', async () => {
  const app = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
  assert.match(app, /needsSignOutWarning\(\)/);
  assert.match(app, /actionLabel:'Hoàn tác'/);
  assert.match(app, /const deletedBookEpoch=bookEpoch/);
  assert.match(app, /if\(bookEpoch!==deletedBookEpoch\|\|books\.prefix!==deletedBookPrefix/);
  assert.match(app, /function renderTransactionResults\(/);
  assert.match(app, /settings-accordion/);
  assert.match(app, /quick-entry-input/);
  assert.match(app, /toggle-reimbursed/);
});
