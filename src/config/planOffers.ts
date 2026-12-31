export type PaidPlan = "pro" | "premium";

export const PLAN_OFFERS = {
  standard: {
    title: "Standard",
    price: "9,90",
    description: "Acesso às masterclasses Standard.",
    intro: "Para começar a aprender na Classfy.",
    features: ["Acesso em 1 dispositivo", "Vídeos sem anúncios", "Masterclasses Standard"],
    label: "STANDARD",
  },
  pro: {
    title: "Pro",
    price: "19,90",
    description: "Mais liberdade para assistir e estudar.",
    intro: "Para quem já encontrou o que gosta e quer ir além.",
    features: ["Acesso em 2 dispositivos", "Vídeos sem anúncios", "Até 50 estudos com a Classy", "30 mensagens por estudo", "Suporte prioritário"],
    label: "MAIS LIBERDADE",
  },
  premium: {
    title: "Premium",
    price: "39,90",
    description: "O seu jeito mais completo de aprender.",
    intro: "Para quem quer explorar sem limites.",
    features: ["Acesso em 4 dispositivos", "Download para assistir offline", "Tudo do plano Pro", "Estudos e mensagens ilimitados", "Cursos completos com certificado", "Acesso antecipado a novidades"],
    label: "EXPERIÊNCIA COMPLETA",
  },
} as const;
