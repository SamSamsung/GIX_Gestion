import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva("flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0", {
  variants: {
    variant: {
      info: "border-slate-200 bg-slate-50/90 text-slate-700",
      succes: "border-emerald-200/80 bg-emerald-50/80 text-emerald-900",
      attention: "border-amber-200/80 bg-amber-50/80 text-amber-950",
      erreur: "border-rose-200/80 bg-rose-50/80 text-rose-900",
    },
  },
  defaultVariants: { variant: "info" },
});

function Alert({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div role={variant === "erreur" ? "alert" : "status"} className={cn(alertVariants({ variant }), className)} {...props} />;
}

export { Alert };
