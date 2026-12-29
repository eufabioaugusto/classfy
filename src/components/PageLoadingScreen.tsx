import "@/styles/page-loading.css";

type Props = {
  label?: string;
  live?: boolean;
};

/** One visual language for route chunks and full-page data waits. */
export function PageLoadingScreen({ label = "Carregando", live = false }: Props) {
  return <main className="classfy-page-loading" data-live={live} role="status" aria-label={label}>
    <span className="classfy-page-loading__progress" aria-hidden="true" />
    <div className="classfy-page-loading__center">
      <span className="classfy-wordmark classfy-page-loading__brand">
        <svg viewBox="0 0 1200 900" width="40" height="30" aria-hidden="true">
          <rect width="1200" height="900" rx="278" fill="#F24B62" />
          <path className="classfy-page-loading__smile" fill="#fff"
            d="M 286 382 C 309 372 334 389 395 431 C 540 532 648 566 910 486 C 930 479 934 490 918 504 C 795 617 608 723 441 720 C 284 716 225 648 207 555 C 191 469 219 401 265 385 C 274 382 280 380 286 382 Z" />
        </svg>
        Classfy
      </span>
      {live && <span className="classfy-page-loading__context">Live</span>}
      <p>{label}</p>
    </div>
  </main>;
}
