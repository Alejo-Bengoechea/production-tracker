"use client";

import { UserAvatar } from "@/components/shared/user-avatar";
import type { Person, User } from "@/db/schema";
import type { TechnicalRole } from "@/lib/domain/production-roles";
import { OptionPicker } from "./pickers";

type Account = Pick<User, "id" | "name" | "color" | "active" | "kind" | "photoVersion">;
type External = Pick<Person, "id" | "name" | "color" | "active" | "category">;

export function ProductionAssigneePicker({ role, userId, personId, users, people, disabled, onChange }: {
  role: TechnicalRole; userId?: string | null; personId?: string | null; users: Account[]; people: External[];
  disabled: boolean; onChange: (assignment: { userId: string | null; personId: string | null }) => void;
}) {
  const options = [
    ...users.filter((user) => user.kind === "account" && (user.active || user.id === userId)).map((user) => ({
      value: `user:${user.id}`, label: user.name, hint: "Netex", icon: <UserAvatar user={user} size="sm" />,
    })),
    ...people.filter((person) => (person.category === role && person.active) || person.id === personId).map((person) => ({
      value: `person:${person.id}`, label: person.name, hint: "Persona asignable", icon: <UserAvatar user={person} size="sm" />,
    })),
  ];
  return <OptionPicker value={personId ? `person:${personId}` : userId ? `user:${userId}` : null}
    options={options} label={role} allowEmpty="Sin asignar" placeholder="Sin asignar" disabled={disabled} className="w-full"
    onChange={(value) => onChange({
      userId: value?.startsWith("user:") ? value.slice(5) : null,
      personId: value?.startsWith("person:") ? value.slice(7) : null,
    })} />;
}
