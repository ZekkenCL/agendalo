"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";

export function Navbar() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    router.push("/");
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-bold text-brand-600">
          Agendalo
        </Link>
        {!loading && (
          <div className="flex items-center gap-3 text-sm">
            {user ? (
              <>
                {user.role === "OWNER" ? (
                  <Link href="/panel" className="hover:text-brand-600">
                    Mi negocio
                  </Link>
                ) : (
                  <Link href="/mis-reservas" className="hover:text-brand-600">
                    Mis reservas
                  </Link>
                )}
                <span className="hidden text-slate-500 sm:inline">Hola, {user.name.split(" ")[0]}</span>
                <button onClick={handleLogout} className="btn-secondary py-1.5">
                  Salir
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="hover:text-brand-600">
                  Ingresar
                </Link>
                <Link href="/registro" className="btn py-1.5">
                  Crear cuenta
                </Link>
              </>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
