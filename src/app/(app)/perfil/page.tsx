import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ProfileForm } from "@/components/profile/profile-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/server/auth";
import { getLookups } from "@/server/queries/lookups";

export const metadata: Metadata = { title: "Perfil" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Perfil" icon={UserRound} />
      <PageBody>
        <Suspense fallback={<div className="mx-auto grid max-w-2xl gap-4 p-6"><Skeleton className="h-32" /><Skeleton className="h-80" /></div>}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Content() {
  const [user, lookups] = await Promise.all([getCurrentUser(), getLookups()]);
  const role = lookups.userRoles.find((r) => r.id === user.userRoleId);
  return (
    <ProfileForm
      readOnly={user.readOnly}
      // La clave reinicia el formulario cuando cambia el usuario activo o se guardan cambios.
      key={`${user.id}:${user.photoVersion}:${user.name}:${user.email}:${user.color}`}
      user={{
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        color: user.color,
        photoVersion: user.photoVersion,
        access: user.access,
        productionRole: role?.name ?? null,
      }}
    />
  );
}
