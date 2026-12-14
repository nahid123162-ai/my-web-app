import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules enforces global default-deny and verified user gate', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /nahid47567@gmail\.com/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.equal(paths.length >= 16, true);
  for (const colPath of paths) {
    const collectionName = colPath.split('/')[1];
    assert.ok(
      rulesText.includes(`match /${collectionName}/`),
      `Missing match block for collection /${collectionName}`
    );
  }
});

test('Dirty Dozen security invariants are enforced in firestore.rules', () => {
  // 1 & 2: User self-registration and role escalation guards
  assert.match(rulesText, /incoming\(\)\.role == 'employee' && incoming\(\)\.status == 'pending'/);
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role/);
  // 4 & 5: Strict outlet isolation in list queries
  assert.match(rulesText, /resource\.data\.outletId == userDoc\(\)\.outletId/);
  // 6: Masked ATM card ref regex enforcement (blocks full PAN)
  assert.match(rulesText, /\^XXXX-XXXX-XXXX-\[0-9\]\{4\}\$/);
  // 7 & 8: Atomic transfer state + getAfter/existsAfter
  assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/atm_card_transfers/);
  assert.match(rulesText, /getAfter\(\/databases\/\$\(database\)\/documents\/atm_cards/);
  // 9: Single delivery guarantee + terminal lock
  assert.match(rulesText, /existing\(\)\.status != 'delivered'/);
  // 10: Immutable audit logs and deliveries
  assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rulesText, /match \/atm_card_deliveries\/\{deliveryId\}[\s\S]*allow update, delete: if false;/);
  // 11 & 12: Path ID hardening and server timestamps
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
});

test('Super Admin exclusivity for outlet creation, status changes, and owner assignment is enforced', () => {
  assert.match(rulesText, /'ownerUid'/);
  assert.match(rulesText, /'managerUid'/);
  assert.match(rulesText, /match \/outlets\/\{outletId\}[\s\S]*allow create: if isValidId\(outletId\) && isSuperAdmin\(\)/);
  // Non-super-admin outlet admins cannot modify ownerName, ownerEmail, ownerUid, status, or outletCode
  assert.match(
    rulesText,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['managerName', 'managerEmail', 'managerUid', 'contact', 'email', 'address', 'updatedAt'\]\)/
  );
  // Only Super Admin can assign outlet_owner in /users
  assert.match(rulesText, /incoming\(\)\.role in \['employee', 'outlet_manager'\]/);
});

