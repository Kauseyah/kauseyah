import Link from "next/link";

const POPULAR_SAREE_TYPES = [
  {
    name: "Soft Bhagalpuri silk saree",
    href: "/products/bhagalpuri%20silk",
    detail: "Soft, traditional colours and delicate zari butta.",
  },
  {
    name: "Block printed Jaipuri mulmul cotton saree",
    href: "/products/cotton%20saree",
    detail: "Traditional hand block prints on a lightweight, soft and very breathable mulmul cotton.",
  },
  {
    name: "Soft Cotton Silk Saree",
    href: "/products/cotton%20silk",
    detail: "Soft Cotton Silk Saree with Warli art prints and an elegant zari border.",
  },
  {
    name: "Tanchhui Jamawar Saree",
    href: "/products/Tanchhui%20Jamawar%20Saree",
    detail: "Celebrates traditional Indian weaving with a very rich textile and a great deal of detail in the patterns.",
  },
  {
    name: "Mysore Silk Saree with Zari Border",
    href: "/products/Mysore%20silk",
    detail: "Offers a smooth silk texture, traditional shades, a graceful zari border, and a contrasting pallu.",
  },
  {
    name: "Handloom Kosa Silk Saree",
    href: "/products/kosa%20silk",
    detail: "Chhattisgarh handloom heritage with a fine zari and traditional weave.",
  },
  {
    name: "Muga Cotton Saree with Weaving",
    href: "/products/mugha%20cotton",
    detail: "Has delicate floral butis inspired by Paithani motifs and an elegant zari border.",
  },
  {
    name: "Tussar Bamboo Silk Saree",
    href: "/products/tussar%20bamboo",
    detail: "A blend of Tussar and bamboo silk in a very light, breathable fabric with a very delicate floral inspired design.",
  },
  {
    name: "Jaipuri Mulmul Cotton Saree",
    href: "/products/mul%20cotton",
    detail: "Traditional hand block printing on soft and breathable mulmul cotton.",
  },
  {
    name: "Tussar Silk Bamboo Silk Saree",
    href: "/products/Tussar%20silk%20bamboo%20silk%20saree",
    detail: "Hand dyed Tussar and bamboo silk with a Chhattisgarh tribal border weave.",
  },
  {
    name: "Pure Kota Doria Saree",
    href: "/products/kota%20doria",
    detail: "Loved for its airy, light and breathable fabric with a great finish.",
  },
  {
    name: "Kosa Silk Saree with Resham Embroidery",
    href: "/products/kosa%20silk-copy-igl9",
    detail: "Kosa silk with Resham work and very well developed designs.",
  },
];

const DESIGN_FEATURES = [
  {
    label: "Traditional Motifs",
    text: "Beautiful floral, geometric and cultural patterns inspired by the Indian heritage.",
  },
  {
    label: "Decorative Borders",
    text: "Detailed borders which add a real touch of attractiveness to the design as a whole.",
  },
  {
    label: "Rich colours",
    text: "(classic and vibrant) for all occasions.",
  },
  {
    label: "Beautiful Pallu Designs",
    text: "Very detailed pallu work which really does bring out the traditional look of the saree.",
  },
  {
    label: "Traditional craftsmanship",
    text: "Designs that are the product of the skill and devotion of the weaver.",
  },
];

const BUYING_CONSIDERATIONS = [
  {
    label: "Fabric quality",
    text: "Check the fabric specs and product description prior to buying.",
  },
  {
    label: "Weaving Style",
    text: "Look at a range of traditional patterns and weaving styles.",
  },
  {
    label: "Color selection",
    text: "Pick colours that suit your own preference and the nature of the occasion.",
  },
  {
    label: "Border and Pallu",
    text: "Pay attention to those when you're comparing different sarees.",
  },
  {
    label: "Care instructions",
    text: "Please read the care guide for information on how to look after the saree.",
  },
];

const WHY_HANDWOVEN = [
  {
    label: "Timeless appeal",
    text: "Traditional designs never go out of style.",
  },
  {
    label: "Skilled craftsmanship",
    text: "The hand woven patterns are a testament to the skill of the artisan.",
  },
  {
    label: "Occasion friendly designs",
    text: "(perfect for weddings, festivals and family celebrations).",
  },
  {
    label: "Distinctive patterns",
    text: "Traditional motifs and borders give each design its own character.",
  },
  {
    label: "Versatile styling",
    text: "Can be worn with a range of blouses and accessories to create your own preferred look.",
  },
];

const FAQS = [
  {
    q: "1. What makes handwoven silk sarees so special?",
    a: "Handwoven silk sarees are valued for their traditional designs, detailed patterns, and the craftsmanship involved in creating them. They reflect India's rich weaving heritage.",
  },
  {
    q: "2. Can I wear silk sarees to weddings and festivals?",
    a: "Yes, silk sarees are the go to for weddings, festivals and all the other big occasions as they're so pretty and have such nice traditional designs.",
  },
  {
    q: "3. How can I choose the right silk saree?",
    a: "Look at the fabric again, the colour, the weave, the border, the pallu design and the occasion.",
  },
  {
    q: "4. Where can I get Handloom Silk Sarees online?",
    a: "You can go through various collections via online saree stores. Look at the designs available, the descriptions and the fabric details to pick the one you like.",
  },
  {
    q: "5. How should I care for a silk saree?",
    a: "Follow the care instructions provided with the saree. Store it carefully and use the recommended cleaning method to help maintain its appearance.",
  },
];

export function SareesIntroBanner() {
  return (
    <section className="bg-[#FFF8F3] pt-12 lg:pt-16 pb-2">
      <div className="max-w-[1500px] mx-auto px-4 sm:px-6 md:px-10 lg:px-16">
        <h2 className="font-display text-2xl md:text-3xl lg:text-4xl text-[#111111] tracking-tight text-center">
          Bring Home the Beauty of Traditional Indian Weaving
        </h2>
      </div>
    </section>
  );
}

export default function SareesEditorialGuide() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((item) => ({
      "@type": "Question",
      name: item.q.replace(/^\d+\.\s*/, ""),
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  return (
    <section className="bg-white border-t border-[#FF6B00]/15 py-16 lg:py-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="max-w-[1040px] mx-auto px-4 sm:px-8 lg:px-12 space-y-14 font-body text-stone-700 leading-relaxed">
        {/* Intro Paragraphs */}
        <div className="space-y-4">
          <p className="text-base leading-relaxed">
            Indian handloom weaving is a beautiful blend of culture, tradition and craftsmanship. The handloom silk sarees are particularly renowned for their beauty, the intricacy of the patterns and their sheer timeless appeal. They are the product of the hard work of the weavers who use traditional techniques to produce the designs.
          </p>
          <p className="text-base leading-relaxed">
            Whether you&apos;re attending a wedding, celebrating a festival, or indeed just looking for something special for a family occasion, these sarees are a very elegant option. They&apos;re a lovely addition to any traditional wardrobe.
          </p>
        </div>

        {/* Section 2 */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            Handloom Silk Sarees for Every Special Occasion
          </h2>
          <p className="text-base leading-relaxed">
            Traditional silk sarees are a very good option for weddings, festivals, family functions, and all sorts of cultural occasions. They&apos;re a beautiful piece of clothing with a lovely design and a great range of colors, so they&apos;re ideal for the woman who likes ethnic wear.
          </p>
          <p className="text-base leading-relaxed">
            You can select from a variety of patterns, shades and traditional styles depending on your own preference. You can go for simple designs or you can go for the more detailed traditional patterns if you like.
          </p>
        </div>

        {/* Section 3: Popular Saree Types */}
        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
              Popular Saree Types and Their Specialities
            </h2>
            <p className="text-base leading-relaxed">
              Look at the various types of sarees available, each with its own fabric, its own traditional technique, its own beautiful pattern and its own particular craft.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {POPULAR_SAREE_TYPES.map((item) => (
              <div
                key={item.name}
                className="rounded-xl bg-[#FFF8F3] border border-[#FF6B00]/15 hover:border-[#FF6B00]/40 transition-colors p-4"
              >
                <h3 className="font-display text-lg mb-1">
                  <Link
                    href={item.href}
                    className="text-[#111111] hover:text-[#FF6B00] underline decoration-[#FF6B00]/30 underline-offset-4 transition-colors"
                  >
                    {item.name}
                  </Link>
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4: Designs & Weaving */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            Discover Traditional Designs and Beautiful Weaving
          </h2>
          <p className="text-base leading-relaxed">
            Every saree has its own individuality in terms of the design, the motifs, the borders and the pallu. Handloom pure silk sarees in particular are highly prized for their traditional weave, the texture and the finish. Some popular design features include:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-base">
            {DESIGN_FEATURES.map((f) => (
              <li key={f.label}>
                <strong className="text-[#111111]">{f.label}:</strong> {f.text}
              </li>
            ))}
          </ul>
          <p className="text-base leading-relaxed">
            These details make every saree a very graceful choice for a woman who likes traditional Indian wear.
          </p>
        </div>

        {/* Section 5: Find Your Favorite */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            Find Your Favorite Handloom Sarees Online
          </h2>
          <p className="text-base leading-relaxed">
            Shopping for handloom sarees online is a great way to browse through all the different colours, patterns and traditional styles from the comfort of your own home. You can compare the designs and select the one that best suits your own taste and the occasion. Before selecting a saree, consider a few important things:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-base">
            {BUYING_CONSIDERATIONS.map((c) => (
              <li key={c.label}>
                <strong className="text-[#111111]">{c.label}:</strong> {c.text}
              </li>
            ))}
          </ul>
          <p className="text-base leading-relaxed">
            Take the time to look at all these details as it will help you to find the sari that is right for you.
          </p>
        </div>

        {/* Section 6: Why Choose Handwoven */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            Why choose traditional hand woven silk sarees?
          </h2>
          <p className="text-base leading-relaxed">
            Traditional handwoven sarees remain in demand for their cultural value and sheer beauty. They&apos;re a blend of traditional art and style that can be worn for a variety of occasions. Here are some reasons to consider them:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-base">
            {WHY_HANDWOVEN.map((w) => (
              <li key={w.label}>
                <strong className="text-[#111111]">{w.label}:</strong> {w.text}
              </li>
            ))}
          </ul>
          <p className="text-base leading-relaxed">
            Handloom silk sarees are a great option for women who want to embrace traditional Indian wear and at the same time have a very elegant personal style.
          </p>
        </div>

        {/* Section 7: Styling */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            How to Style Your Silk Saree for Different Occasions
          </h2>
          <p className="text-base leading-relaxed">
            The right styling will of course make your saree look even more beautiful. For a wedding or a special occasion you&apos;d want to go with a traditional blouse, some statement jewellery and matching accessories. Classic hair styles and sensible footwear would complete the look.
          </p>
          <p className="text-base leading-relaxed">
            For festivals and family functions, simple jewellery and a coordinating blouse would be the way to go for a very graceful look. The accessories you choose should be in keeping with the colour of the saree, the border and the general design of the saree. A good balance of clothing and jewellery will go a long way to creating a beautiful traditional look.
          </p>
        </div>

        {/* Section 8: FAQs */}
        <div className="space-y-6">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            {FAQS.map((faq) => (
              <div
                key={faq.q}
                className="rounded-xl bg-[#FFF8F3] border border-[#FF6B00]/15 p-5"
              >
                <h3 className="font-display text-lg text-[#111111] mb-1.5">
                  {faq.q}
                </h3>
                <p className="text-sm md:text-base text-stone-600 leading-relaxed">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Section 9: Closing CTA */}
        <div className="rounded-2xl bg-[#FFF8F3] border border-[#FF6B00]/20 p-6 md:p-8 space-y-4">
          <h2 className="font-display text-2xl md:text-3xl text-[#111111] tracking-tight">
            Celebrate Indian Craftsmanship with a Beautiful Silk Saree
          </h2>
          <p className="text-base leading-relaxed">
            Traditional Indian sarees are more than just clothing; they represent cultural heritage, artistic skills and timeless fashion. Handloom Silk Sarees bring together beautiful designs and traditional craftsmanship, making them a meaningful choice for special occasions and celebrations.
          </p>
          <p className="text-base leading-relaxed">
            Explore the collection, discover elegant traditional designs and choose a saree that reflects your personal style.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <a
              href="#collection-products"
              className="inline-flex items-center justify-center bg-[#111111] text-white px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-[#FF6B00] transition-colors"
            >
              Shop Your Favourite Saree
            </a>
            <Link
              href="/collections"
              className="inline-flex items-center justify-center border border-[#111111]/20 text-[#111111] px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider hover:border-[#FF6B00] hover:text-[#FF6B00] transition-colors"
            >
              Explore Collection
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
