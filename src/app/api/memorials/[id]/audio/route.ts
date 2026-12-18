import { productionHandlers } from "./handlers";

export const runtime = "nodejs";
export const maxDuration = 300;

type Context = { params: { id: string } };

export async function GET(request: Request, context: Context) {
  return productionHandlers.GET(request, context);
}

export async function POST(request: Request, context: Context) {
  return productionHandlers.POST(request, context);
}

export async function DELETE(request: Request, context: Context) {
  return productionHandlers.DELETE(request, context);
}
