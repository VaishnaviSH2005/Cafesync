import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { LoginForm } from "./login-form";
import { OrderStory } from "./order-story";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : "/";

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      {/* The product, shown rather than described */}
      <section className="relative hidden flex-col justify-between gap-8 overflow-hidden bg-cherry-800 p-12 text-cream-100 lg:flex xl:px-20">
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse 70% 55% at 30% 62%, rgb(176 42 68 / 0.75), transparent 70%)" }} />
        <Brand light className="relative" />
        <div className="relative">
          <h2 className="max-w-lg font-serif text-4xl leading-[1.1] font-medium text-balance xl:text-5xl">From the table to the till.</h2>
          <p className="mt-3 mb-9 max-w-md text-[15px] leading-relaxed text-cream-200/90">QR ordering, a live kitchen screen and billing for cafés and restaurants.</p>
          <OrderStory />
        </div>
        <p className="relative text-sm text-cream-300/80">Made in Davangere ☕</p>
      </section>

      {/* Form */}
      <section className="flex flex-col px-5 py-8 sm:px-14">
        <div className="m-auto w-full max-w-sm py-4">
          <Brand className="mb-8 lg:hidden" />
          <h1 className="font-serif text-4xl font-semibold text-ink-900">Welcome back</h1>
          <p className="mt-2 mb-8 text-[15px] text-muted-foreground">Sign in to manage your café.</p>
          <LoginForm next={nextPath} />
          <p className="mt-8 text-center text-sm text-muted-foreground">
            New to CafeSync?{" "}
            <Link href="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
              Register your café
            </Link>
          </p>
        </div>
        <p className="flex justify-center gap-6 text-sm text-muted-foreground">
          <Link href="/privacy" className="tap inline-flex items-center justify-center hover:text-primary">Privacy</Link>
          <Link href="/terms" className="tap inline-flex items-center justify-center hover:text-primary">Terms</Link>
        </p>
      </section>
    </main>
  );
}
