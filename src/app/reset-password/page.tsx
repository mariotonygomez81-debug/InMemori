import { AuthExperienceShell } from "@/components/auth/AuthExperienceShell";
import { PasswordRecoveryForm } from "@/components/auth/PasswordRecoveryForm";

export default function ResetPasswordPage() {
  return <AuthExperienceShell><PasswordRecoveryForm mode="update" /></AuthExperienceShell>;
}
