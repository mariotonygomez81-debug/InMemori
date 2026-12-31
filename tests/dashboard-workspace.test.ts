import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const dashboard = readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");
const memorialPlanWorkspace = readFileSync(join(process.cwd(), "src/components/memorials/MemorialPlanWorkspace.tsx"), "utf8");
const storyCollection = readFileSync(join(process.cwd(), "src/components/dashboard/StoryCollection.tsx"), "utf8");
const orderCollection = readFileSync(join(process.cwd(), "src/components/dashboard/OrderCollection.tsx"), "utf8");
const supportCenter = readFileSync(join(process.cwd(), "src/components/dashboard/SupportCenter.tsx"), "utf8");
const orderStatusItem = readFileSync(join(process.cwd(), "src/components/dashboard/OrderStatusItem.tsx"), "utf8");
const landing = readFileSync(join(process.cwd(), "src/components/marketing/LifeFirstLanding.tsx"), "utf8");
const modernLandingShell = readFileSync(join(process.cwd(), "src/components/marketing/ModernLandingShell.tsx"), "utf8");
const adminConsole = readFileSync(join(process.cwd(), "src/components/admin/AdminConsole.tsx"), "utf8");
const publicStory = readFileSync(join(process.cwd(), "src/app/m/[slug]/page.tsx"), "utf8");
const privatePreview = readFileSync(join(process.cwd(), "src/app/dashboard/memorials/[id]/preview/page.tsx"), "utf8");
const publicGallery = readFileSync(join(process.cwd(), "src/components/memorials/PublicMemorialGallery.tsx"), "utf8");
const storyEditor = readFileSync(join(process.cwd(), "src/components/memorials/CreateMemorialForm.tsx"), "utf8");
const createMemorialRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/route.ts"), "utf8");
const editMemorialEditor = readFileSync(join(process.cwd(), "src/components/memorials/EditMemorialForm.tsx"), "utf8");

test("member workspace identifies the current section on compact screens", () => {
  assert.match(dashboard, /aria-label="Sección actual"/);
  assert.match(dashboard, /aria-label="Sección actual" aria-live="polite" aria-atomic="true"/);
  assert.match(dashboard, /\{sectionTitles\[selectedSection\]\}/);
  assert.match(dashboard, /lg:hidden/);
  assert.match(dashboard, />Privado<\/span>/);
});

test("member workspace exposes responsive navigation to every existing dashboard flow", () => {
  for (const section of ["resumen", "ordenes", "crear", "historias", "cuenta"]) {
    assert.ok(dashboard.includes(`id="${section}"`));
    assert.ok(dashboard.includes(`href: "/dashboard?section=${section}"`));
  }
  assert.match(dashboard, /aria-label="Secciones de tu espacio"/);
  assert.match(dashboard, /icon: Headset/);
  assert.match(dashboard, /href: "\/dashboard\?section=soporte", label: "Soporte"/);
  assert.match(dashboard, /aria-label="Accesos rápidos"/);
  assert.match(dashboard, /safe-area-inset-bottom/);
  assert.match(dashboard, /flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain/);
  assert.ok(dashboard.includes("flex flex-[1_0_3.25rem]"));
  assert.ok(dashboard.includes("return (\n    <>\n      <a href=\"#contenido-principal\""));
  assert.ok(dashboard.includes("[scrollbar-width:none]"));
  assert.ok(dashboard.includes("[&::-webkit-scrollbar]:hidden"));
  assert.doesNotMatch(dashboard, /nav aria-label="Navegación de Mi espacio"/);
  assert.match(dashboard, /lg:grid-cols-\[248px_minmax\(0,1fr\)\]/);
});

test("dashboard displays the exact server-side story total when available", () => {
  assert.ok(dashboard.includes("memorialsCount ?? initialStories.length"));
  assert.match(dashboard, /count: "exact"/);
  assert.match(dashboard, /draftStoriesCount \?\? draftCount/);
  assert.match(dashboard, /publishedStoriesCount \?\? publishedStoryCount/);
  assert.match(dashboard, /is_preview_draft", true\)\.eq\("is_public", false\)/);
  assert.match(dashboard, /is_preview_draft", false\)\.eq\("is_public", true\)/);
});

test("dashboard shows an exact server-side count of verified paid orders", () => {
  assert.match(dashboard, /count: verifiedPaidOrdersCount/);
  assert.match(dashboard, /head: true/);
  assert.match(dashboard, /\.in\("status", \["paid", "queued_render", "ready_to_print", "printed", "shipped"\]\)/);
  assert.match(dashboard, /\.not\("paid_at", "is", null\)/);
  assert.match(dashboard, /\.not\("mp_payment_id", "is", null\)/);
  assert.match(dashboard, /\.eq\("mp_provider_status", "approved"\)/);
  assert.match(dashboard, /verifiedPaidOrdersCount \?\? paidOrderCount/);
  assert.match(dashboard, /pagos verificados/);
});

test("dashboard keeps existing authenticated and payment-gated actions", () => {
  assert.match(dashboard, /if \(authError \|\| !user\) redirect\("\/login"\)/);
  assert.match(dashboard, /Abrir Centro de Administración/);
  assert.match(dashboard, /inline-flex min-h-10 items-center rounded-xl/);
  assert.doesNotMatch(dashboard, /className="hidden rounded-xl border border-slate-200[^"]*sm:inline-flex"/);
  assert.match(dashboard, /get_current_admin_access/);
  assert.match(dashboard, /mp_provider_status === "approved"/);
  assert.match(dashboard, /CreateMemorialForm/);
  assert.match(dashboard, /AccountProfileForm/);
  assert.match(dashboard, /StoryCollection/);
  assert.match(storyCollection, /MemorialFamilyManager/);
  assert.match(storyCollection, /MemorialTimeCapsulesManager/);
  assert.match(storyCollection, /MemorialCondolencesManager/);
});


test("Hito 195 displays the explicit vital status in the authenticated story library", () => {
  assert.ok(storyCollection.includes("function lifeStatusLabel(value: string | null)"));
  assert.ok(storyCollection.includes('value === "alive") return "En vida"'));
  assert.ok(storyCollection.includes('value === "deceased") return "Falleció"'));
  assert.ok(storyCollection.includes('return "Estado vital no indicado"'));
  assert.ok(storyCollection.includes("lifeStatusLabel(story.life_status)"));
  assert.ok(storyCollection.includes("lifeStatusTone(story.life_status)"));
  assert.ok(storyCollection.includes("life_status: string | null;"));
});

test("personal story library supports search, status filters and purpose labels", () => {
  assert.match(dashboard, /Tu biblioteca personal/);
  assert.match(dashboard, /<StoryCollection/);
  assert.match(dashboard, /Array\.from\(verifiedPaidOrderIds\)/);
  assert.match(dashboard, /Array\.from\(capsuleEligibleOrderIds\)/);
  assert.match(storyCollection, /Buscar historias/);
  assert.match(storyCollection, /setFilter/);
  assert.match(storyCollection, /personal_story/);
  assert.match(storyCollection, /pet_profile/);
  assert.match(storyCollection, /Álbum familiar/);
  assert.match(storyCollection, /Borradores/);
  assert.match(storyCollection, /Publicadas/);
  assert.match(storyCollection, /Privadas/);
  assert.match(storyCollection, /Vista previa privada/);
  assert.match(storyCollection, /Abrir historia pública/);
});

test("story library keeps private previews and paid-owner capabilities gated", () => {
  assert.match(storyCollection, /story\.is_preview_draft/);
  assert.match(storyCollection, /story\.is_public && !story\.is_preview_draft/);
  assert.match(storyCollection, /verifiedPaidOrderIds\.includes\(story\.order_id\)/);
  assert.match(storyCollection, /capsuleEligibleOrderIds\.includes\(story\.order_id\)/);
  assert.match(storyCollection, /MemorialCondolencesManager/);
});

test("Next.js 15 pages await search parameters", () => {
  const pages = [
    "src/app/checkout/return/page.tsx",
    "src/app/login/page.tsx",
    "src/app/partner/claim/page.tsx",
    "src/app/preview-claim/page.tsx",
    "src/app/register/page.tsx"
  ];
  for (const path of pages) {
    const source = readFileSync(join(process.cwd(), path), "utf8");
    assert.match(source, /searchParams\s*:\s*Promise</, path);
    assert.match(source, /await searchParams/, path);
    assert.doesNotMatch(source, /searchParams\.(?:order|result|preview|next|token|id)/, path);
  }
});

test("Next.js 15 dynamic pages await route params", () => {
  const pages = [
    "src/app/checkout/[plan]/page.tsx",
    "src/app/dashboard/create/[orderId]/page.tsx",
    "src/app/dashboard/memorials/[id]/page.tsx",
    "src/app/dashboard/memorials/[id]/preview/page.tsx",
    "src/app/m/[slug]/page.tsx",
    "src/app/preview/[id]/page.tsx"
  ];
  for (const path of pages) {
    const source = readFileSync(join(process.cwd(), path), "utf8");
    assert.match(source, /params\s*:\s*Promise</, path);
    assert.match(source, /await params/, path);
    assert.doesNotMatch(source, /params\.(?:id|slug|orderId|plan)/, path);
  }
});

test("Next.js 15 dynamic API routes await every route parameter", () => {
  const routes = [
    "src/app/api/admin/memorials/[memorialId]/qr-plate/route.ts",
    "src/app/api/admin/orders/[id]/route.ts",
    "src/app/api/memorials/[id]/audio/route.ts",
    "src/app/api/memorials/[id]/biography-ai/route.ts",
    "src/app/api/memorials/[id]/condolences/route.ts",
    "src/app/api/memorials/[id]/details/route.ts",
    "src/app/api/memorials/[id]/family/route.ts",
    "src/app/api/memorials/[id]/life-status-publication/route.ts",
    "src/app/api/memorials/[id]/photos/route.ts",
    "src/app/api/memorials/[id]/publication/route.ts",
    "src/app/api/memorials/[id]/qr-plate/route.ts",
    "src/app/api/memorials/[id]/render/route.ts",
    "src/app/api/memorials/[id]/route.ts",
    "src/app/api/memorials/[id]/time-capsules/route.ts",
    "src/app/api/memorials/[id]/wizard/route.ts",
    "src/app/api/memorials/by-slug/[slug]/private-video/route.ts",
    "src/app/api/orders/[orderId]/memorial/route.ts",
    "src/app/api/orders/[orderId]/status/route.ts",
    "src/app/api/partner/counter-orders/[id]/claim-link/route.ts",
    "src/app/api/preview-drafts/[id]/claim/route.ts",
    "src/app/api/preview-drafts/[id]/photos/route.ts",
    "src/app/api/preview-drafts/[id]/recover/route.ts",
    "src/app/api/preview-drafts/[id]/recovery-link/route.ts",
    "src/app/api/preview-drafts/[id]/route.ts",
    "src/app/api/public/memorials/[slug]/condolences/route.ts",
    "src/app/api/public/memorials/[slug]/status/route.ts"
  ];
  for (const path of routes) {
    const source = readFileSync(join(process.cwd(), path), "utf8");
    assert.match(source, /params\s*:\s*Promise</, path);
    assert.doesNotMatch(source, /(?:context\.)?params\.(?:id|slug|orderId|memorialId)/, path);
  }
});

test("Next.js 15 QR plate route awaits dynamic route params", () => {
  const route = readFileSync(join(process.cwd(), "src/app/api/admin/memorials/[memorialId]/qr-plate/route.ts"), "utf8");
  assert.match(route, /type RouteParams = \{ params: Promise<\{ memorialId: string \}> \}/);
  assert.match(route, /const \{ memorialId \} = await params/);
  assert.doesNotMatch(route, /params\.memorialId/);
});

test("Next.js 15 request cookies are awaited in server-side session and preview helpers", () => {
  const checkout = readFileSync(join(process.cwd(), "src/app/api/checkout/route.ts"), "utf8");
  const previewDrafts = readFileSync(join(process.cwd(), "src/lib/preview-drafts.ts"), "utf8");
  const supabaseServer = readFileSync(join(process.cwd(), "src/lib/supabase/server.ts"), "utf8");
  assert.match(checkout, /\(await cookies\(\)\)\.get\(REFERRAL_COOKIE_NAME\)/);
  assert.match(previewDrafts, /\(await cookies\(\)\)\.get\(previewCookieName\(id\)\)/);
  assert.match(supabaseServer, /const cookieStore = await cookies\(\)/);
});

test("story creation provides a private progress indicator and live preview", () => {
  const form = readFileSync(join(process.cwd(), "src/components/memorials/CreateMemorialForm.tsx"), "utf8");
  assert.match(form, /Progreso de tu historia/);
  assert.match(form, /completedBasics/);
  assert.match(form, /Borrador privado/);
  assert.match(form, /Vista previa de la historia/);
  assert.match(form, /categoryLabel/);
  assert.match(form, /Borrador privado · Solo vos podés verlo/);
});

test("creating a story opens its private preview without publishing it", () => {
  const form = readFileSync(join(process.cwd(), "src/components/memorials/CreateMemorialForm.tsx"), "utf8");
  const createRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/route.ts"), "utf8");
  assert.match(form, /const memorialId = result\.memorial\?\.id/);
  assert.match(form, /router\.push\(\`\/dashboard\/memorials\/\$\{memorialId\}\/preview\`\)/);
  assert.match(form, /El servidor no confirmó el identificador del borrador/);
  assert.match(createRoute, /is_public: false/);
  assert.match(createRoute, /is_preview_draft: true/);
  assert.match(createRoute, /if \(existing && existing\.order_id === null && existing\.is_preview_draft === true && existing\.is_public === false && isSameFreeMemorialDraft\(existing, input\)\)/);
});


test("pet and living-story universes have dedicated routes and account entry points", () => {
  const pets = readFileSync(join(process.cwd(), "src/app/mascotas/page.tsx"), "utf8");
  const living = readFileSync(join(process.cwd(), "src/app/historias-en-vida/page.tsx"), "utf8");
  const universe = readFileSync(join(process.cwd(), "src/components/marketing/StoryUniversePage.tsx"), "utf8");
  assert.match(landing, /href: "\/mascotas"/);
  assert.match(landing, /href: "\/historias-en-vida"/);
  assert.match(pets, /StoryUniversePage universe="pets"/);
  assert.match(living, /StoryUniversePage universe="living"/);
  assert.match(universe, /Privado desde el inicio/);
  assert.match(universe, /href=\{`\/register\?next=/);
  assert.match(universe, /href=\{`\/login\?next=/);
  assert.match(universe, /Crear la historia de mi mascota/);
  assert.match(universe, /Tu historia no espera al mañana/);
  assert.match(adminConsole, /<AdminNavigation/);
  const adminStyles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(adminStyles, /\.inmemori-admin-nav/);
});


test("public pet profiles use an animal-specific editorial story and photo album", () => {
  assert.match(publicStory, /Una historia de compañía y cariño/);
  assert.match(publicStory, /Acompañando esta historia/);
  assert.match(publicStory, /Siempre en nuestros recuerdos/);
  assert.match(publicStory, /isPet=\{memorial.category === "pet"\}/);
  assert.match(publicGallery, /Su álbum de aventuras/);
  assert.match(publicGallery, /Momentos de su mundo/);
  assert.match(publicGallery, /isPet \? "Álbum de" : "Galería de"/);
  assert.match(storyCollection, /Su mundo, sus aventuras y los momentos que compartieron/);
  assert.match(storyCollection, /Buscar personas, mascotas, historias o enlaces/);
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(storiesRoute, /category !== "all"/);
  assert.match(storyCollection, /category: filters.category/);
  assert.match(storyCollection, /option value="pet">Mascotas/);
});


test("story editor adapts fields and language to pet and life-first stories", () => {
  assert.match(storyEditor, /const isPet = category === "pet"/);
  assert.match(storyEditor, /setPurpose\("pet_profile"\)/);
  assert.match(storyEditor, /disabled=\{category !== "pet"\}/);
  assert.match(storyEditor, /Está viviendo su historia/);
  assert.match(storyEditor, /Fecha de llegada o nacimiento/);
  assert.match(storyEditor, /Su personalidad y aventuras/);
  assert.match(storyEditor, /lifeStatus === "alive"/);
  assert.match(storyEditor, /Borrador privado · Solo vos podés verlo/);
});


test("internal workspaces use the Editorial Craft visual system without changing real flows", () => {
  assert.match(dashboard, /inmemori-workspace/);
  assert.match(dashboard, /inmemori-workspace-hero/);
  assert.match(dashboard, /inmemori-workspace-panel/);
  assert.match(storyEditor, /inmemori-create-form/);
  assert.match(adminConsole, /inmemori-admin-console/);
  assert.match(adminConsole, /<AdminNavigation/);
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  for (const token of ["inmemori-workspace-hero", "inmemori-create-card", "inmemori-admin-sidebar", "prefers-reduced-motion", "focus-visible"]) {
    assert.ok(styles.includes(token), `missing internal workspace style: ${token}`);
  }
  assert.match(dashboard, /if \(authError \|\| !user\) redirect\("\/login"\)/);
  assert.match(storyEditor, /fetch\("\/api\/memorials"/);
  assert.match(adminConsole, /fetch\("\/api\/admin\/overview"/);
});


test("Hito 113 gives the personal library, editor and private preview a coherent accessible visual system", () => {
  assert.match(storyCollection, /inmemori-story-library/);
  assert.match(storyCollection, /inmemori-story-controls/);
  assert.match(storyCollection, /inmemori-story-card/);
  const editorPage = readFileSync(join(process.cwd(), "src/app/dashboard/memorials/[id]/page.tsx"), "utf8");
  const previewPage = readFileSync(join(process.cwd(), "src/app/dashboard/memorials/[id]/preview/page.tsx"), "utf8");
  assert.match(editorPage, /inmemori-story-editor/);
  assert.match(previewPage, /inmemori-story-preview/);
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  for (const token of ["inmemori-story-card", "inmemori-story-controls", "focus-visible", "prefers-reduced-motion"]) {
    assert.ok(styles.includes(token), "missing Hito 113 style: " + token);
  }
  assert.match(previewPage, /is_preview_draft", true/);
  assert.match(previewPage, /is_public", false/);
  assert.match(previewPage, /createSignedUrl/);
  assert.match(editorPage, /eq\("user_id", user\.id\)/);
});


test("Hito 114 improves private photo management without widening upload permissions", () => {
  const editor = readFileSync(join(process.cwd(), "src/components/memorials/EditMemorialForm.tsx"), "utf8");
  const photoRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/photos/route.ts"), "utf8");
  assert.match(editor, /inmemori-photo-manager/);
  assert.match(editor, /aria-labelledby="photo-gallery-title"/);
  assert.match(editor, /aria-describedby="photo-upload-help"/);
  assert.match(editor, /Archivo seleccionado:/);
  assert.match(editor, /No se publica al cargarla/);
  assert.doesNotMatch(editor, /window\.location\.reload\(\)/);
  assert.match(photoRoute, /is_preview_draft/);
  assert.match(photoRoute, /ownedMemorial\.is_public/);
  assert.match(photoRoute, /postFreePreviewPhoto/);
  assert.match(photoRoute, /MAX.*PHOTO.*BYTES|PAID_PHOTO_MAX_BYTES/);
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(styles, /inmemori-photo-manager/);
  assert.match(styles, /focus-visible/);
});


test("Hito 115 improves story editing feedback and accessible paid gallery controls", () => {
  const editor = readFileSync(join(process.cwd(), "src/components/memorials/EditMemorialForm.tsx"), "utf8");
  const paidGallery = readFileSync(join(process.cwd(), "src/components/memorials/PaidMemorialPhotoGallery.tsx"), "utf8");
  const editRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/route.ts"), "utf8");
  const photoRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/photos/route.ts"), "utf8");

  assert.match(editor, /aria-live="polite"/);
  assert.match(editor, /aria-describedby="story-biography-help story-biography-count"/);
  assert.match(editor, /Cambios guardados y confirmados por el servidor/);
  assert.match(editRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(editRoute, /\.eq\("is_preview_draft", true\)/);
  assert.match(editRoute, /\.eq\("is_public", false\)/);

  assert.match(paidGallery, /inmemori-paid-photo-gallery/);
  assert.match(paidGallery, /aria-busy=\{busy \|\| restoringPhotoId !== null\}/);
  assert.match(paidGallery, /Mover fotografía \$\{index \+ 1\} antes/);
  assert.match(paidGallery, /Eliminar fotografía \$\{index \+ 1\}/);
  assert.match(paidGallery, /Eliminación de fotografía programada/);
  assert.match(photoRoute, /reorder_paid_memorial_photos/);
  assert.match(photoRoute, /request_delete_paid_memorial_photo/);
  assert.match(photoRoute, /getOwnerContext\(id\)/);

  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(styles, /inmemori-paid-photo-gallery/);
});


test("Hito 116 adds private review and explicit share-readiness guidance without publishing", () => {
  const preview = readFileSync(join(process.cwd(), "src/app/dashboard/memorials/[id]/preview/page.tsx"), "utf8");
  assert.match(preview, /\.eq\("user_id", user\.id\)/);
  assert.match(preview, /\.eq\("is_preview_draft", true\)/);
  assert.match(preview, /\.eq\("is_public", false\)/);
  assert.match(preview, /createSignedUrl\(item\.storage_path, 900\)/);
  assert.match(preview, /Preparación para compartir/);
  assert.match(preview, /Tu historia todavía no tiene un enlace público/);
  assert.match(preview, /La publicación, si está habilitada para tu orden, requiere una acción separada y confirmación explícita/);
  assert.match(preview, /Privacidad y datos sensibles/);
  assert.match(preview, /no se compartió ningún enlace/);
  assert.doesNotMatch(preview, /navigator\.share|navigator\.clipboard|fetch\(["'].*publish/);
});


test("Hito 118 refreshes the story library from server state and explains privacy without inventing edit permissions", () => {
  const library = readFileSync("src/components/dashboard/StoryCollection.tsx", "utf8");
  assert.match(library, /useRouter/);
  assert.match(library, /router\.refresh\(\)/);
  assert.match(library, /Actualizar estados/);
  assert.match(library, /aria-busy=\{isRefreshing\}/);
  assert.match(library, /Solo vos podés revisar este borrador/);
  assert.match(library, /Esta historia no está disponible públicamente/);
  assert.match(library, /La página está disponible públicamente/);
  assert.match(library, /story\.is_preview_draft && story\.is_public/);
  assert.match(library, /story\.is_preview_draft && !story\.is_public/);
});


test("Hito 124 keeps private preview language accurate for living stories and returns to the library", () => {
  const preview = readFileSync(join(process.cwd(), "src/app/dashboard/memorials/[id]/preview/page.tsx"), "utf8");
  assert.match(preview, /life_status,full_name/);
  assert.match(preview, /function storyIntroduction\(category: string, lifeStatus: string \| null\)/);
  assert.match(preview, /Celebrando la historia de/);
  assert.match(preview, /La historia de/);
  assert.match(preview, /lifeStatus !== "deceased"/);
  assert.match(preview, /Ubicación y referencias/);
  assert.match(preview, /Abrir indicaciones/);
  assert.match(preview, /href="\/dashboard#historias"/);
  assert.match(preview, /\.eq\("user_id", user\.id\)/);
  assert.match(preview, /\.eq\("is_preview_draft", true\)/);
  assert.match(preview, /\.eq\("is_public", false\)/);
  assert.match(preview, /createSignedUrl\(item\.storage_path, 900\)/);
  assert.doesNotMatch(preview, /navigator\.share|navigator\.clipboard|fetch\(["'].*publish/);
});


test("Hito 125 recovers only an identical private free draft after an ambiguous create response", () => {
  const createRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/route.ts"), "utf8");
  const createForm = readFileSync(join(process.cwd(), "src/components/memorials/CreateMemorialForm.tsx"), "utf8");
  assert.match(createRoute, /order_id,is_preview_draft,is_public,created_at/);
  assert.match(createRoute, /existing\.order_id === null && existing\.is_preview_draft === true && existing\.is_public === false && isSameFreeMemorialDraft\(existing, input\)/);
  assert.match(createRoute, /alreadyCreated: true/);
  assert.match(createRoute, /Ese enlace ya está en uso\. Elegí otro\./);
  assert.match(createRoute, /Cache-Control": "no-store"/);
  assert.match(createForm, /result\.alreadyCreated/);
  assert.match(createForm, /No se creó una copia/);
  assert.match(createForm, /Tu borrador podría haberse guardado/);
  assert.match(createForm, /con los mismos datos y enlace/);
});


test("Hito 125 refreshes uploaded photos without reloading and losing unsaved story edits", () => {
  const editor = readFileSync(join(process.cwd(), "src/components/memorials/EditMemorialForm.tsx"), "utf8");
  assert.match(editor, /useEffect\(\(\) => \{\s*setPhotos\(initialPhotos\);\s*setPendingPhotoCount\(initialPendingPhotoCount\);/);
  assert.match(editor, /\}, \[initialPhotos, initialPendingPhotoCount\]\)/);
  assert.match(editor, /router\.refresh\(\)/);
  assert.doesNotMatch(editor, /window\.location\.reload\(\)/);
  assert.match(editor, /const \[fullName, setFullName\] = useState\(memorial\.full_name\)/);
  assert.match(editor, /const \[biography, setBiography\] = useState/);
});
test("Hito 126 reconciles editor state from the canonical server snapshot and fails closed on non-private records", () => {
  const editRoute = readFileSync("src/app/api/memorials/[id]/route.ts", "utf8");
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  assert.match(editRoute, /select\("order_id,biography_ai_enhanced,is_preview_draft,is_public,archived_at"\)/);
  assert.match(editRoute, /existing\.is_preview_draft !== true \|\| existing\.is_public !== false/);
  assert.match(editRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(editRoute, /\.eq\("is_preview_draft", true\)/);
  assert.match(editRoute, /\.eq\("is_public", false\)/);
  assert.match(editRoute, /biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes,is_preview_draft,is_public/);
  assert.match(editRoute, /Cache-Control": "no-store"/);
  assert.match(editor, /const saved = result\.memorial/);
  assert.match(editor, /saved\.id !== memorial\.id \|\| saved\.is_preview_draft !== true \|\| saved\.is_public !== false/);
  assert.match(editor, /setBiography\(saved\.biography_ai_enhanced \?\? saved\.biography_raw \?\? ""\)/);
  assert.match(editor, /Cambios guardados y confirmados por el servidor/);
});
test("Hito 127 protects unsaved editor work and refreshes private library and preview from the server", () => {
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  const preview = readFileSync("src/app/dashboard/memorials/[id]/preview/page.tsx", "utf8");
  const library = readFileSync("src/app/dashboard/page.tsx", "utf8");
  assert.match(editor, /onChange=\{\(\) => setHasUnsavedChanges\(true\)\}/);
  assert.match(editor, /beforeunload/);
  assert.match(editor, /guardInternalNavigation/);
  assert.match(editor, /Tenés cambios sin guardar/);
  assert.match(editor, /Guardá los cambios pendientes o cargá la fotografía seleccionada antes de abrir la vista previa/);
  assert.match(editor, /setHasUnsavedChanges\(false\)/);
  assert.match(preview, /export const dynamic = "force-dynamic"/);
  assert.match(library, /export const dynamic = "force-dynamic"/);
});


test("Hito 128 requires confirmed private draft snapshots and preserves ambiguous editor work", () => {
  const createRoute = readFileSync("src/app/api/memorials/route.ts", "utf8");
  const createForm = readFileSync("src/components/memorials/CreateMemorialForm.tsx", "utf8");
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  const editorPage = readFileSync("src/app/dashboard/memorials/[id]/page.tsx", "utf8");
  const library = readFileSync("src/app/dashboard/page.tsx", "utf8");

  assert.match(createRoute, /is_preview_draft,is_public,created_at/);
  assert.match(createRoute, /is_preview_draft: existing\.is_preview_draft, is_public: existing\.is_public/);
  assert.match(createForm, /let result: \{ error\?/);
  assert.match(createForm, /result\.memorial\?\.is_preview_draft !== true/);
  assert.match(createForm, /result\.memorial\?\.is_public !== false/);
  assert.match(createForm, /respondió de forma incompleta/);

  assert.match(editor, /La respuesta del servidor está incompleta/);
  assert.match(editor, /Tus cambios siguen pendientes/);
  assert.match(editor, /typeof saved\.full_name !== "string"/);
  assert.match(editor, /result\.media\.id/);
  assert.match(editorPage, /export const dynamic = "force-dynamic"/);

  assert.match(library, /Estado no disponible; actualizá para volver a consultar/);
  assert.match(library, /export const dynamic = "force-dynamic"/);
});


test("Hito 130 does not present failed order queries as empty or unpaid account data", () => {
  assert.match(dashboard, /ordersError \? "—" : ordersCount !== null \? ordersCount/);
  assert.match(dashboard, /count: ordersCount/);
  assert.match(dashboard, /ordersError \? "Estado no disponible; actualizá para volver a consultar" :/);
  assert.match(dashboard, /Órdenes no disponibles/);
  assert.match(dashboard, /No se pudieron cargar tus órdenes/);
  assert.match(orderStatusItem, /orderPaymentStatusLabel\(order\)/);
  assert.match(orderStatusItem, /Crear \/ continuar homenaje/);
  assert.match(orderStatusItem, /Podés crear una vista previa privada sin pagar/);
  assert.match(orderStatusItem, /El asistente completo de tu plan se habilita al verificar el pago/);
});


test("Hito 132 keeps location privacy review pending until the owner resolves it", () => {
  assert.match(privatePreview, /complete: !hasLocationDetails/);
  assert.match(privatePreview, /Hay datos de ubicación pendientes de tu decisión antes de compartir/);
  assert.match(privatePreview, /Revisar o quitar datos de ubicación/);
  assert.match(privatePreview, /href=\{`\/dashboard\/memorials\/\$\{memorial\.id\}`\}/);
  assert.match(privatePreview, /BORRADOR PRIVADO · NO PUBLICADO/);
  assert.doesNotMatch(privatePreview, /Confirmar y publicar homenaje/);
});


test("Hito 133 protects a selected private photo and in-flight editor work from navigation loss", () => {
  assert.match(editMemorialEditor, /if \(!hasUnsavedChanges && !file && !busy\) return/);
  assert.match(editMemorialEditor, /hasUnsavedChanges \|\| file/);
  assert.match(editMemorialEditor, /una fotografía seleccionada/);
  assert.match(editMemorialEditor, /Esperá a que termine la operación actual antes de salir del editor/);
  assert.match(editMemorialEditor, /hasUnsavedChanges \|\| file \|\| busy/);
  assert.match(editMemorialEditor, /Todavía no se cargó; si salís, se descarta/);
  assert.match(editMemorialEditor, /setFile\(null\)/);
});

test("Hito 134 adapts location language to the story purpose and vital status", () => {
  const editorPage = readFileSync("src/app/dashboard/memorials/[id]/page.tsx", "utf8");
  assert.match(editMemorialEditor, /const isRestingPlaceContext = lifeStatus === "deceased" && purpose === "memorial"/);
  assert.match(editMemorialEditor, /const locationSectionTitle = isRestingPlaceContext \? "Lugar de descanso" : "Ubicación y referencias"/);
  assert.match(editMemorialEditor, /const locationFieldLabel = isRestingPlaceContext \? "Cementerio" : "Lugar o espacio"/);
  assert.match(editMemorialEditor, /const locationNotesLabel = isRestingPlaceContext \? "Sector, manzana y parcela" : "Zona, sector o indicaciones"/);
  assert.match(editMemorialEditor, /La ubicación es opcional y permanece en el borrador privado/);
  assert.match(editMemorialEditor, /placeholder=\{locationFieldPlaceholder\}/);
  assert.match(editMemorialEditor, /placeholder=\{locationNotesPlaceholder\}/);
  assert.match(editorPage, /\.eq\("user_id", user\.id\)/);
});

test("Hito 135 keeps editor language consistent with pets and living stories", () => {
  assert.match(editMemorialEditor, /const isPet = category === "pet"/);
  assert.match(editMemorialEditor, /const isLivingStory = lifeStatus === "alive"/);
  assert.match(editMemorialEditor, /const birthDateLabel = isPet \? "Fecha de llegada o nacimiento" : "Fecha de nacimiento"/);
  assert.match(editMemorialEditor, /const epitaphLabel = isLivingStory \? "Frase que lo\/la representa" : isPet \? "Una frase sobre su huella" : "Frase o dedicatoria"/);
  assert.match(editMemorialEditor, /const biographyLabel = isPet \? "Su personalidad y aventuras" : isLivingStory \? "Su historia en vida" : "Historia para compartir"/);
  assert.match(editMemorialEditor, /const storySectionTitle = isPet \? "Su mundo y sus aventuras" : isLivingStory \? "Una vida en palabras" : "Palabras que permanecen"/);
  assert.match(editMemorialEditor, /Compartí sus costumbres, juegos, personalidad y aventuras/);
  assert.match(editMemorialEditor, /Compartí momentos, aprendizajes y aquello que querés dejar registrado/);
  assert.match(editMemorialEditor, /setCategory\(saved\.category\)/);
  assert.match(editMemorialEditor, /setLifeStatus\(saved\.life_status\)/);
});


test("Hito 136 keeps the private preview available when an individual photo URL cannot be signed", () => {
  assert.match(privatePreview, /const photoResults = await Promise\.all\(readyMedia\.map/);
  assert.match(privatePreview, /if \(signedError \|\| !data\?\.signedUrl\) return null/);
  assert.match(privatePreview, /const failedPhotoCount = readyMedia\.length - photos\.length/);
  assert.match(privatePreview, /sin acceso temporal/);
  assert.match(privatePreview, /no pudieron prepararse para esta vista/);
  assert.match(privatePreview, /El resto de tu historia sigue disponible/);
  assert.match(privatePreview, /createSignedUrl\(item\.storage_path, 900\)/);
  assert.match(privatePreview, /\.eq\("user_id", user\.id\)/);
  assert.match(privatePreview, /\.eq\("is_preview_draft", true\)/);
  assert.match(privatePreview, /\.eq\("is_public", false\)/);
});


test("Hito 137 expands personal library discovery without exposing private drafts as public links", () => {
  assert.match(storyCollection, /story\.epitaph/);
  assert.match(storyCollection, /categoryLabels\[story\.category\]/);
  assert.match(storyCollection, /const \[categoryFilter, setCategoryFilter\] = useState\("all"\)/);
  assert.match(storyCollection, /option value="person">Personas/);
  assert.match(storyCollection, /option value="pet">Mascotas/);
  assert.match(storyCollection, /option value="historical">Figuras históricas/);
  assert.match(storyCollection, /Identificador privado/);
  assert.match(storyCollection, /inmemori\.ar\/m\//);
  assert.match(storyCollection, /category: filters\.category/);
  assert.doesNotMatch(storyCollection, /categoryFilter === "all" \|\| story\.category === categoryFilter/);
});

test("Hito 138 isolates inconsistent draft/public states for private owner review", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(storiesRoute, /status: z\.enum\(\["all", "archived", "draft", "published", "private", "review"\]\)/);
  assert.match(storiesRoute, /status === "draft"/);
  assert.match(storiesRoute, /status === "published"/);
  assert.match(storiesRoute, /status === "private"/);
  assert.match(storiesRoute, /status === "review"/);
  assert.match(storyCollection, /option value="review">Requieren revisión/);
  assert.match(storyCollection, /if \(story\.is_preview_draft && story\.is_public\) return "Estado inconsistente"/);
  assert.match(storyCollection, /No se muestran acciones de publicación desde esta tarjeta/);
  assert.match(storyCollection, /story\.is_public && !story\.is_preview_draft/);
});

test("Hito 139 surfaces inconsistent story states using an owner-wide review count", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(storiesRoute, /\.eq\("is_preview_draft", true\)\.eq\("is_public", true\)/);
  assert.match(storiesRoute, /reviewCount: reviewCount \?\? null/);
  assert.match(storyCollection, /reviewCount !== null && reviewCount > 0 && filter !== "review"/);
  assert.match(storyCollection, /role="status"/);
  assert.match(storyCollection, /El estado recibido es contradictorio/);
  assert.match(storyCollection, /no se modificaron ni publicaron automáticamente/);
  assert.match(storyCollection, /void searchStories\("", "review", "all", sortOrder\)/);
  assert.match(storyCollection, /Ver historias para revisar/);
});

test("Hito 140 refreshes the owner workspace after payment confirmation and keeps paid order tracking refreshable", () => {
  assert.match(orderStatusItem, /import \{ useRouter \} from "next\/navigation"/);
  assert.match(orderStatusItem, /const router = useRouter\(\)/);
  assert.match(orderStatusItem, /const snapshot = payload\.order/);
  assert.match(orderStatusItem, /const confirmed = isVerifiedPaidOrder\(snapshot\)/);
  assert.match(orderStatusItem, /snapshot\.verified_paid !== confirmed/);
  assert.match(orderStatusItem, /setOrder\(snapshot\)/);
  assert.match(orderStatusItem, /if \(!paid && confirmed\) router\.refresh\(\)/);
  assert.match(orderStatusItem, /cache: "no-store"/);
  assert.match(orderStatusItem, /if \(checking\) return/);
  assert.match(orderStatusItem, /paid \? "Actualizar seguimiento" : "Actualizar estado"/);
  assert.match(dashboard, /const verifiedPaidOrderIds = new Set/);
  assert.match(storyCollection, /verifiedPaidOrderIds\.includes\(story\.order_id\)/);
});


test("Hito 141 makes story dates discoverable and visible without changing privacy or ownership", () => {
  assert.match(dashboard, /birth_date,death_date/);
  assert.match(storyCollection, /birth_date: string \| null/);
  assert.match(storyCollection, /death_date: string \| null/);
  assert.match(storyCollection, /function formatStoryDate\(value: string\)/);
  assert.match(storyCollection, /timeZone: "UTC"/);
  assert.match(storyCollection, /story\.birth_date \? formatStoryDate\(story\.birth_date\)/);
  assert.match(storyCollection, /story\.death_date \? formatStoryDate\(story\.death_date\)/);
  assert.match(storyCollection, /Fechas de la historia/);
  assert.match(dashboard, /\.eq\("user_id", user\.id\)/);
  assert.match(storyCollection, /story\.is_public && !story\.is_preview_draft/);
});


test("Hito 142 validates story date order before submission and keeps server validation authoritative", () => {
  assert.match(storyEditor, /const datesInvalid = Boolean\(birthDate && deathDate && birthDate > deathDate\)/);
  assert.match(storyEditor, /if \(datesInvalid\) \{/);
  assert.match(storyEditor, /setFieldErrors\(\{ death_date: \[dateOrderError\] \}\)/);
  assert.match(storyEditor, /max=\{deathDate \|\| undefined\}/);
  assert.match(storyEditor, /min=\{birthDate \|\| undefined\}/);
  assert.match(storyEditor, /aria-invalid=\{datesInvalid \|\| Boolean\(fieldErrors\.death_date\?\.length\)\}/);
  assert.match(storyEditor, /disabled=\{busy \|\| datesInvalid \|\| !fullName\.trim\(\) \|\| !slug\.trim\(\)\}/);
  assert.match(storyEditor, /setFieldErrors\(current => \(\{ \.\.\.current, death_date: \[\] \}\)\)/);
  assert.match(createMemorialRoute, /\.superRefine\(\(value, context\) => \{/);
  assert.match(createMemorialRoute, /value\.birth_date && value\.death_date && value\.birth_date > value\.death_date/);
  assert.match(createMemorialRoute, /path: \["death_date"\]/);
});


test("Hito 143 sorts the owner's personal story library on the server", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(dashboard, /created_at,archived_at,is_preview_draft/);
  assert.match(storyCollection, /created_at: string/);
  assert.match(storyCollection, /const \[sortOrder, setSortOrder\] = useState\("newest"\)/);
  assert.match(storiesRoute, /sort: z\.enum\(\["newest", "oldest", "name"\]\)/);
  assert.match(storiesRoute, /sort === "name"/);
  assert.match(storiesRoute, /\.order\("full_name", \{ ascending: true \}\)\.order\("id", \{ ascending: true \}\)/);
  assert.match(storiesRoute, /\.order\("created_at", \{ ascending \}\)\.order\("id", \{ ascending \}\)/);
  assert.match(storyCollection, /sort: filters\.sort/);
  assert.match(storyCollection, /sr-only">Ordenar historias/);
  assert.match(storyCollection, /option value="newest">Más recientes/);
  assert.match(storyCollection, /option value="oldest">Más antiguas/);
  assert.match(storyCollection, /option value="name">Nombre A–Z/);
});

test("Hito 144 lets the owner reset search, filters and sorting across the complete library", () => {
  assert.match(storyCollection, /const hasActiveCriteria = Boolean\(query\.trim\(\)\) \|\| filter !== "all" \|\| categoryFilter !== "all" \|\| sortOrder !== "newest"/);
  assert.match(storyCollection, /const resetLibraryView = \(\) => \{/);
  assert.match(storyCollection, /setQuery\(""\);\s*setFilter\("all"\)/);
  assert.match(storyCollection, /void searchStories\("", "all", "all", "newest"\)/);
  assert.match(storyCollection, /hasActiveCriteria && \(/);
  assert.match(storyCollection, /Restablecer búsqueda, filtros y orden/);
  assert.match(storyCollection, /totalCount !== null/);
  assert.doesNotMatch(storyCollection, /Limpiar filtros/);
});

test("Hito 145 shows accurate owner-library counts from server totals rather than loaded pages", () => {
  assert.match(dashboard, /count: memorialsCount/);
  assert.match(dashboard, /initialTotalCount=\{memorialsCount \?\? null\}/);
  assert.match(dashboard, /initialReviewCount=\{initialReviewCount \?\? null\}/);
  assert.match(storyCollection, /const \[totalCount, setTotalCount\] = useState<number \| null>\(initialTotalCount\)/);
  assert.match(storyCollection, /Mostrando .* totalCount/);
  assert.match(storyCollection, /reviewCount !== null/);
  assert.doesNotMatch(storyCollection, /libraryCounts/);
  assert.doesNotMatch(storyCollection, /useMemo/);
});

test("Hito 146 shows creation dates and searches ISO dates across the owner's full library", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(dashboard, /created_at,archived_at,is_preview_draft/);
  assert.match(storyCollection, /created_at: string/);
  assert.match(storyCollection, /formatStoryDate\(story\.created_at\)/);
  assert.match(storyCollection, /Fecha de creación: /);
  assert.match(storyCollection, /En tu biblioteca desde \{formatStoryDate\(story\.created_at\)\}/);
  assert.match(storiesRoute, /const dateMatch =/);
  assert.match(storiesRoute, /birth_date\.eq/);
  assert.match(storiesRoute, /death_date\.eq/);
  assert.match(storiesRoute, /created_at\.gte/);
  assert.match(storyCollection, /story\.is_public && !story\.is_preview_draft/);
  assert.match(storyCollection, /Identificador privado · \$\{story\.slug\}/);
});

test("Hito 147 offers an accessible clear-search action without resetting library filters", () => {
  assert.match(storyCollection, /import \{ Archive, ArrowUpRight, RotateCcw, Search, SlidersHorizontal, X \} from "lucide-react"/);
  assert.match(storyCollection, /query\.length > 0 && \(/);
  assert.match(storyCollection, /setQuery\(""\); void searchStories\("", filter, categoryFilter, sortOrder\)/);
  assert.match(storyCollection, /aria-label="Limpiar búsqueda de historias"/);
  assert.match(storyCollection, /setFilter\("all"\)/);
});


test("story creation provides live character counters for optional text fields", () => {
  assert.match(storyEditor, /id="story-epitaph" aria-describedby="story-epitaph-counter" maxLength=\{180\}/);
  assert.match(storyEditor, /id="story-epitaph-counter"[\s\S]*\{epitaph\.length\}\/180 caracteres/);
  assert.match(storyEditor, /id="story-biography" aria-describedby="story-biography-counter" maxLength=\{10000\}/);
  assert.match(storyEditor, /id="story-biography-counter"[\s\S]*\{biography\.length\.toLocaleString\("es-AR"\)\} \/ 10\.000 caracteres/);
  assert.match(storyEditor, /aria-live="polite"/);
});


test("life-first entry preserves pet or living-story intent through signup, login and email confirmation", () => {
  const universePage = readFileSync(join(process.cwd(), "src/components/marketing/StoryUniversePage.tsx"), "utf8");
  const registerPage = readFileSync(join(process.cwd(), "src/app/register/page.tsx"), "utf8");
  const loginPage = readFileSync(join(process.cwd(), "src/app/login/page.tsx"), "utf8");
  const safeNext = readFileSync(join(process.cwd(), "src/lib/auth-safe-next-path.ts"), "utf8");
  assert.match(universePage, /encodeURIComponent\(`\/dashboard\?universe=\$\{universe\}`\)/);
  assert.match(registerPage, /dashboard\\\?universe=\(pets\|living\)/);
  assert.match(loginPage, /dashboard\\\?universe=\(pets\|living\)/);
  assert.match(safeNext, /dashboard\\\?universe=\(pets\|living\)/);
  assert.match(storyEditor, /useSearchParams/);
  assert.match(storyEditor, /startsWithPetStory \? "pet" : "person"/);
  assert.match(storyEditor, /startsWithPetStory \? "pet_profile" : startsWithLivingStory \? "personal_story" : "memorial"/);
  assert.match(storyEditor, /startsWithPetStory \|\| startsWithLivingStory \? "alive" : "not_specified"/);
});


test("personal story library paginates with owner-scoped private no-store pages", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(dashboard, /\.range\(0, 50\)/);
  assert.match(dashboard, /initialHasMore=\{storiesHasMore\}/);
  assert.match(storiesRoute, /auth\.getUser\(\)/);
  assert.match(storiesRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(storiesRoute, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(storiesRoute, /"Cache-Control": "private, no-store/);
  assert.match(storyCollection, /Cargar más historias/);
  assert.match(storyCollection, /setLoadedStories\(current =>/);
  assert.match(storyCollection, /const ids = new Set\(current\.map\(story => story\.id\)\)/);
  assert.match(storyCollection, /loadMoreError/);
});


test("Hito 180 paginates the owner's order history and scopes status events to each page", () => {
  const ordersRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/orders/route.ts"), "utf8");
  const orderCollection = readFileSync(join(process.cwd(), "src/components/dashboard/OrderCollection.tsx"), "utf8");
  assert.match(dashboard, /\.range\(0, 50\)/);
  assert.match(dashboard, /const ordersHasMore = \(orders \?\? \[\]\)\.length > 50/);
  assert.match(dashboard, /<OrderCollection orders=\{initialOrders\} initialHasMore=\{ordersHasMore\}/);
  assert.match(ordersRoute, /auth\.getUser\(\)/);
  assert.match(ordersRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(ordersRoute, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.doesNotMatch(ordersRoute, /order_status_events|statusEvents|orderIds/);
  assert.match(ordersRoute, /"Cache-Control": "private, no-store/);
  assert.match(ordersRoute, /"Vary": "Cookie"/);
  assert.match(orderCollection, /fetch\("\/api\/dashboard\/orders\?" \+ params\.toString\(\)/);
  assert.match(orderCollection, /Cargar más órdenes/);
  assert.match(orderCollection, /setLoadedOrders\(current =>/);
  assert.doesNotMatch(orderCollection, /setLoadedEvents|statusEvents/);
  const orderStatusItem = readFileSync(join(process.cwd(), "src/components/dashboard/OrderStatusItem.tsx"), "utf8");
  assert.match(orderStatusItem, /Cargar historial de movimientos/);
  assert.match(orderStatusItem, /Cargar movimientos anteriores/);
  assert.match(orderStatusItem, /status\?offset=/);
  assert.match(orderCollection, /loadMoreError/);
  assert.match(dashboard, /const entitlementOrders = \[\.\.\.initialOrders, \.\.\.\(storyOrders \?\? \[\]\)\]/);
});


test("Hito 180 preserves paid and Legado entitlements when later story pages are loaded", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(storiesRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(storiesRoute, /\.in\("id", orderIds\)/);
  assert.match(storiesRoute, /verifiedPaidOrderIds/);
  assert.match(storiesRoute, /capsuleEligibleOrderIds/);
  assert.match(storyCollection, /setVerifiedPaidOrderIds/);
  assert.match(storyCollection, /setCapsuleEligibleOrderIds/);
  assert.match(storyCollection, /verifiedPaidOrderIds\.includes\(story\.order_id\)/);
  assert.match(storyCollection, /capsuleEligibleOrderIds\.includes\(story\.order_id\)/);
});


test("Hito 183 searches, filters and sorts the complete owner story library server-side", () => {
  const storiesRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/stories/route.ts"), "utf8");
  assert.match(storiesRoute, /auth\.getUser\(\)/);
  assert.match(storiesRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(storiesRoute, /q: z\.string\(\)\.trim\(\)\.max\(120\)/);
  assert.match(storiesRoute, /SEARCH_PATTERN\.test/);
  assert.match(storiesRoute, /storiesQuery\.or\(filters\.join\(","\)\)/);
  assert.match(storiesRoute, /UUID_PATTERN\.test\(q\)/);
  assert.match(storiesRoute, /categoryAliases\[normalized\]/);
  assert.match(storiesRoute, /purposeAliases\[normalized\]/);
  assert.match(storiesRoute, /status === "archived"/);
  assert.match(storiesRoute, /category !== "all"/);
  assert.match(storiesRoute, /sort === "name"/);
  assert.match(storiesRoute, /select\(.*\{ count: "exact" \}\)/);
  assert.match(storiesRoute, /reviewCount: reviewCount \?\? null/);
  assert.match(storiesRoute, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(storiesRoute, /\.in\("id", orderIds\)/);
  assert.match(storiesRoute, /"Cache-Control": "private, no-store/);
  assert.match(storiesRoute, /"Vary": "Cookie"/);
  assert.match(storyCollection, /async function searchStories/);
  assert.match(storyCollection, /params\.set\("q", filters\.query\)/);
  assert.match(storyCollection, /status: filters\.status/);
  assert.match(storyCollection, /category: filters\.category/);
  assert.match(storyCollection, /sort: filters\.sort/);
  assert.match(storyCollection, /appliedFilters\.query/);
  assert.match(storyCollection, /requestId !== storiesRequestId\.current/);
  assert.match(storyCollection, /setVerifiedPaidOrderIds\(payload\.verifiedPaidOrderIds\)/);
  assert.match(storyCollection, /setCapsuleEligibleOrderIds\(payload\.capsuleEligibleOrderIds\)/);
  assert.match(storyCollection, /onSubmit=\{event => \{ event\.preventDefault\(\); void searchStories\(\); \}\}/);
  assert.doesNotMatch(storyCollection, /loadedStories\.filter\(story =>/);
  assert.doesNotMatch(storyCollection, /\.sort\(\(a, b\) =>/);
  assert.match(dashboard, /initialTotalCount=\{memorialsCount \?\? null\}/);
  assert.match(dashboard, /initialReviewCount=\{initialReviewCount \?\? null\}/);
});


test("Hito 215 filters the complete authenticated order history by existing commercial status groups", () => {
  const ordersRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/orders/route.ts"), "utf8");
  assert.match(ordersRoute, /const rawStatus = url\.searchParams\.get\("status"\) \?\? "all"/);
  assert.match(ordersRoute, /const allowedStatuses = \["all", "pending", "confirmed", "processing", "shipped"\]/);
  assert.match(ordersRoute, /if \(!allowedStatuses\.includes\(rawStatus\)\)/);
  assert.match(ordersRoute, /if \(rawStatus === "pending"\) queryBuilder = queryBuilder\.in\("status", \["draft", "pending_payment"\]\)/);
  assert.match(ordersRoute, /if \(rawStatus === "confirmed"\) queryBuilder = queryBuilder\.eq\("status", "paid"\)/);
  assert.match(ordersRoute, /if \(rawStatus === "processing"\) queryBuilder = queryBuilder\.in\("status", \["queued_render", "ready_to_print", "printed"\]\)/);
  assert.match(ordersRoute, /if \(rawStatus === "shipped"\) queryBuilder = queryBuilder\.eq\("status", "shipped"\)/);
  assert.ok(ordersRoute.indexOf('if (rawStatus === "pending")') < ordersRoute.indexOf('.range(offset, offset + PAGE_SIZE)'));
  assert.match(ordersRoute, /auth\.getUser\(\)/);
  assert.match(ordersRoute, /\.eq\("user_id", user\.id\)/);
  assert.match(ordersRoute, /"Cache-Control": "private, no-store/);
  assert.match(ordersRoute, /"Vary": "Cookie"/);
  assert.match(ordersRoute, /\.order\("created_at", \{ ascending: false \}\)\.order\("id", \{ ascending: false \}\)/);
});

test("Hito 215 exposes accessible owner order filters and keeps the selected filter during pagination", () => {
  const orderCollection = readFileSync(join(process.cwd(), "src/components/dashboard/OrderCollection.tsx"), "utf8");
  assert.match(orderCollection, /const \[filter, setFilter\] = useState<"all" \| "pending" \| "confirmed" \| "processing" \| "shipped">\("all"\)/);
  assert.match(orderCollection, /aria-label="Filtrar órdenes por estado"/);
  assert.match(orderCollection, /aria-pressed=\{filter === option\.value\}/);
  assert.match(orderCollection, /Pendientes/);
  assert.match(orderCollection, /Pago confirmado/);
  assert.match(orderCollection, /En preparación/);
  assert.match(orderCollection, /Despachadas/);
  assert.match(orderCollection, /URLSearchParams\(\{ offset: "0", status: nextFilter, q: nextQuery \}\)/);
  assert.match(orderCollection, /new URLSearchParams\(\{ offset: String\(nextOffset\), status: filter, q: appliedQuery \}\)/);
  assert.match(orderCollection, /requestRef\.current/);
  assert.doesNotMatch(orderCollection, /setLoadedOrders\(\[\]\)/);
  assert.match(orderCollection, /No hay órdenes en esta etapa/);
  assert.match(orderCollection, /\{loadMoreError && <p role="alert"/);
  assert.ok(orderCollection.indexOf("{loadMoreError && <p role=\"alert\"") < orderCollection.indexOf("{hasMore && <div"));
});


test("Hito 218 searches the authenticated order history by exact UUID or matching plan name before pagination", () => {
  const ordersRoute = readFileSync(join(process.cwd(), "src/app/api/dashboard/orders/route.ts"), "utf8");
  assert.match(ordersRoute, /rawQuery = url\.searchParams\.get\("q"\) \?\? ""/);
  assert.match(ordersRoute, /rawQuery\.trim\(\)\.length > 100/);
  assert.match(ordersRoute, /UUID_PATTERN\.test\(query\)/);
  assert.match(ordersRoute, /supabase\.from\("plans"\)/);
  assert.match(ordersRoute, /\.ilike\("name",/);
  assert.match(ordersRoute, /\.in\("plan_id", planIds\)/);
  assert.match(ordersRoute, /\.eq\("id", query\)/);
  assert.match(ordersRoute, /\.eq\("user_id", user\.id\)/);
  assert.ok(ordersRoute.indexOf("if (rawStatus === \"pending\")") < ordersRoute.indexOf(".range(offset, offset + PAGE_SIZE)"));
  assert.ok(ordersRoute.indexOf(".eq(\"user_id\", user.id)") < ordersRoute.indexOf(".range(offset, offset + PAGE_SIZE)"));
  assert.match(ordersRoute, /nextOffset: hasMore \? offset \+ PAGE_SIZE : null/);
  assert.match(ordersRoute, /"Cache-Control": "private, no-store/);
});

test("Hito 218 keeps the applied order search and status together across filtering and pagination", () => {
  const orderCollection = readFileSync(join(process.cwd(), "src/components/dashboard/OrderCollection.tsx"), "utf8");
  assert.match(orderCollection, /Buscar por ID o plan/);
  assert.match(orderCollection, /Aplicar búsqueda/);
  assert.match(orderCollection, /Limpiar/);
  assert.match(orderCollection, /new URLSearchParams\(\{ offset: "0", status: nextFilter, q: nextQuery \}\)/);
  assert.match(orderCollection, /new URLSearchParams\(\{ offset: String\(nextOffset\), status: filter, q: appliedQuery \}\)/);
  assert.match(orderCollection, /requestRef\.current/);
  assert.match(orderCollection, /aria-label="Buscar órdenes"/);
  assert.match(orderCollection, /maxLength=\{100\}/);
  assert.match(orderCollection, /No hay órdenes que coincidan con la búsqueda/);
});

test("Hito 221 applies the Figma editorial layout without replacing real data flows", () => {
  const landing = readFileSync(join(process.cwd(), "src/components/marketing/ModernLandingShell.tsx"), "utf8");
  const dashboard = readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");
  const admin = readFileSync(join(process.cwd(), "src/components/admin/AdminConsole.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(landing, /Una vida merece/);
  assert.match(landing, /Crear vista previa gratis/);
  assert.ok(landing.includes('href="/mascotas"'));
  assert.ok(landing.includes('href="/historias-en-vida"'));
  assert.match(landing, /Navegación principal/);
  assert.match(dashboard, /inmemori-workspace-sidebar/);
  assert.match(dashboard, /Tus historias, siempre cerca/);
  assert.match(dashboard, /flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain/);
  assert.ok(dashboard.includes('href="/dashboard?section=ordenes"'));
  assert.ok(dashboard.includes(">Órdenes</Link>"));
  assert.match(dashboard, /<StoryCollection/);
  assert.match(dashboard, /<OrderCollection/);
  assert.match(dashboard, /sm:grid-cols-2 2xl:grid-cols-3/);
  assert.match(dashboard, /Abrir biblioteca/);
  assert.match(dashboard, /Ver seguimiento/);
  assert.match(dashboard, /Gestionar cuenta/);
  assert.match(dashboard, /<CreateMemorialForm/);
  assert.match(admin, /<AdminNavigation/);
  assert.match(admin, /RuntimeHealthPanel/);
  assert.match(admin, /PartnerCommissionSettlementPanel/);
  for (const token of ["#172B29", "inmemori-workspace-sidebar", "inmemori-admin-sidebar", "prefers-reduced-motion", "focus-visible"]) assert.ok(styles.includes(token), "missing visual contract: " + token);
});

test("dashboard order summary uses exact owner-scoped order and verified payment totals", () => {
  assert.match(dashboard, /count: ordersCount/);
  assert.match(dashboard, /\.select\("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans\(name,slug\)", \{ count: "exact" \}\)/);
  assert.match(dashboard, /ordersCount !== null \? ordersCount : ordersHasMore \? `\$\{initialOrders\.length\}\+` : initialOrders\.length/);
  assert.match(dashboard, /verifiedPaidOrdersCount \?\? paidOrderCount/);
  assert.match(dashboard, /entre las primeras órdenes cargadas/);
  assert.match(dashboard, /pagos verificados/);
  assert.match(dashboard, /vista previa privada sin pagar/);
  assert.match(dashboard, /herramientas completas de tu plan se habilitan al confirmar el pago/);
});


test("Hito 234 composes story and order collections as responsive application cards", () => {
  const stories = readFileSync(join(process.cwd(), "src/components/dashboard/StoryCollection.tsx"), "utf8");
  const orders = readFileSync(join(process.cwd(), "src/components/dashboard/OrderCollection.tsx"), "utf8");
  const orderItem = readFileSync(join(process.cwd(), "src/components/dashboard/OrderStatusItem.tsx"), "utf8");
  assert.match(stories, /grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start/);
  assert.match(orders, /grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start/);
  assert.match(orderItem, /min-w-0 rounded-2xl border border-\[#17232B\]\/10 bg-\[#FAF9F6\] p-4/);
  assert.match(orderItem, /aria-label="Seguimiento de tu pedido"/);
});


test("Hito 234 mobile quick navigation exposes support as a first-class destination",()=>{
  assert.match(dashboard,/flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain/);
  assert.match(dashboard,/<Headset size=\{18\} aria-hidden="true"\/>Ayuda/);
  assert.ok(dashboard.includes('href="/dashboard?section=soporte"'));
  assert.match(dashboard,/id="soporte"/);
});


test("Hito 234 mobile quick navigation exposes keyboard focus and hides decorative icons", () => {
  const mobileNav = dashboard.slice(dashboard.indexOf('<nav aria-label="Accesos rápidos"'), dashboard.indexOf("</nav>", dashboard.indexOf('<nav aria-label="Accesos rápidos"')));
  assert.equal((mobileNav.match(/aria-current=\{/g) ?? []).length, 7);
  assert.ok((mobileNav.match(/focus-visible:outline-2/g) ?? []).length >= 7);
  assert.equal((mobileNav.match(/aria-hidden="true"/g) ?? []).length, 7);
});
 
test("dashboard summary card icons are decorative and hidden from assistive technology", () => {
  for (const icon of ["Heart", "ShoppingBag", "UserRound"]) {
    assert.match(dashboard, new RegExp(`<${icon} size=\\{18\\} className="text-amber-700" aria-hidden="true" />`));
  }
});


test("Hito 236 keeps support conversations stacked on narrow screens", () => {
  assert.match(supportCenter, /grid gap-3 lg:grid-cols-\[minmax\(150px,\.7fr\)_minmax\(0,1\.3fr\)\]/);
  assert.doesNotMatch(supportCenter, /grid gap-3 sm:grid-cols-\[minmax\(150px,\.7fr\)_minmax\(0,1\.3fr\)\]/);
});


test("Workspace skip link targets content and stays clear of the brand header", () => {
  assert.match(dashboard, /href="#contenido-principal" className="inmemori-skip-link">Saltar al contenido principal<\/a>/);
  assert.match(dashboard, /<div id="contenido-principal" tabIndex=\{-1\}/);
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(styles, /\.inmemori-skip-link\s*\{[^}]*clip-path: inset\(50%\)/);
  assert.match(styles, /\.inmemori-skip-link:focus-visible\s*\{[^}]*bottom:/);
});


test("Hito 241 archives private drafts through an accessible in-app confirmation dialog", () => {
  assert.ok(!storyCollection.includes("window.confirm("));
  assert.match(storyCollection, /pendingArchiveStory/);
  assert.match(storyCollection, /role="alertdialog" aria-modal="true"/);
  assert.match(storyCollection, /aria-labelledby="archive-story-title"/);
  assert.match(storyCollection, /aria-describedby="archive-story-description"/);
  assert.match(storyCollection, /No se eliminarán la historia ni sus fotografías/);
  assert.match(storyCollection, /onClick=\{\(\) => setPendingArchiveStory\(null\)\}/);
  assert.match(storyCollection, /changeArchiveState\(story, "archive"\)/);
  assert.match(storyCollection, /archiveCancelRef\.current\?\.focus\(\)/);
  assert.match(storyCollection, /event\.key === "Escape"/);
  assert.match(storyCollection, /event\.shiftKey && document\.activeElement === first/);
  assert.match(storyCollection, /window\.addEventListener\("keydown", handleDialogKeyDown\)/);
  assert.ok(storyCollection.includes("archiveTriggerRef.current.focus()"));
  assert.ok(storyCollection.includes("/api/memorials/${story.id}/archive"));
  assert.ok(storyCollection.includes('method: "POST"'));
});


test("Hito 242 shows the last real activity timestamp on support conversations", () => {
  assert.match(supportCenter, /const date=\(value:string\)=>\{/);
  assert.match(supportCenter, /Number\.isNaN\(parsed\.getTime\(\)\)\?null/);
  assert.match(supportCenter, /<time dateTime=\{ticket\.last_activity_at\}/);
  assert.match(supportCenter, /date\(ticket\.last_activity_at\)\?\?"Actividad reciente sin fecha disponible"/);
  assert.match(supportCenter, /last_activity_at:string/);
});


test("Hito 251 renders one authenticated workspace screen at a time with persistent active navigation", () => {
  for (const section of ["resumen", "avisos", "ordenes", "crear", "historias", "soporte", "cuenta"]) {
    assert.match(dashboard, new RegExp('selectedSection === "' + section + '"'));
    assert.ok(dashboard.includes('/dashboard?section=' + section));
  }
  assert.match(dashboard, /searchParams: Promise<\{ section\?: string \}>/);
  assert.match(dashboard, /sectionIds\.includes\(params\.section as typeof sectionIds\[number\]\)/);
  assert.match(dashboard, /aria-current=\{href\.endsWith\("section=" \+ selectedSection\) \? "page" : undefined\}/);
  assert.match(dashboard, /aria-current=\{selectedSection === "historias" \? "page" : undefined\}/);
  assert.match(dashboard, /selectedSection === "avisos" && <section id="avisos"/);
  assert.match(dashboard, /selectedSection === "cuenta" && <section id="cuenta"/);
});

test("User workspace restores bottom navigation without a mobile drawer", () => {
  assert.match(dashboard, /<nav aria-label="Accesos rápidos"/);
  assert.doesNotMatch(dashboard, /WorkspaceMenuDrawer/);
});


test("Hito 282 keeps the current order list visible until a replacement filter succeeds", () => {
  const filterStart = orderCollection.slice(orderCollection.indexOf("async function changeFilter"), orderCollection.indexOf("async function loadMore"));
  assert.doesNotMatch(filterStart, /setLoadedOrders\(\[\]\)/);
  assert.doesNotMatch(filterStart, /setHasMore\(false\)/);
  assert.match(filterStart, /setFilter\(nextFilter\); setAppliedQuery\(nextQuery\);/);
  assert.match(filterStart, /if \(requestId === requestRef.current\) setFilterError/);
  assert.match(orderCollection, /loadingFilter \? "Actualizando órdenes…"/);
  assert.match(orderCollection, /Búsqueda pendiente de reintento/);
});


test("Hito 282 retries the exact failed order filter without changing the visible list", () => {
  assert.match(orderCollection, /pendingFilter/);
  assert.match(orderCollection, /pendingQuery/);
  assert.match(orderCollection, /changeFilter\(pendingFilter \?\? filter, pendingQuery \?\? appliedQuery, true\)/);
  assert.match(orderCollection, /setPendingFilter\(null\); setPendingQuery\(null\)/);
});


test("Hito 283 preserves the current support conversations when a filter request fails", () => {
  const loadStart = supportCenter.indexOf("const load=useCallback");
  const filterStart = supportCenter.indexOf("function changeFilter");
  const effectStart = supportCenter.indexOf("useEffect(()=>{if(skipFilterLoadRef.current)");
  const load = supportCenter.slice(loadStart, filterStart);
  const changeFilter = supportCenter.slice(filterStart, supportCenter.indexOf("async function loadMore", filterStart));
  assert.match(supportCenter, /const appliedFilterRef=useRef<TicketFilter>\("all"\)/);
  assert.match(supportCenter, /const skipFilterLoadRef=useRef\(false\)/);
  assert.match(load, /appliedFilterRef\.current=filter/);
  assert.match(load, /setFilter\(appliedFilterRef\.current\)/);
  assert.doesNotMatch(load, /setTickets\(\[\]\)/);
  assert.doesNotMatch(changeFilter, /setTickets\(\[\]\)/);
  assert.doesNotMatch(changeFilter, /setHasMore\(false\)/);
  assert.ok(effectStart > filterStart, "the rollback must suppress a duplicate reload of the previously applied filter");
});


test("empty personal library offers a direct first-story action without confusing filtered empty results", () => {
  const storyCollection = readFileSync(join(process.cwd(), "src/components/dashboard/StoryCollection.tsx"), "utf8");
  assert.match(storyCollection, /totalCount === 0 && !hasActiveCriteria/);
  assert.match(storyCollection, /href="\/dashboard\?section=crear"/);
  assert.match(storyCollection, /Crear mi primera historia/);
  assert.match(storyCollection, /No encontramos historias con esos filtros/);
});


test("Hito 302 displays contextual progress through the validated personal workspace sections", () => {
  assert.match(dashboard, /sectionIds\.indexOf\(selectedSection\) \+ 1/);
  assert.match(dashboard, /sectionIds\.length/);
  assert.match(dashboard, /aria-label="Sección actual"/);
});


test("dashboard summary offers direct actions to create and revisit personal stories",()=>{
  const page=readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");
  assert.match(page,/Crear una historia <ArrowUpRight/);
  assert.match(page,/href="\/dashboard\?section=historias"[\s\S]*?Ver mis historias/);
  assert.match(page,/min-h-11[\s\S]*?focus-visible:outline/);
});

test("notification empty state provides direct paths to orders and support", () => {
  const notificationCenter = readFileSync(join(process.cwd(), "src/components/dashboard/NotificationCenter.tsx"), "utf8");
  assert.match(notificationCenter, /Todavía no hay novedades\./);
  assert.match(notificationCenter, /filter === "all" && <div className="mt-4 flex flex-wrap gap-3">/);
  assert.match(notificationCenter, /href="\/dashboard\?section=ordenes"[^>]*>Ver mis pedidos/);
  assert.match(notificationCenter, /href="\/dashboard\?section=soporte"[^>]*>Ir a soporte/);
  assert.match(notificationCenter, /focus-visible:outline/);
});

test("Hito 306 offers a direct way back to the complete order list after an empty filtered result", () => {
  const emptyState = orderCollection.slice(orderCollection.indexOf(": <div className=\"rounded-xl bg-[#F7F3EB] p-4\">"));
  assert.match(emptyState, /No hay órdenes que coincidan con la búsqueda\./);
  assert.match(emptyState, /appliedQuery \|\| filter !== "all"/);
  assert.ok(emptyState.includes('onClick={() => { setDraftQuery(""); void changeFilter("all", ""); }}'));
  assert.match(emptyState, /Ver todas las órdenes/);
  assert.match(emptyState, /focus-visible:outline/);
});

test("Hito 307 exposes visible keyboard focus for notification filters and actions", () => {
  const notificationCenter = readFileSync(join(process.cwd(), "src/components/dashboard/NotificationCenter.tsx"), "utf8");
  assert.match(notificationCenter, /aria-label="Filtrar notificaciones"/);
  assert.ok((notificationCenter.match(/focus-visible:outline/g) ?? []).length >= 5);
  assert.match(notificationCenter, /aria-pressed=\{filter === "all"\}/);
  assert.match(notificationCenter, /aria-pressed=\{filter === "unread"\}/);
  assert.match(notificationCenter, /Cargar más avisos/);
});

const marketingLanding = readFileSync(join(process.cwd(), "src/components/marketing/ModernLandingShell.tsx"), "utf8");
const globalStyles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

test("public landing tells an emotional visual story for people and pets", () => {
  assert.match(marketingLanding, /aria-labelledby="inmemori-story-heading"/);
  assert.match(marketingLanding, /Cada vínculo deja una historia/);
  assert.match(marketingLanding, /Hay momentos que merecen/);
  assert.match(marketingLanding, /Personas/);
  assert.match(marketingLanding, /Mascotas/);
  assert.match(marketingLanding, /loading="lazy"/);
  assert.match(globalStyles, /\.inmemori-story-gallery/);
  assert.match(globalStyles, /\.inmemori-story-card-main/);
  assert.match(globalStyles, /@media \(max-width: 700px\)/);
  assert.match(globalStyles, /prefers-reduced-motion: reduce/);
});


test("Hito 314 presents the three real creation paths as responsive editorial experiences", () => {
  assert.match(marketingLanding, /aria-labelledby="inmemori-creation-heading"/);
  assert.match(marketingLanding, /Lo que amas merece/);
  assert.match(marketingLanding, /href="\/mascotas"/);
  assert.match(marketingLanding, /href="\/historias-en-vida"/);
  assert.match(marketingLanding, /navigate\("crear"\)/);
  assert.match(marketingLanding, /inmemori-creation-image/);
  assert.match(marketingLanding, /alt="Familia compartiendo un abrazo/);
  assert.match(marketingLanding, /alt="Dos perros jugando juntos/);
  assert.match(marketingLanding, /loading="lazy"/);
  assert.match(globalStyles, /\.inmemori-creation-showcase/);
  assert.match(globalStyles, /\.inmemori-creation-card:focus-visible/);
  assert.match(globalStyles, /@media \(max-width: 600px\)/);
  assert.match(globalStyles, /prefers-reduced-motion: reduce/);
});


test("Hito 315 gives memorial creation a premium, privacy-aware guided journey", () => {
  assert.match(memorialPlanWorkspace, /Tu recorrido InMemori/);
  assert.match(memorialPlanWorkspace, /Cada detalle cuenta una historia/);
  assert.match(memorialPlanWorkspace, /aria-label="Posición en el recorrido"/);
  assert.match(memorialPlanWorkspace, /aria-valuenow=\{activeIndex \+ 1\}/);
  assert.match(memorialPlanWorkspace, /Math\.round\(progress\)/);
  assert.match(memorialPlanWorkspace, /Cambiar de etapa no publica ni comparte tu contenido/);
  assert.match(memorialPlanWorkspace, /aria-current=\{active \? "step" : undefined\}/);
  assert.match(memorialPlanWorkspace, /focus-visible:outline/);
  assert.match(memorialPlanWorkspace, /bg-\[#20362F\]/);
  assert.match(memorialPlanWorkspace, /bg-\[linear-gradient\(135deg,#FBF8F1_0%,#F2EEE5_100%\)\]/);
  assert.match(memorialPlanWorkspace, /Siguiente etapa/);
  assert.match(memorialPlanWorkspace, /Etapa anterior/);
});


test("Hito 317 brings the people-and-pets visual story before the hero copy on compact screens", () => {
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(styles, /Hito 317 — mobile-first editorial hero/);
  assert.match(styles, /\.inmemori-home-hero-layout\s*\{[\s\S]*?display:\s*flex;[\s\S]*?flex-direction:\s*column;/);
  assert.match(styles, /\.inmemori-home-hero-layout\s*>\s*div:nth-child\(2\)\s*\{[\s\S]*?order:\s*-1;/);
  assert.match(styles, /\.inmemori-home-photo-person\s*\{\s*height:\s*clamp\(/);
  assert.match(styles, /\.inmemori-home-photo-pet\s*\{\s*height:\s*clamp\(/);
  assert.match(modernLandingShell, /inmemori-home-photo-pair/);
  assert.match(modernLandingShell, /Personas/);
  assert.match(modernLandingShell, /Mascotas/);
});


test("Hito 318 keeps the mobile hero compact without removing the interactive QR demonstration", () => {
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const qrDemo = readFileSync(join(process.cwd(), "src/components/marketing/QrScanDemo.tsx"), "utf8");
  assert.match(styles, /Hito 318 — compact mobile hero demo/);
  assert.match(styles, /\.inmemori-home-hero-layout\s*\{[^}]*min-height:\s*0;/);
  assert.match(styles, /\.inmemori-qr-demo \.memorial-plaque\s*\{[^}]*max-width:\s*180px;/);
  assert.match(styles, /\.inmemori-qr-demo > div\.relative > button\s*\{[^}]*min-height:\s*2\.65rem;/);
  assert.match(modernLandingShell, /<QrScanDemo\s*\/>/);
  assert.match(qrDemo, /Simulá cómo el QR abre un homenaje digital/);
  assert.match(qrDemo, /Simular escaneo QR/);
});


test("Hito 319 keeps the three story purposes and guarded selector state in the preview form", () => {
  const previewForm = readFileSync(join(process.cwd(), "src/components/memorials/FreePreviewForm.tsx"), "utf8");
  const selector = readFileSync(join(process.cwd(), "src/components/memorials/PreviewCategorySelector.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(previewForm, /<PreviewCategorySelector/);
  assert.match(previewForm, /disabled=\{draftStarted \|\| recovering \|\| recoveryFailed\}/);
  assert.match(previewForm, /category, story_purpose: storyPurpose, life_status: lifeStatus/);
  assert.match(selector, /label: "Personas"/);
  assert.match(selector, /label: "Mascotas"/);
  assert.match(selector, /label: "Familias"/);
  assert.match(selector, /purpose: "memorial"/);
  assert.match(selector, /purpose: "pet_profile"/);
  assert.match(selector, /purpose: "family_album"/);
  assert.match(selector, /aria-pressed=\{selected\}/);
  assert.match(styles, /Hito 319 — creation begins with three clear, editorial story paths/);
  assert.match(styles, /\.inmemori-preview-category-card:focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.inmemori-preview-category-card \{ transition: none;/);
});


test("Hito 320 groups the creation form into clear, accessible editorial stages without changing draft fields", () => {
  const previewForm = readFileSync(join(process.cwd(), "src/components/memorials/FreePreviewForm.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(previewForm, /aria-labelledby="preview-details-title"/);
  assert.match(previewForm, /id="preview-details-title">Dale identidad a la historia/);
  assert.match(previewForm, /aria-labelledby="preview-dates-title"/);
  assert.match(previewForm, /id="preview-dates-title">Fechas que forman parte de su vida/);
  assert.match(previewForm, /aria-labelledby="preview-story-title"/);
  assert.match(previewForm, /id="preview-story-title">Lo que querés conservar/);
  assert.match(previewForm, /aria-labelledby="preview-gallery-title"/);
  assert.match(previewForm, /id="preview-gallery-title">Elegí las imágenes que cuentan su historia/);
  assert.match(previewForm, /category, story_purpose: storyPurpose, life_status: lifeStatus, full_name: name/);
  assert.match(previewForm, /birth_date: birth \|\| null, death_date: death \|\| null, epitaph: epitaph \|\| null, biography_raw: story \|\| null/);
  assert.match(previewForm, /<PreviewPhotoOrganizer files=\{photos\}/);
  assert.match(styles, /Hito 320 — editorial grouping for the real creation form/);
  assert.match(styles, /\.inmemori-preview-section-heading h3/);
  assert.match(styles, /\.inmemori-preview-section input:focus-visible/);
  assert.match(styles, /@media \(max-width: 639px\)[\s\S]*?\.inmemori-preview-section \{ gap: \.85rem;/);
});


test("Hito 321 adds accessible stage navigation and prevents public header overlap without changing form data", () => {
  const previewForm = readFileSync(join(process.cwd(), "src/components/memorials/FreePreviewForm.tsx"), "utf8");
  const shell = readFileSync(join(process.cwd(), "src/components/marketing/ModernLandingShell.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(previewForm, /<nav className="inmemori-preview-stage-nav" aria-label="Secciones del formulario">/);
  for (const section of ["preview-details-title", "preview-dates-title", "preview-story-title", "preview-gallery-title"]) {
    assert.match(previewForm, new RegExp('href="#' + section + '"'));
  }
  assert.match(previewForm, /className="inmemori-preview-form space-y-4/);
  assert.match(shell, /className="inmemori-topbar relative z-10/);
  assert.doesNotMatch(shell, /inmemori-topbar sticky top-0/);
  assert.match(styles, /\.inmemori-preview-stage-nav a:focus-visible/);
  assert.match(styles, /@media \(max-width: 639px\)[\s\S]*?\.inmemori-preview-stage-nav \{ grid-template-columns: repeat\(2/);
  assert.match(styles, /\.inmemori-preview-form \{ scroll-margin-bottom:/);
  assert.match(previewForm, /category, story_purpose: storyPurpose, life_status: lifeStatus, full_name: name/);
  assert.match(previewForm, /birth_date: birth \|\| null, death_date: death \|\| null, epitaph: epitaph \|\| null, biography_raw: story \|\| null/);
});


test("Hito 322 adds premium, accessible quick paths to the three core personal workspace journeys", () => {
  const page = readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");
  const actions = readFileSync(join(process.cwd(), "src/components/dashboard/WorkspaceQuickActions.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(page, /<WorkspaceQuickActions\s*\/>/);
  assert.match(actions, /aria-labelledby="workspace-actions-title"/);
  assert.match(actions, /¿Qué te gustaría hacer hoy\?/);
  assert.match(actions, /href: "\/dashboard\?section=crear"/);
  assert.match(actions, /href: "\/dashboard\?section=historias"/);
  assert.match(actions, /href: "\/dashboard\?section=ordenes"/);
  assert.match(actions, /Personas, mascotas y familias/);
  assert.match(styles, /Hito 322 — premium quick paths in the private personal workspace/);
  assert.match(styles, /\.inmemori-workspace-action-card:focus-visible/);
  assert.match(styles, /@media \(max-width: 1023px\)[\s\S]*?\.inmemori-workspace-action-grid \{ grid-template-columns: repeat\(2/);
  assert.match(styles, /@media \(max-width: 639px\)[\s\S]*?\.inmemori-workspace-action-grid \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.inmemori-workspace-action-card, \.inmemori-workspace-action-arrow/);
});


test("Hito 322 quick paths are extracted into a reusable accessible dashboard component", () => {
  const actions = readFileSync(join(process.cwd(), "src/components/dashboard/WorkspaceQuickActions.tsx"), "utf8");
  const page = readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(page, /<WorkspaceQuickActions\s*\/>/);
  assert.match(actions, /aria-labelledby="workspace-actions-title"/);
  assert.match(actions, /href: "\/dashboard\?section=crear"/);
  assert.match(actions, /href: "\/dashboard\?section=historias"/);
  assert.match(actions, /href: "\/dashboard\?section=ordenes"/);
  assert.match(actions, /Personas, mascotas y familias/);
  assert.match(styles, /Hito 322 — premium quick paths in the private personal workspace/);
  assert.match(styles, /\.inmemori-workspace-action-card:focus-visible/);
  assert.match(styles, /@media \(max-width: 1023px\)[\s\S]*?\.inmemori-workspace-action-grid \{ grid-template-columns: repeat\(2/);
  assert.match(styles, /@media \(max-width: 639px\)[\s\S]*?\.inmemori-workspace-action-grid \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.inmemori-workspace-action-card, \.inmemori-workspace-action-arrow/);
});


test("Hito 323 turns the creation category selector into an image-led, accessible story-path choice without changing draft semantics", () => {
  const previewForm = readFileSync(join(process.cwd(), "src/components/memorials/FreePreviewForm.tsx"), "utf8");
  const selector = readFileSync(join(process.cwd(), "src/components/memorials/PreviewCategorySelector.tsx"), "utf8");
  const styles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(previewForm, /<PreviewCategorySelector/);
  assert.match(previewForm, /category, story_purpose: storyPurpose, life_status: lifeStatus, full_name: name/);
  assert.match(selector, /aria-pressed=\{selected\}/);
  assert.match(selector, /purpose === "family_album" \? storyPurpose === "family_album" : storyPurpose !== "family_album"/);
  assert.match(selector, /Personas/);
  assert.match(selector, /Mascotas/);
  assert.match(selector, /Familias/);
  assert.match(selector, /alt=""/);
  assert.match(selector, /purpose: "memorial"/);
  assert.match(selector, /purpose: "pet_profile"/);
  assert.match(selector, /purpose: "family_album"/);
  assert.match(styles, /Hito 323 — image-led story path selector/);
  assert.match(styles, /\.inmemori-story-path-card\[aria-pressed="true"\]/);
  assert.match(styles, /\.inmemori-story-path-card:focus-visible/);
  assert.match(styles, /@media \(max-width: 1023px\)[\s\S]*?\.inmemori-story-path-grid \{ grid-template-columns: repeat\(2/);
  assert.match(styles, /@media \(max-width: 639px\)[\s\S]*?\.inmemori-story-path-card:last-child \{[^}]*grid-template-columns: 6rem minmax\(0, 1fr\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.inmemori-story-path-card/);
});


test("workspace quick actions use Next.js client navigation for all dashboard destinations", () => {
  const quickActions = readFileSync(join(process.cwd(), "src/components/dashboard/WorkspaceQuickActions.tsx"), "utf8");
  assert.match(quickActions, /import Link from "next\/link"/);
  assert.match(quickActions, /<Link key=\{href\} href=\{href\} className="inmemori-workspace-action-card group">/);
  assert.match(quickActions, /<\/Link>/);
  assert.doesNotMatch(quickActions, /<a\s+key=\{href\}/);
  for (const section of ["crear", "historias", "ordenes"]) {
    assert.ok(quickActions.includes(`/dashboard?section=${section}`));
  }
});

test("story cards keep publication status and its explanation in one responsive status group", () => {
  assert.match(storyCollection, /sm:max-w-\\[15rem\\] sm:text-right/);
  assert.match(storyCollection, /inline-flex rounded-full px-2\\.5 py-1 text-xs font-semibold/);
  assert.match(storyCollection, /<p className="mt-2 text-xs leading-5 text-slate-600" role="status">\\{statusDescription\\(story\\)\\}<\\/p>/);
  assert.doesNotMatch(storyCollection, /<p className="mt-4 text-xs leading-5 text-slate-600" role="status">/);
});
