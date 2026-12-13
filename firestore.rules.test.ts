// Verification suite documenting the Dirty Dozen payloads against CatalogLab Firestore rules.
export const dirtyDozenSecurityAudit = [
  { name: 'Cross-Tenant Create', collection: 'products', payload: { ownerId: 'attacker-uid', name: 'Hijack' }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection', collection: 'brands', payload: { ownerId: 'user-1', name: 'Test', isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Owner Hijack on Update', collection: 'clients', payload: { ownerId: 'attacker-uid' }, expected: 'PERMISSION_DENIED' },
  { name: 'Timestamp Tampering', collection: 'suppliers', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', collection: 'products', id: '../escape/path', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized String Exhaustion', collection: 'products', payload: { name: 'A'.repeat(50000) }, expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Bypass', auth: { uid: 'user-1', token: { email_verified: false } }, expected: 'PERMISSION_DENIED' },
  { name: 'Blanket List Scraping', collection: 'products', query: 'unscoped', expected: 'PERMISSION_DENIED' },
  { name: 'Audit Log Tampering', collection: 'auditLogs', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Unpublished Public Catalog Read', collection: 'publicCatalogs', id: 'draft-1', published: false, auth: null, expected: 'PERMISSION_DENIED' },
  { name: 'Public Catalog Enumeration', collection: 'publicCatalogs', op: 'list', auth: null, expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded Array Injection', collection: 'products', payload: { variants: new Array(200).fill({}) }, expected: 'PERMISSION_DENIED' },
];
