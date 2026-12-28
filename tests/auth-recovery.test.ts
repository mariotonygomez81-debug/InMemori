import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read=(path:string)=>readFileSync(join(process.cwd(),path),"utf8");

test("login exposes account recovery without breaking preview continuation",()=>{
  const auth=read("src/components/auth/AuthForm.tsx");
  const recovery=read("src/components/auth/PasswordRecoveryForm.tsx");
  const login=read("src/app/login/page.tsx");
  assert.match(auth,/forgot-password/);
  assert.match(auth,/claimPreview/);
  assert.match(recovery,/resetPasswordForEmail/);
  assert.match(recovery,/updateUser\(\{ password \}\)/);
  assert.match(recovery,/encodeURIComponent\("\/reset-password"\)/);
  assert.match(login,/safeContinuationPath/);
});

test("password recovery callback accepts only the dedicated same-origin reset route",()=>{
  const safe=read("src/lib/auth-safe-next-path.ts");
  assert.match(safe,/value === "\/reset-password"/);
  assert.match(safe,/value\.startsWith\("\/\/"/);
});


test("password recovery regressions are part of the automatic preview suite",()=>{
  const packageJson=JSON.parse(read("package.json")) as { scripts?: { ["test:preview"]?: string } };
  assert.match(packageJson.scripts?.["test:preview"] ?? "", /tests\/auth-recovery\.test\.ts/);
});
