import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  { question: "O que é o selo Fundador?", answer: "É o preço de lançamento do Standard para a primeira leva. O acesso ao catálogo é o mesmo do Standard." },
  { question: "O que posso assistir de graça?", answer: "O Free inclui cortes, podcasts, vlogs, trailers e a primeira lição. As masterclasses completas ficam na área paga. Todos assistem sem anúncios." },
  { question: "Como funciona a cobrança?", answer: import.meta.env.MODE === "preview" ? "O anual dá acesso por 12 meses pelo preço de 10 mensalidades, em parcela única. O mensal não exige fidelidade." : "O plano anual pode ser parcelado. O mensal tem preço maior e não exige fidelidade." },
  { question: "Como funcionam os Points?", answer: "O fundo recebe 25% da receita líquida de assinaturas e prioriza indicações convertidas, missões e prêmios. A cada 100 Points liberados, R$ 1. O saque via Pix exige identidade verificada e saldo mínimo de R$ 10." },
  { question: "O que a Classy faz no meu estudo?", answer: "A Classy conversa com você sobre os temas que está explorando, ajuda a organizar ideias e sugere caminhos para aprofundar o aprendizado. Os limites de estudos e mensagens dependem do plano escolhido." },
];

export function PlansFAQ() {
  return <section className="plans-faq" aria-labelledby="plans-faq-title"><div className="plans-container plans-faq__grid"><div className="plans-section-heading"><span className="plans-eyebrow">AINDA TEM DÚVIDAS?</span><h2 id="plans-faq-title">Tudo o que você precisa saber.</h2><p>Escolha com tranquilidade.</p></div><div><Accordion type="single" collapsible>{faqs.map((faq, idx) => <AccordionItem key={faq.question} value={`item-${idx}`} className="plans-faq__item"><AccordionTrigger className="plans-faq__question">{faq.question}</AccordionTrigger><AccordionContent className="plans-faq__answer">{faq.answer}</AccordionContent></AccordionItem>)}</Accordion><p className="plans-faq__support">Precisa de ajuda? <a href="/conta">Fale com o suporte <span aria-hidden="true">↗</span></a></p></div></div></section>;
}
