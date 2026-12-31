import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read=(path:string)=>readFileSync(join(process.cwd(),path),"utf8");

test("administrative navigation provides a shared, accessible section search for desktop and mobile",()=>{
  const nav=read("src/components/admin/AdminNavigation.tsx");
  assert.ok(nav.includes('const [sectionQuery, setSectionQuery] = useState("")'));
  assert.ok(nav.includes('normalize("NFD")'));
  assert.ok(nav.includes('replace(/[\\u0300-\\u036f]/g, "")'));
  assert.ok(nav.includes("const visibleGroups = groups.map"));
  assert.ok(nav.includes("group.items.filter"));
  assert.ok(nav.includes('aria-label="Limpiar búsqueda de secciones"'));
  assert.ok(nav.includes('role="status" aria-live="polite"'));
  assert.ok(nav.includes("No hay secciones que coincidan"));
  assert.ok(nav.includes("Buscar sección"));
  assert.ok(nav.includes('navigation("desktop")'));
  assert.ok(nav.includes('navigation("drawer")'));
  assert.ok(nav.includes('setSectionQuery("");'));
  assert.ok(nav.includes("onSelect(id)"));
  assert.ok(nav.includes('aria-current={active === id ? "page" : undefined}'));
});
