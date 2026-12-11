import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";

const searchSchema = z.object({
  action: z.enum(["deposit", "withdraw"]).optional(),
});

export const Route = createFileRoute("/_authenticated/dashboard/wallet")({
  validateSearch: searchSchema,
  component: WalletShortcut,
});

function WalletShortcut() {
  const { action } = Route.useSearch();
  const navigate = useNavigate();

  useEffect(() => {
    if (action === "deposit") {
      navigate({ to: "/dashboard/deposit", replace: true });
    } else if (action === "withdraw") {
      navigate({ to: "/dashboard/withdraw", replace: true });
    } else {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [action, navigate]);

  return <p className="text-sm text-muted-foreground">Opening wallet…</p>;
}
