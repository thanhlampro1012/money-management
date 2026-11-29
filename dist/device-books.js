// The first account keeps the original device ledger, backups and optional vault.
const PRIMARY = 'money-management:first-book-owner:v1';
export const ACTIVE_BOOK = 'money-management:active-book:v1';
const accountId = (project, uid) => JSON.stringify([project, uid]);

export function openDeviceBooks(storage) {
  const prefixFor = (active, first) => !first || active === first ? '' :
    'money-management:book:' + encodeURIComponent(active || 'guest') + ':';
  let prefix = '';
  try { prefix = prefixFor(storage.getItem(ACTIVE_BOOK), storage.getItem(PRIMARY)); }
  catch { /* LedgerStore will surface storage errors. */ }
  const key = name => prefix + name;
  return {
    prefix, key,
    storage: {
      getItem: name => storage.getItem(key(name)),
      setItem: (name, value) => storage.setItem(key(name), value),
      removeItem: name => storage.removeItem(key(name)),
    },
    select(project, uid, legacyOwner) {
      const active = uid ? accountId(project, uid) : null;
      let first = storage.getItem(PRIMARY);
      if (!first && active) {
        first = legacyOwner?.uid && legacyOwner?.projectId ?
          accountId(legacyOwner.projectId, legacyOwner.uid) : active;
        storage.setItem(PRIMARY, first);
      }
      if (active) storage.setItem(ACTIVE_BOOK, active);
      else storage.removeItem(ACTIVE_BOOK);
      return prefix === prefixFor(active, first);
    },
    belongsTo(project, uid) {
      return storage.getItem(ACTIVE_BOOK) === accountId(project, uid) && this.isCurrent();
    },
    isCurrent() {
      return prefix === prefixFor(storage.getItem(ACTIVE_BOOK), storage.getItem(PRIMARY));
    },
  };
}
