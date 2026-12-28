import { Check, Minus } from "lucide-react";
import { formatBRL, founderOffer, officialPlans } from "@/config/officialPlans";

const columns = [{ title: "Free", annual: 0 }, ...officialPlans];
const features = [
  { title: "Vídeos sem anúncios", minimum: 0 },
  { title: "Cortes, trailers, vlogs e podcasts", minimum: 0 },
  { title: "Primeira lição", minimum: 0 },
  ...officialPlans.map((plan, index) => ({ title: "Masterclasses " + plan.title, minimum: index + 1 })),
];

export function PlansComparison() {
  return (
    <section className="plans-compare" aria-labelledby="plans-compare-title">
      <div className="plans-container">
        <div className="plans-section-heading">
          <span className="plans-eyebrow">TODOS OS DETALHES</span>
          <h2 id="plans-compare-title">Compare com clareza.</h2>
          <p>Veja o que acompanha cada escolha.</p>
        </div>
        <div className="plans-compare__scroll" tabIndex={0} role="region" aria-label="Comparação dos planos">
          <table>
            <thead><tr>
              <th scope="col">Benefícios</th>
              {columns.map(plan => <th key={plan.title} scope="col">
                {plan.title}{plan.annual > 0 && <small>{formatBRL(plan.annual)}/ano</small>}
                {plan.title === "Standard" && <small>Fundador · {formatBRL(founderOffer.annual)}/ano</small>}
              </th>)}
            </tr></thead>
            <tbody>{features.map(feature =>
              <tr key={feature.title}>
                <th scope="row">{feature.title}</th>
                {columns.map((plan, index) => <td key={plan.title}>
                  {index >= feature.minimum
                    ? <Check size={17} strokeWidth={2.5} className="plans-compare__check" aria-label="Incluído" />
                    : <Minus size={15} className="plans-compare__minus" aria-label="Não incluído" />}
                </td>)}
              </tr>
            )}</tbody>
            <tfoot><tr><td /><td>Seu ponto de partida</td>
              {officialPlans.map(plan => <td key={plan.id}>
                <button type="button" onClick={() => {
                  const choice = document.getElementById("choose-" + plan.id);
                  choice?.focus({ preventScroll: true });
                  choice?.scrollIntoView({ block: "center", behavior: "smooth" });
                }}>Ver {plan.title}</button>
              </td>)}
            </tr></tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}
