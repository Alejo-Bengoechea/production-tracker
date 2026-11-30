import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="grid h-full min-h-0 place-items-center overflow-auto bg-subtle p-4">
      <section className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-xs">
        <h1 className="mb-4 text-lg font-semibold">Iniciar sesión en LearnOps</h1>
        <LoginForm />
      </section>
    </main>
  );
}
