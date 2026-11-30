import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPhotos } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";

/** Sirve la foto de perfil. La URL lleva ?v=<versión>, por lo que puede cachearse sin riesgo. */
export async function GET(_req: Request, ctx: RouteContext<"/api/avatar/[id]">) {
  await getCurrentUser();
  const { id } = await ctx.params;
  const [row] = await db.select().from(userPhotos).where(eq(userPhotos.userId, id));
  const match = row?.data.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!match) return new Response(null, { status: 404 });
  return new Response(Buffer.from(match[2], "base64"), {
    headers: {
      "Content-Type": match[1],
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
