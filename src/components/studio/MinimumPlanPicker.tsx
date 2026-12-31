import { useId } from "react";
import { Check } from "lucide-react";
import { PlanCrown } from "@/components/plans/PlanCrown";
import { officialPlans } from "@/config/officialPlans";
import type { StandalonePublicationDraft } from "@/lib/studio/publication";

type Tier = StandalonePublicationDraft["minimumTier"];

export function MinimumPlanPicker({ value, onChange }: {
  value: Tier;
  onChange: (tier: Tier) => void;
}) {
  const name = useId();
  return (
    <fieldset className="studio-minimum-tier">
      <legend>Plano mínimo</legend>
      <div className="studio-tier-options">
        {officialPlans.map(({ id, title }) => (
          <label key={id} data-tier={id}>
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={id}
              checked={id === (value === "fundador" ? "standard" : value ?? "standard")}
              onChange={() => onChange(id)}
            />
            <span className="studio-tier-crown"><PlanCrown plan={id} size={18} /></span>
            {title}
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
