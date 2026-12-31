import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read=(path:string)=>readFileSync(join(process.cwd(),path),"utf8");

test("administrative navigation provides a shared, accessible section search for desktop and mobile",()=>{
  const nav=read("src/components/admin/AdminNavigation.tsx");
  assert.match(nav,/const \[sectionQuery,setSectionQuery\]=useState\("?"\)/);
  assert.match(nav,/normalize\("NFD"\)/);
  assert.match(nav,/visibleGroups = groups\.map/);
  assert.match(nav,/group\.items\.filter/);
  assert.match(nav,/sectionQuery && <button type="button" aria-label="Limpiar búsqueda de secciones"/);
  assert.match(nav,/role="status" aria-live="polite"/);
  assert.match(nav,/No hay secciones que coincidan/);
  assert.match(nav,/Buscar sección/);
  assert.match(nav,/navigation\("desktop"\)/);
  assert.match(nav,/navigation\("drawer"\)/);
  assert.match(nav,/setSectionQuery\("?"\);\s*onSelect\(id\)/);
  assert.match(nav,/aria-current=\{active === id \? "page" : undefined\}/);
});
