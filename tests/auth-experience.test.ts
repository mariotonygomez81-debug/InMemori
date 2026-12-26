import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("all account access screens share the responsive InMemori authentication shell", () => {
  for (const path of ["src/app/login/page.tsx", "src/app/register/page.tsx", "src/app/forgot-password/page.tsx", "src/app/reset-password/page.tsx"]) assert.match(read(path), /AuthExperienceShell/);
  const shell = read("src/components/auth/AuthExperienceShell.tsx");
  assert.match(shell, /InMemoriLogo/);
  assert.match(shell, /lg:flex-row/);
  assert.match(shell, /Volver al sitio de InMemori/);
});

test("registration never lets a visitor choose administrative privileges", () => {
  const auth = read("src/components/auth/AuthForm.tsx");
  assert.match(auth, /Administrador de la plataforma/);
  assert.match(auth, /no se puede elegir ni asignar desde el registro/);
  assert.doesNotMatch(auth, /name=["']role["']/);
  assert.doesNotMatch(auth, /role:\s*["']admin["']/);
});

test("authentication screens expose password visibility and preserve preview/recovery behavior", () => {
  const auth = read("src/components/auth/AuthForm.tsx");
  const recovery = read("src/components/auth/PasswordRecoveryForm.tsx");
  assert.match(auth, /Mostrar contraseña/);
  assert.match(auth, /claimPreview/);
  assert.match(recovery, /Mostrar contraseña/);
  assert.match(recovery, /resetPasswordForEmail/);
  assert.match(recovery, /updateUser\(\{ password \}\)/);
});

test("the conversational Continue control is not added to product landing sections", () => {
  assert.doesNotMatch(read("src/components/marketing/ModernLandingShell.tsx"), /ContinueLanding/);
});


test("authentication screens apply the editorial visual system with accessible controls", () => {
  const shell = read("src/components/auth/AuthExperienceShell.tsx");
  const auth = read("src/components/auth/AuthForm.tsx");
  const recovery = read("src/components/auth/PasswordRecoveryForm.tsx");
  const styles = read("src/app/globals.css");
  assert.match(shell, /inmemori-auth-shell/);
  assert.match(shell, /inmemori-auth-story/);
  assert.match(auth, /inmemori-auth-card/);
  assert.match(auth, /inmemori-auth-form/);
  assert.match(recovery, /inmemori-recovery-card/);
  assert.match(auth, /aria-label="Correo electrónico"/);
  assert.match(auth, /aria-label="Contraseña"/);
  assert.match(recovery, /aria-label="Nueva contraseña"/);
  assert.match(recovery, /aria-label="Repetir contraseña"/);
  for (const token of ["inmemori-auth-story", "inmemori-auth-card", "inmemori-auth-form", "focus-visible", "prefers-reduced-motion"]) {
    assert.ok(styles.includes(token), `missing authentication style: ${token}`);
  }
  assert.match(auth, /supabase\.auth\.signInWithPassword/);
  assert.match(auth, /supabase\.auth\.signUp/);
  assert.match(recovery, /resetPasswordForEmail/);
  assert.match(recovery, /updateUser\(\{ password \}\)/);
});
