import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { PasswordTool } from "@/components/tools/PasswordTool";

export const metadata: Metadata = {
  alternates: { canonical: "/generate/password/" },
  title: "Passwords and Tokens",
  description:
    "Generate random passwords, EFF wordlist passphrases, and API tokens, and estimate the entropy of anything you paste.",
};

export default function PasswordPage() {
  return (
    <ToolShell
      title="Passwords and Tokens"
      description="Makes random passwords, passphrases and API tokens, and estimates how strong your own password is."
      route="/generate/password"
      remember={false}
    >
      <PasswordTool />
    </ToolShell>
  );
}
