# Database schema

Source of truth: `prisma/schema.prisma`; migrations in `prisma/migrations`.

| Model | Key constraints | Notes |
|---|---|---|
| User | unique email | role, status, Argon2id hash |
| Session, AuthToken | primary key is the SHA-256 of the token | raw tokens are never stored |
| Lab | unique code | code is immutable |
| ProfessorLab | (userId, labId) | `canRevoke` flag |
| Programme | unique (labId, name) | disabled, not deleted |
| Template | unique (familyId, version) | only `DRAFT` is editable |
| Certificate | unique certificateNumber, unique idempotencyKey | layout snapshot, programme name snapshot, file key, SHA-256, revocation fields |
| Batch | indexed by lab and creator | counts and status |
| BatchRow | unique idempotencyKey, unique (batchId, rowNumber), unique certificateId | raw and normalised data, errors |
| AuditLog | indexed by time and entity | application only inserts |
| EmailDelivery | per certificate | independent of certificate status |
| Setting | key | institution name, public date display, support contact |

No application path deletes a certificate. Foreign keys protect labs, programmes and templates that certificates refer to. Actor ids (`issuedById`, `revokedById`, audit `actorId`) are plain columns so history survives account changes.
