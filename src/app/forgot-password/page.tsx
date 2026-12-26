import { AuthExperienceShell } from "@/components/auth/AuthExperienceShell";
import { PasswordRecoveryForm } from "@/components/auth/PasswordRecoveryForm";

export default function ForgotPasswordPage() {
  return <AuthExperienceShell><PasswordRecoveryForm mode="request" /></AuthExperienceShell>;
}
