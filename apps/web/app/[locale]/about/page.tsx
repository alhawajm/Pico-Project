import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Locale } from "@wathiqa/shared-types";
import { entityCategoryLabels } from "@wathiqa/i18n";
import { isLocale } from "../../../src/lib/locale";

type AboutContent = {
  metadataTitle: string;
  metadataDescription: string;
  kicker: string;
  title: string;
  lead: string;
  action: string;
  portraitAlt: string;
  introductionLabel: string;
  introductionTitle: string;
  introduction: readonly [string, string];
  frameworkLabel: string;
  frameworkTitle: string;
  frameworkBody: string;
  principlesLabel: string;
  principlesTitle: string;
  principles: readonly { number: string; title: string; body: string }[];
  collectionsLabel: string;
  collectionsTitle: string;
  collectionsLead: string;
  collections: readonly { title: string; body: string; image: string }[];
  processLabel: string;
  processTitle: string;
  process: readonly { number: string; title: string; body: string }[];
  closing: string;
  closingAction: string;
};

const aboutContent: Record<Locale, AboutContent> = {
  ar: {
    metadataTitle: "عن توثيق الصمود الوطني",
    metadataDescription: "تعرّف على رسالة الأرشيف الوطني في حفظ وثائق الولاء وصون الذاكرة الوطنية لمملكة البحرين.",
    kicker: "سجل حي لذاكرة البحرين",
    title: "توثيق الصمود الوطني",
    lead: "أرشيف وطني دائم يحفظ الوثائق والصور واللحظات الموثقة التي عبّر من خلالها الأفراد والعائلات والمؤسسات عن الولاء والتكاتف والانتماء.",
    action: "استكشف الأرشيف",
    portraitAlt: "حضرة صاحب الجلالة الملك حمد بن عيسى آل خليفة ملك مملكة البحرين",
    introductionLabel: "الذاكرة الوطنية",
    introductionTitle: "ذاكرة تُصان بغاية",
    introduction: [
      "شهد عام 2026 تقديم وثائق الولاء والتأييد من مؤسسات وهيئات ومكوّنات مجتمعية في مختلف أنحاء المملكة. ولم تكن كل وثيقة أو مراسم توقيع حدثاً منفرداً، بل صفحة من سجل أوسع يجسّد وحدة المجتمع البحريني وتماسكه.",
      "تجمع هذه المنصة تلك الشواهد في أرشيف رقمي ثنائي اللغة، لتبقى الوثائق والصور والتسجيلات محفوظة في سياقها، قابلة للبحث، ومتاحة للجمهور ولتجربة المتحف عبر الأجيال."
    ],
    frameworkLabel: "الإطار الملكي",
    frameworkTitle: "تكليف مؤسسي لحفظ الذاكرة الوطنية",
    frameworkBody: "أنشأ الأمر الملكي رقم (20) لسنة 2026 لجنة توثيق الصمود الوطني، لتسجيل الأحداث والمواقف الوطنية والمسؤولية المؤسسية والتضامن المجتمعي بمنهج متكامل. ويترجم هذا الأرشيف تلك الرسالة إلى مرجع وطني موثوق يخدم الأجيال المقبلة ومجالات التعليم والإعلام والبحث.",
    principlesLabel: "مبادئ الأرشيف",
    principlesTitle: "حفظ يليق بقيمة الشاهد",
    principles: [
      { number: "01", title: "الأصالة", body: "حفظ كل مادة بهويتها وسياقها وبيانات مصدرها، مع مراجعة واضحة قبل النشر." },
      { number: "02", title: "الاستمرارية", body: "بناء سجل رقمي طويل الأمد يصون الذاكرة ويجعلها حاضرة للأجيال والباحثين." },
      { number: "03", title: "الإتاحة", body: "تجربة عربية وإنجليزية تمكّن الجمهور من الوصول إلى السجلات والصور والوثائق بسهولة." }
    ],
    collectionsLabel: "نطاق الأرشيف",
    collectionsTitle: "أربعة أصوات في سجل وطني واحد",
    collectionsLead: "يتشكل السجل من شواهد المجتمع بمختلف مكوّناته، وتُجمع في أربع فئات واضحة تسهّل البحث والاكتشاف.",
    collections: [
      { title: entityCategoryLabels.ar.INDIVIDUAL, body: "وثائق وصور تعبّر عن الموقف الشخصي والولاء والانتماء.", image: "/images/category-individual.png" },
      { title: entityCategoryLabels.ar.FAMILY, body: "سجلات عائلية جماعية توثّق وحدة البيت والمجلس والمجتمع.", image: "/images/category-family.png" },
      { title: entityCategoryLabels.ar.ORGANISATION, body: "مشاركات الجهات الأهلية والخاصة ومراسمها وموادها التوثيقية.", image: "/images/category-organisation.png" },
      { title: entityCategoryLabels.ar.MINISTRY, body: "الشواهد الرسمية التي تحفظ دور مؤسسات الدولة ومسؤوليتها الوطنية.", image: "/images/category-ministry.png" }
    ],
    processLabel: "رحلة الشاهد",
    processTitle: "من لحظة التوقيع إلى الذاكرة الدائمة",
    process: [
      { number: "01", title: "التوثيق", body: "استلام الوثائق والصور والتسجيلات وربطها بصاحب السجل." },
      { number: "02", title: "المراجعة", body: "التحقق من البيانات وجودة المواد وحفظ سياقها قبل اعتمادها." },
      { number: "03", title: "الإتاحة", body: "نشر السجل المعتمد في الموقع وتجربة المتحف ضمن أرشيف قابل للبحث." }
    ],
    closing: "حين تُحفظ الشواهد، تبقى وحدة الوطن حاضرة في ذاكرة أجياله.",
    closingAction: "ابدأ البحث"
  },
  en: {
    metadataTitle: "About Documenting National Resilience",
    metadataDescription: "Discover the national archive preserving Bahrain's loyalty documents and safeguarding the Kingdom's national memory.",
    kicker: "A living record of Bahrain",
    title: "Documenting National Resilience",
    lead: "A permanent national archive preserving the documents, photographs and recorded moments through which individuals, families and institutions expressed loyalty, solidarity and belonging.",
    action: "Explore the archive",
    portraitAlt: "His Majesty King Hamad bin Isa Al Khalifa, King of the Kingdom of Bahrain",
    introductionLabel: "National memory",
    introductionTitle: "Memory, preserved with purpose",
    introduction: [
      "In 2026, institutions, organisations and community groups across the Kingdom submitted documents of loyalty and support. Each document and signing ceremony became more than an isolated moment: it formed part of a wider record of Bahrain's unity and social cohesion.",
      "This platform brings those testimonies into a bilingual digital archive, keeping documents, photographs and recordings in context, searchable, and accessible to the public and the museum experience for generations to come."
    ],
    frameworkLabel: "Royal framework",
    frameworkTitle: "An institutional mandate to preserve national memory",
    frameworkBody: "Royal Order No. 20 of 2026 established the Committee for Documenting National Resilience to record defining events, national positions, institutional responsibility and social solidarity through an integrated methodology. This archive carries that mission into a trusted national reference for future generations, education, media and research.",
    principlesLabel: "Archive principles",
    principlesTitle: "Preservation worthy of every testimony",
    principles: [
      { number: "01", title: "Authenticity", body: "Every item retains its identity, context and source metadata, with a clear review before publication." },
      { number: "02", title: "Continuity", body: "A durable digital record keeps national memory present for future generations and researchers." },
      { number: "03", title: "Access", body: "An Arabic and English experience makes records, photographs and documents easy to discover." }
    ],
    collectionsLabel: "Archive scope",
    collectionsTitle: "Four voices, one national record",
    collectionsLead: "The record is formed from testimonies across society, organised into four clear constituencies for purposeful search and discovery.",
    collections: [
      { title: entityCategoryLabels.en.INDIVIDUAL, body: "Documents and photographs expressing personal loyalty, belonging and national commitment.", image: "/images/category-individual.png" },
      { title: entityCategoryLabels.en.FAMILY, body: "Collective family records reflecting the unity of home, majlis and community.", image: "/images/category-family.png" },
      { title: entityCategoryLabels.en.ORGANISATION, body: "Contributions, ceremonies and archival material from civic and private institutions.", image: "/images/category-organisation.png" },
      { title: entityCategoryLabels.en.MINISTRY, body: "Official testimony preserving the role and national responsibility of state institutions.", image: "/images/category-ministry.png" }
    ],
    processLabel: "The journey",
    processTitle: "From the signing moment to permanent memory",
    process: [
      { number: "01", title: "Document", body: "Receive documents, photographs and recordings and connect them to the correct record." },
      { number: "02", title: "Review", body: "Verify information, media quality and historical context before approval." },
      { number: "03", title: "Share", body: "Publish the approved record to the website and museum as part of the searchable archive." }
    ],
    closing: "When testimony is preserved, the unity of a nation remains present in the memory of its generations.",
    closingAction: "Search the archive"
  }
};

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const locale: Locale = isLocale(params.locale) ? params.locale : "ar";
  const content = aboutContent[locale];
  return { title: content.metadataTitle, description: content.metadataDescription };
}

export default function AboutPage({ params }: { params: { locale: string } }) {
  if (!isLocale(params.locale)) {
    notFound();
  }

  const locale: Locale = params.locale;
  const content = aboutContent[locale];

  return (
    <article className="about-page">
      <section className="about-masthead">
        <div className="about-content-width about-masthead-inner">
          <p className="about-kicker">{content.kicker}</p>
          <h1>{content.title}</h1>
          <p className="about-lead">{content.lead}</p>
          <Link className="about-primary-link" href={`/${locale}/search`}>
            <span>{content.action}</span>
            <span aria-hidden="true">&#8599;</span>
          </Link>
        </div>
      </section>

      <figure className="about-portrait">
        <img src="/images/resilience-hero-king.jpg" alt={content.portraitAlt} />
      </figure>

      <section className="about-content-width about-introduction">
        <div className="about-section-heading">
          <span>{content.introductionLabel}</span>
          <h2>{content.introductionTitle}</h2>
        </div>
        <div className="about-prose">
          {content.introduction.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
      </section>

      <section className="about-framework-band">
        <div className="about-content-width about-framework">
          <div className="about-order-mark" aria-label={locale === "ar" ? "الأمر الملكي رقم عشرين لسنة ألفين وستة وعشرين" : "Royal Order number twenty of 2026"}>
            <span>{content.frameworkLabel}</span>
            <strong>20</strong>
            <span>2026</span>
          </div>
          <div className="about-framework-copy">
            <h2>{content.frameworkTitle}</h2>
            <p>{content.frameworkBody}</p>
          </div>
        </div>
      </section>

      <section className="about-content-width about-principles">
        <header className="about-section-heading about-section-heading-wide">
          <span>{content.principlesLabel}</span>
          <h2>{content.principlesTitle}</h2>
        </header>
        <div className="about-principle-grid">
          {content.principles.map((principle) => (
            <article className="about-principle" key={principle.number}>
              <span>{principle.number}</span>
              <h3>{principle.title}</h3>
              <p>{principle.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about-collections-band">
        <div className="about-content-width about-collections">
          <header className="about-section-heading">
            <span>{content.collectionsLabel}</span>
            <h2>{content.collectionsTitle}</h2>
            <p>{content.collectionsLead}</p>
          </header>
          <div className="about-collection-list">
            {content.collections.map((collection, index) => (
              <article className="about-collection-row" key={collection.title}>
                <span className="about-collection-number">{String(index + 1).padStart(2, "0")}</span>
                <img src={collection.image} alt="" />
                <h3>{collection.title}</h3>
                <p>{collection.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="about-content-width about-process">
        <header className="about-section-heading about-section-heading-wide">
          <span>{content.processLabel}</span>
          <h2>{content.processTitle}</h2>
        </header>
        <ol className="about-process-list">
          {content.process.map((step) => (
            <li key={step.number}>
              <span>{step.number}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="about-closing-band">
        <div className="about-content-width about-closing">
          <p>{content.closing}</p>
          <Link className="about-closing-link" href={`/${locale}/search`}>
            {content.closingAction}
            <span aria-hidden="true">&#8599;</span>
          </Link>
        </div>
      </section>
    </article>
  );
}
