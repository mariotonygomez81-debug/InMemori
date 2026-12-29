export type OrderFilter = "all" | "pending" | "confirmed" | "processing" | "shipped";
export type OrderFilterSelection = { status: OrderFilter; query: string };
export function shouldRequestOrderFilter(current: OrderFilterSelection, next: OrderFilterSelection, loading: boolean, retry = false): boolean {
  return !loading && (retry || next.status !== current.status || next.query !== current.query);
}
