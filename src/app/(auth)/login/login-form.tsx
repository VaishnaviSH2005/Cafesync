"use client";

import { Loader2, Lock, UserRound } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { loginAction, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [show, setShow] = useState(false);

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <div>
        <Label htmlFor="identifier">Email or phone</Label>
        <div className="relative">
        <UserRound aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
        <Input
          className="h-12 pl-10"
          id="identifier"
          name="identifier"
          autoComplete="username"
          inputMode="email"
          defaultValue={state.identifier}
          placeholder="owner@yourcafe.in or 98xxxxxx10"
          aria-invalid={!!state.error}
          required
        />
        </div>
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Lock aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
          <Input id="password" name="password" type={show ? "text" : "password"} className="h-12 pr-16 pl-10" autoComplete="current-password" aria-invalid={!!state.error} required />
          <button type="button" onClick={() => setShow(!show)} aria-pressed={show} className="absolute inset-y-0 right-0 rounded-lg px-3.5 text-sm font-semibold text-primary">{show ? "Hide" : "Show"}</button>
        </div>
        <p className="mt-1.5 text-[13px] text-muted-foreground">Staff who forgot it can ask the café owner.</p>
      </div>
      {state.error && (
        <p role="alert" className="rounded-lg bg-cherry-50 px-3.5 py-2.5 text-sm font-medium text-cherry-800">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
