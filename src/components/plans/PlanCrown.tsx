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

export function FounderStar({ size = 18, decorative = false }: { size?: number; decorative?: boolean }) {
  return <img src="/brand/selo-fundador-classfy.svg" width={size} height={size}
    className="inline-block shrink-0 align-middle" alt={decorative ? "" : "Membro Fundador Classfy"}
    title={decorative ? undefined : "Membro Fundador Classfy"} />;
}

export function FounderBadge() {
  return <span className="inline-flex items-center gap-1 rounded-full border border-[#e6d19f] bg-[#fdf6e4] px-2 py-0.5 text-xs font-medium leading-4 text-[#825d10]">
    <FounderStar size={16} decorative /> Fundador
  </span>;
}
