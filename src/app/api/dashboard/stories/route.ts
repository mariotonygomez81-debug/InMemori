import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const PAGE_SIZE = 50;
const querySchema = z.object({
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", "archived", "draft", "published", "private", "review"]).default("all"),
  category: z.enum(["all", "person", "pet", "historical"]).default("all"),
  sort: z.enum(["newest", "oldest", "name"]).default("newest")
});
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEARCH_PATTERN = /^[A-Za-z0-9\u00C0-\u024F@.'\-\s]*$/;

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
  try {
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      offset: url.searchParams.get("offset") ?? 0,
      q: url.searchParams.get("q") ?? "",
      status: url.searchParams.get("status") ?? "all",
      category: url.searchParams.get("category") ?? "all",
      sort: url.searchParams.get("sort") ?? "newest"
    });
    if (!parsed.success || !SEARCH_PATTERN.test(parsed.data?.q ?? "")) {
      return NextResponse.json({ error: "Los criterios de búsqueda no son válidos." }, { status: 400, headers });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers });

    const { offset, q, status, category, sort } = parsed.data;
    let storiesQuery = supabase.from("memorials")
      .select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,created_at,archived_at,is_preview_draft,is_public,published_at", { count: "exact" })
      .eq("user_id", user.id);

    if (status === "archived") storiesQuery = storiesQuery.not("archived_at", "is", null);
    else {
      storiesQuery = storiesQuery.is("archived_at", null);
      if (status === "draft") storiesQuery = storiesQuery.eq("is_preview_draft", true).eq("is_public", false);
      if (status === "published") storiesQuery = storiesQuery.eq("is_public", true).eq("is_preview_draft", false);
      if (status === "private") storiesQuery = storiesQuery.eq("is_public", false).eq("is_preview_draft", false);
      if (status === "review") storiesQuery = storiesQuery.eq("is_preview_draft", true).eq("is_public", true);
    }
    if (category !== "all") storiesQuery = storiesQuery.eq("category", category);
    if (q) {
      const normalized = q.toLocaleLowerCase("es-AR");
      const categoryAliases: Record<string, string> = {
        persona: "person", personas: "person", mascota: "pet", mascotas: "pet",
        "figura historica": "historical", "figura histórica": "historical",
        "figuras historicas": "historical", "figuras históricas": "historical"
      };
      const purposeAliases: Record<string, string[]> = {
        homenaje: ["memorial", "tribute"],
        homenajes: ["memorial", "tribute"],
        "historia personal": ["personal_story"],
        "perfil de mascota": ["pet_profile"],
        "album familiar": ["family_album"],
        "álbum familiar": ["family_album"],
        "celebracion": ["celebration"],
        "celebración": ["celebration"],
        legado: ["legacy"]
      };
      const dateFilters: string[] = [];
      const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q);
      if (dateMatch) {
        const exactDate = new Date(q + "T00:00:00.000Z");
        if (!Number.isNaN(exactDate.getTime()) && exactDate.toISOString().slice(0, 10) === q) {
          const nextDate = new Date(exactDate.getTime() + 86400000);
          dateFilters.push(
            "birth_date.eq." + q,
            "death_date.eq." + q,
            "and(created_at.gte." + exactDate.toISOString() + ",created_at.lt." + nextDate.toISOString() + ")"
          );
        }
      }
      const filters = [
        "full_name.ilike.%" + q + "%",
        "slug.ilike.%" + q + "%",
        "epitaph.ilike.%" + q + "%",
        "story_purpose.ilike.%" + q + "%",
        "category.ilike.%" + q + "%",
        ...(categoryAliases[normalized] ? ["category.eq." + categoryAliases[normalized]] : []),
        ...(purposeAliases[normalized] ?? []).map(purpose => "story_purpose.eq." + purpose),
        ...(UUID_PATTERN.test(q) ? ["id.eq." + q] : []),
        ...dateFilters
      ];
      storiesQuery = storiesQuery.or(filters.join(","));
    }

    if (sort === "name") storiesQuery = storiesQuery.order("full_name", { ascending: true }).order("id", { ascending: true });
    else {
      const ascending = sort === "oldest";
      storiesQuery = storiesQuery.order("created_at", { ascending }).order("id", { ascending });
    }

    const [{ data, error, count }, { count: reviewCount, error: reviewCountError }] = await Promise.all([
      storiesQuery.range(offset, offset + PAGE_SIZE),
      supabase.from("memorials").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).is("archived_at", null)
        .eq("is_preview_draft", true).eq("is_public", true)
    ]);
    if (error || !data) return NextResponse.json({ error: "No se pudo cargar la biblioteca." }, { status: 503, headers });
    if (reviewCountError) return NextResponse.json({ error: "No se pudo verificar el estado de revisión de la biblioteca." }, { status: 503, headers });

    const hasMore = count !== null ? offset + Math.min(data.length, PAGE_SIZE) < count : data.length > PAGE_SIZE;
    const stories = data.slice(0, PAGE_SIZE);
    const orderIds = Array.from(new Set(stories.map(story => story.order_id).filter((id): id is string => Boolean(id))));
    const { data: orders, error: ordersError } = orderIds.length
      ? await supabase.from("orders")
        .select("id,status,paid_at,mp_payment_id,mp_provider_status,plans(slug)")
        .eq("user_id", user.id)
        .in("id", orderIds)
      : { data: [], error: null };
    if (ordersError || !orders) return NextResponse.json({ error: "No se pudo verificar la elegibilidad de las historias." }, { status: 503, headers });

    const isVerifiedPaid = (order: typeof orders[number]) =>
      ["paid", "queued_render", "ready_to_print", "printed", "shipped"].includes(order.status)
      && Boolean(order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved");
    const verifiedPaidOrderIds = orders.filter(isVerifiedPaid).map(order => order.id);
    const capsuleEligibleOrderIds = orders.filter(order => {
      const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
      return isVerifiedPaid(order) && plan?.slug === "legado";
    }).map(order => order.id);

    return NextResponse.json({
      stories, verifiedPaidOrderIds, capsuleEligibleOrderIds,
      reviewCount: reviewCount ?? null,
      page: {
        offset, limit: PAGE_SIZE, totalCount: count ?? null, hasMore,
        nextOffset: hasMore ? offset + stories.length : null
      }
    }, { headers });
  } catch {
    return NextResponse.json({ error: "La biblioteca no está disponible." }, { status: 503, headers });
  }
}
