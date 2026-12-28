import { Crown, type LucideProps } from "lucide-react";

const PLAN_CROWN_COLORS: Record<"pro" | "premium", string> = {
  pro: "#e5aa25",
  premium: "var(--brand-red)",
};

type PlanCrownProps = Omit<LucideProps, "color"> & { plan: string };

export function PlanCrown({ plan, style, ...props }: PlanCrownProps) {
  if (plan === "free") return null;
  const standard = plan === "standard" || plan === "fundador";
  const color = standard ? "var(--standard-crown, #18191d)" : plan === "premium" ? PLAN_CROWN_COLORS.premium : PLAN_CROWN_COLORS.pro;
  return (
    <Crown
      aria-hidden="true"
      fill="currentColor"
      strokeWidth={1.8}
      {...props}
      style={{ ...style, color }}
    />
  );
}

export function FounderBadge() {
  return <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold leading-4 text-amber-600 dark:text-amber-300">Fundador</span>;
}
