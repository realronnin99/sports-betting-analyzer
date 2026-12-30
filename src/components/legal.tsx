import { PageHeader } from "./ui";

export function LegalPage({ title, updated, intro, children }: { title: string; updated: string; intro: string; children: React.ReactNode }) {
  const email = process.env.CONTACT_EMAIL;
  return (
    <article className="max-w-2xl">
      <PageHeader title={title}>{intro}</PageHeader>
      <p className="text-sm text-muted">Last updated {updated}</p>
      {children}
      {email ? <LegalBlock title="Contact"><p>Questions, or want something removed? Email <a href={`mailto:${email}`} className="break-words text-ink underline underline-offset-2">{email}</a>.</p></LegalBlock> : null}
    </article>
  );
}

export function LegalBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <div className="grid gap-3 text-sm leading-relaxed text-muted [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink [&_ul]:grid [&_ul]:gap-1.5">{children}</div>
    </section>
  );
}
