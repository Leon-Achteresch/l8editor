import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSignInForm } from "./hooks/use-sign-in-form";

export function NativeSignIn() {
  const form = useSignInForm();
  return <section className="auth-state native-sign-in" aria-labelledby="sign-in-title">
    <h2 id="sign-in-title">{form.challenge ? "E-Mail bestätigen" : "Anmelden"}</h2>
    <form onSubmit={(event) => void form.submit(event)}>
      {form.challenge ? <>
        <p role="status">Code gesendet an {form.challenge.email}</p>
        {form.challenge.phrase && <p>Vergleiche diese Wörter mit der E-Mail: <strong>{form.challenge.phrase}</strong></p>}
        <label htmlFor="auth-code">E-Mail-Code</label>
        <Input key="code" id="auth-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={form.pending} autoFocus />
      </> : <>
        <label htmlFor="auth-email">E-Mail</label>
        <Input key="email" id="auth-email" name="email" type="email" autoComplete="email" value={form.email} onChange={(event) => form.setEmail(event.target.value)} required disabled={form.pending} />
        <p>Du erhältst einen Code zum Anmelden. Neue Konten werden automatisch erstellt.</p>
      </>}
      {form.error && <p role="alert">{form.error}</p>}
      <Button type="submit" variant="default" disabled={form.pending}>{form.pending ? "Bitte warten …" : form.challenge ? "Anmelden" : "Code senden"}</Button>
    </form>
    {form.sessionError && <Button variant="secondary" size="sm" disabled={form.pending} onClick={() => void form.retrySession()}>Erneut versuchen</Button>}
    {form.challenge && <Button variant="ghost" size="sm" disabled={form.pending} onClick={form.restart}>Neuen Code anfordern</Button>}
  </section>;
}
