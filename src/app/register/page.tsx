import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { platformSettings } from "@/server/platform/operations";
import { getPrincipal } from "@/server/auth/guard";
import { homeFor } from "@/server/auth/page-guard";
import { RegisterWizard } from "./wizard";

export const metadata: Metadata = { title: "Register your café" };

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const principal = await getPrincipal();
  if (principal) redirect(homeFor(principal));
  const platform = await platformSettings();
  if (!platform.signupsOpen) return (
    <main className="mx-auto max-w-lg px-6 py-24 text-center">
      <h1 className="font-serif text-3xl font-semibold">Registration is closed</h1>
      <p className="mt-3 text-muted-foreground">{platform.signupsClosedMessage || "We aren't taking new cafés just now. Please check back later."}</p>
      <Link href="/" className="mt-6 inline-block font-semibold text-primary hover:underline">Back to home</Link>
    </main>
  );
  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,var(--cream-50),var(--background)_60%)]">
      <RegisterWizard />
    </main>
  );
}
