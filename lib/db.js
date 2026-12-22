// Storage: one Firestore collection, "frame", with one document per kind of thing (settings, items, lanes, notes,
// birthdays, and cache-<key>). Firestore bills per document read, so a whole list being one document makes
// showing it a single read. Each document holds its data as JSON text.
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

let store;
const doc = (name) => {
  if (!store) { if (!getApps().length) initializeApp(); store = getFirestore(); }
  return store.collection('frame').doc(name);
};
const pack = (data) => ({ json: JSON.stringify(data), updated: Date.now() });
const unpack = (snap) => (snap.exists ? JSON.parse(snap.get('json')) : undefined);

export const read = async (name, fallback) => unpack(await doc(name).get()) ?? fallback;
export const write = (name, data) => doc(name).set(pack(data));

// Reads, changes and saves in one step, so two people adding at the same moment both get their item in.
// fn gets the current value and returns the new one (it can run twice, so it must not do anything else).
export async function update(name, fallback, fn) {
  const ref = doc(name);
  return ref.firestore.runTransaction(async (t) => {
    const next = fn(unpack(await t.get(ref)) ?? fallback);
    t.set(ref, pack(next));
    return next;
  });
}

// What was saved on the settings page (lib/settings.js).
export const getSettings = () => read('settings', {});
export const saveSettings = (data) => write('settings', data);

export async function cacheGet(key) {
  const snap = await doc(`cache-${key}`).get();
  return snap.exists ? { data: unpack(snap), updated: new Date(snap.get('updated')) } : null;
}
export const cacheSet = (key, data) => write(`cache-${key}`, data);
export const cacheDrop = (...keys) => Promise.all(keys.map((k) => doc(`cache-${k}`).delete()));
// Reload next time, but keep the old value in case that fails.
export const cacheExpire = (...keys) => Promise.all(keys.map(async (k) => {
  try { await doc(`cache-${k}`).update({ updated: 0 }); } catch (err) { if (err.code !== 5) throw err; } // 5: nothing cached yet
}));

// Returns the cached value if it's younger than maxAgeMs, otherwise refreshes it.
// If the refresh fails, the last good value is kept and served.
export async function cached(key, maxAgeMs, load) {
  const hit = await cacheGet(key);
  if (hit && Date.now() - hit.updated.getTime() < maxAgeMs) return hit.data;
  let data;
  try { data = await load(hit?.data); } catch (err) {
    console.error(`refresh ${key} failed:`, err.message);
    if (hit) return hit.data;
    throw err;
  }
  try { await cacheSet(key, data); } catch (err) { console.error(`caching ${key} failed:`, err.message); } // still show it
  return data;
}
