import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  { question: "Quantos dispositivos posso usar?", answer: "Standard e Fundador permitem 1 dispositivo, Pro permite 2 e Premium permite 4. Cada perfil de navegador conta como um dispositivo. Remova um dispositivo em Planos para liberar uma vaga." },
  { question: "Como assistir offline?", answer: "No Premium, baixe vídeos compatíveis pela página da aula. Abra Meus downloads no mesmo navegador. O acesso offline dura até 24 horas, limitado ao vencimento da assinatura. Conecte-se novamente para renovar." },
  { question: "Quanto custa cada plano?", answer: "Standard Fundador custa R$ 9,90 por mês ou R$ 99,00 por ano. Pro custa R$ 19,90 por mês ou R$ 199,00 por ano. Premium custa R$ 39,90 por mês ou R$ 399,00 por ano." },
  { question: "O que é o selo Fundador?", answer: "A estrela de Fundador aparece no perfil de quem assina a oferta de lançamento do Standard. Ela continua ao trocar de plano e sai ao cancelar a assinatura." },
  { question: "O que posso assistir de graça?", answer: "O Free inclui cortes, podcasts, vlogs, trailers e a primeira lição. As masterclasses completas ficam na área paga. Todos assistem sem anúncios." },
  { question: "Como funciona a cobrança?", answer: ["preview", "production"].includes(import.meta.env.MODE) ? "O anual dá 2 meses grátis e 12 meses de acesso. Pague à vista no Pix ou em até 10x no cartão. O mensal é recorrente no cartão ou no Pix Automático, sem fidelidade." : "O anual dá 2 meses grátis. Você paga 10 mensalidades em parcela única e tem 12 meses de acesso. O mensal não exige fidelidade." },
  { question: "Como funcionam os Points?", answer: "O fundo recebe 25% da receita líquida de assinaturas e prioriza indicações convertidas, missões e prêmios. A cada 100 Points liberados, R$ 1. O saque via Pix exige identidade verificada e saldo mínimo de R$ 10." },
  { question: "O que a Classy faz no meu estudo?", answer: "A Classy conversa com você sobre os temas que está explorando, ajuda a organizar ideias e sugere caminhos para aprofundar o aprendizado. Os limites de estudos e mensagens dependem do plano escolhido." },
];

export function PlansFAQ() {
  return <section className="plans-faq" aria-labelledby="plans-faq-title"><div className="plans-container plans-faq__grid"><div className="plans-section-heading"><span className="plans-eyebrow">AINDA TEM DÚVIDAS?</span><h2 id="plans-faq-title">Tudo o que você precisa saber.</h2><p>Escolha com tranquilidade.</p></div><div><Accordion type="single" collapsible>{faqs.map((faq, idx) => <AccordionItem key={faq.question} value={`item-${idx}`} className="plans-faq__item"><AccordionTrigger className="plans-faq__question">{faq.question}</AccordionTrigger><AccordionContent className="plans-faq__answer">{faq.answer}</AccordionContent></AccordionItem>)}</Accordion><p className="plans-faq__support">Precisa de ajuda? <a href="/conta">Fale com o suporte <span aria-hidden="true">↗</span></a></p></div></div></section>;
}
