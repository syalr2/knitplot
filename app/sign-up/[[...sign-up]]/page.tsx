import { redirect } from "next/navigation";
import { accountsConfigured } from "@/lib/auth-config";
import { AttributedSignUp } from "@/components/attributed-sign-up";
import { AuthShell } from "@/components/auth-shell";
import { clerkAuthAppearance } from "@/lib/clerk-appearance";

export default function SignUpPage() {
  if (!accountsConfigured()) redirect("/");
  return (
    <AuthShell mode="sign-up">
      <AttributedSignUp
        appearance={clerkAuthAppearance}
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        forceRedirectUrl="/"
      />
    </AuthShell>
  );
}
