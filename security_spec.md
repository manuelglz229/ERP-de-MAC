# CatalogLab Security Specification (Phase 0)

## 1. Data Invariants
1. Every private ERP/PIM document (`workspaces`, `categories`, `brands`, `manufacturers`, `products`, `suppliers`, `productSuppliers`, `sellers`, `clientGroups`, `clients`, `stores`, `distributors`, `tariffs`, `documents`, `savedFilters`, `auditLogs`, `digitalCatalogs`) belongs strictly to `ownerId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
3. All document IDs match `^[a-zA-Z0-9_-]+$` and `size() <= 128`.
4. All strings enforce bounded `.size()` limits; all arrays enforce `.size() <= MAX`.
5. `auditLogs` are append-only (`create` only; no client `update` or `delete` on audit records).
6. `publicCatalogs/{slug}` allows unauthenticated `get` ONLY when `resource.data.published == true`. Unauthenticated `list` queries are forbidden so tenants' unpublished or private catalog lists cannot be scraped.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Create**: Creating a product with `ownerId: "other-uid"`. -> Rejected (`incoming().ownerId == request.auth.uid`).
2. **Shadow Field Injection**: Creating a brand with extra key `isAdmin: true`. -> Rejected (`keys().hasOnly(...)`).
3. **Owner Hijack on Update**: Updating a client changing `ownerId`. -> Rejected (`incoming().ownerId == existing().ownerId`).
4. **Timestamp Tampering**: Creating a supplier with backdated `createdAt`. -> Rejected (`incoming().createdAt == request.time`).
5. **ID Poisoning**: Creating a document with a 300-char ID or `/../` characters. -> Rejected (`isValidId`).
6. **Oversized String Exhaustion**: Creating a product with a 50KB `name`. -> Rejected (`name.size() <= 200`).
7. **Unverified Email Bypass**: Accessing private collections when `email_verified == false`. -> Rejected (`email_verified == true`).
8. **Blanket List Scraping**: Listing `/products` without `ownerId == request.auth.uid`. -> Rejected (`resource.data.ownerId == request.auth.uid`).
9. **Audit Log Tampering**: Updating or deleting an `/auditLogs/{id}` entry. -> Rejected (`allow update, delete: if false`).
10. **Unpublished Public Catalog Read**: Unauthenticated `get` on `/publicCatalogs/draft-1` where `published == false`. -> Rejected (`resource.data.published == true`).
11. **Public Catalog Enumeration**: Unauthenticated `list` on `/publicCatalogs`. -> Rejected (`isSignedIn() && resource.data.ownerId == request.auth.uid`).
12. **Unbounded Array Injection**: Updating a product with 200 variants or gallery items. -> Rejected (`variants.size() <= 30`, `galleryUrls.size() <= 10`).
