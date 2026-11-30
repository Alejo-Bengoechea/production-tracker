"use client";

import { Trash2 } from "lucide-react";
import { useDeleteConfirmation } from "@/components/shared/delete-confirmation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatTimestamp, timeAgo } from "@/lib/domain/dates";
import { addCommentAction, deleteCommentAction } from "@/server/actions/resources";
import type { ResourceDetail } from "@/server/queries/resources";

export function Comments({
  resourceId,
  comments,
  users,
  currentUser,
  canEdit,
}: {
  resourceId: string;
  comments: ResourceDetail["comments"];
  users: { id: string; name: string; color: string }[];
  currentUser: { id: string; name: string; color: string; isAdmin: boolean };
  canEdit: boolean;
}) {
  const confirmDelete = useDeleteConfirmation();
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();
  const byId = new Map(users.map((u) => [u.id, u]));

  function submit() {
    if (!body.trim()) return;
    startTransition(async () => {
      const res = await addCommentAction(resourceId, body);
      if (!res.ok) return void toast.error(res.error);
      setBody("");
    });
  }

  return (
    <div className="grid gap-4">
      {comments.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay comentarios.</p>}
      <ul className="grid gap-4">
        {comments.map((c) => {
          const author = c.userId ? byId.get(c.userId) : undefined;
          const canDelete = canEdit && (c.userId === currentUser.id || currentUser.isAdmin);
          return (
            <li key={c.id} className="group flex gap-3">
              <UserAvatar user={author} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-[13px] font-medium">{author?.name ?? "Usuario eliminado"}</span>
                  <span className="text-xs text-muted-foreground" title={formatTimestamp(c.createdAt)} suppressHydrationWarning>
                    {timeAgo(c.createdAt)}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      aria-label="Eliminar comentario"
                      className="invisible ml-auto text-muted-foreground hover:text-danger group-hover:visible"
                      onClick={() => confirmDelete("¿Eliminar el comentario?", () => startTransition(async () => {
                          const res = await deleteCommentAction(c.id);
                          if (!res.ok) toast.error(res.error);
                        }))}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">{c.body}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {canEdit && (
        <div className="flex gap-3">
          <UserAvatar user={currentUser} size="md" />
          <div className="flex-1 rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring/40">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
              }}
              placeholder="Escribe un comentario, feedback del cliente o nota de revisión…"
              rows={2}
              className="min-h-16 resize-none border-0 shadow-none focus-visible:ring-0"
            />
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="text-[11px] text-muted-foreground">Ctrl + Enter para enviar</span>
              <Button size="sm" onClick={submit} disabled={pending || !body.trim()}>
                Comentar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
