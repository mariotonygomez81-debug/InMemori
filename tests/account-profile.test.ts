import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("account profile edits only the authenticated user's permitted profile fields", () => {
  const component = read("src/components/auth/AccountProfileForm.tsx");
  const dashboard = read("src/app/dashboard/page.tsx");
  const schema = read("supabase/migrations/001_inmemori_elite_schema.sql");

  assert.match(dashboard, /AccountProfileForm/);
  assert.match(dashboard, /phone,role/);
  assert.match(component, /\.from\("profiles"\)/);
  assert.match(component, /\.update\(\{ full_name: normalizedName, phone: normalizedPhone \|\| null \}\)/);
  assert.match(component, /\.eq\("id", userId\)/);
  assert.match(component, /\.select\("id"\)/);
  assert.match(component, /normalizedName\.length < 2/);
  assert.match(component, /normalizedPhone\.length > 40/);
  assert.match(schema, /grant update\(full_name,phone\) on public\.profiles to authenticated/);
  assert.match(schema, /using\(id=auth\.uid\(\) or public\.is_admin\(\)\)/);
  assert.doesNotMatch(component, /service_role|SUPABASE_SERVICE_ROLE_KEY/);
});
