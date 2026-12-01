"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Award, ExternalLink, Sparkles, Newspaper, ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface RecognitionPhoto {
  url: string;
  caption: string;
  title: string;
}

export interface EditorialArticle {
  id: string;
  publication: string;
  publicationType: string;
  articleTitle: string;
  displayTitle: string;
  publicationDate?: string;
  summary: string;
  url: string;
  ctaText: string;
  image?: string;
  category: "press" | "editorial" | "spotlight";
}

export interface NationalRecognitionAward {
  awardTitle: string;
  initiative: string;
  venue: string;
  location: string;
  date: string;
  presentedBy: {
    name: string;
    designation: string;
  };
  dignitaries: {
    name: string;
    designation: string;
  }[];
  description: string;
  image: string;
  galleryImages?: RecognitionPhoto[];
}

export interface BrandFeature {
  id: string;
  source: string;
  title: string;
  context: string;
  date?: string;
  image?: string;
  url?: string;
  badge: string;
}

const DEFAULT_AWARD: NationalRecognitionAward = {
  awardTitle: "Certificate of Excellence for Crafts & Tribal Empowerment",
  initiative: "National Traders & Artisans Convention (Naari Vandan)",
  venue: "Bharat Mandapam",
  location: "Pragati Maidan, New Delhi",
  date: "August 2023",
  presentedBy: {
    name: "Smt. Smriti Zubin Irani",
    designation: "Union Cabinet Minister & Senior National Leader",
  },
  dignitaries: [
    {
      name: "Shri Praveen Khandelwal",
      designation: "Hon’ble Member of Parliament & Secretary General, CAIT",
    },
    {
      name: "Shri B.C. Bhartia",
      designation: "National President, Confederation of All India Traders (CAIT)",
    },
  ],
  description:
    "Presented at Bharat Mandapam, New Delhi, in formal recognition of Kauseyah's dedicated grassroots initiative in reviving Chhattisgarh's indigenous Kosa silk, empowering rural women master weavers, and preserving traditional pit-loom weaving heritage.",
  image: "/images/winner.jpeg",
  galleryImages: [
    {
      url: "/images/winner.jpeg",
      title: "Award Presentation at Bharat Mandapam",
      caption: "Smt. Smriti Zubin Irani presenting the Certificate of Excellence to Kauseyah Founder Shweta Rao",
    },
    {
      url: "/images/achivements/award2.png",
      title: "Certificate of Excellence Trophy",
      caption: "Formal memento recognizing tribal craft revival and women artisan empowerment",
    },
    {
      url: "/images/achivements/award1.png",
      title: "Ministerial Social Recognition",
      caption: "Official feature on Smt. Smriti Irani's verified social channels celebrating grassroots enterprise",
    },
  ],
};

const DEFAULT_ARTICLES: EditorialArticle[] = [
  {
    id: "amazon-karigar-2022",
    publication: "About Amazon India",
    publicationType: "Small Business Spotlight",
    articleTitle: "Karigar: Empowering weavers and artisans for selling online",
    displayTitle: "Bringing Chhattisgarh's Handloom Heritage to a Wider Audience",
    publicationDate: "17 October 2022",
    summary:
      "Amazon India's spotlight featured founder Shweta Rao and Kauseyah for reviving traditional handloom Kosa silk from Chhattisgarh, utilizing leftover fabric remnants, and opening direct digital pathways for rural artisans.",
    url: "https://www.aboutamazon.in/news/small-business/karigar-empowering-weavers-and-artisans-for-selling-online",
    ctaText: "Read the Story",
    image: "/images/achivements/Featured on amazon blog page.jpg",
    category: "editorial",
  },
  {
    id: "brown-living-story",
    publication: "Brown Living",
    publicationType: "Unstoppable Changemakers",
    articleTitle: "A Zero-Waste Dream United with the Artistry of Indian Handlooms: The Kauseyah Story",
    displayTitle: "A Zero-Waste Vision Rooted in Indian Handlooms",
    publicationDate: "Changemakers Feature",
    summary:
      "An in-depth editorial chronicling Shweta Rao's journey in marrying zero-waste sustainable philosophy with authentic handloom craft, working alongside rural weaving communities to transform fabric remnants into conscious treasures.",
    url: "https://brownliving.in/blogs/unstoppable-changemakers/the-kauseyah-story-when-shwetas-zero-waste-dream-united-with-the-artistry-of-indian-handlooms",
    ctaText: "Read the Story",
    image: "/images/artesian/image3.png",
    category: "editorial",
  },
];

const DEFAULT_BRAND_FEATURES: BrandFeature[] = [
  {
    id: "smriti-irani-narisekharidari",
    source: "Official Social Feature by Smt. Smriti Irani",
    badge: "Government & National Spotlight",
    title: "Advocating for Indigenous Women Artisans (#narisekharidari)",
    context:
      "Officially featured on Smt. Smriti Irani's verified social channels under the #narisekharidari campaign, spotlighting Kauseyah's handcrafted potli bags and celebrating authentic woman-led grassroots enterprise.",
    date: "National Handloom Advocacy",
    image: "/images/achivements/Featured by Smriti Irani Ji on her social account.jpeg",
  },
  {
    id: "cluster-storytelling",
    source: "Grassroots Craft Advocacy",
    badge: "Artisan Partnership Story",
    title: "Documenting Living Pit-Loom Traditions in Bastar",
    context:
      "Featured across cultural platforms for documenting the slow, meditative craft of pit-loom weaving, wild tussar cocoon boiling, and direct community partnerships with traditional weaver families.",
    date: "Living Heritage",
    image: "/images/artesian/image2.jpg",
  },
];

interface FeaturedInProps {
  award?: NationalRecognitionAward;
  articles?: EditorialArticle[];
  brandFeatures?: BrandFeature[];
}

export default function FeaturedIn({
  award = DEFAULT_AWARD,
  articles = DEFAULT_ARTICLES,
  brandFeatures = DEFAULT_BRAND_FEATURES,
}: FeaturedInProps) {
  const galleryList = award.galleryImages && award.galleryImages.length > 0
    ? award.galleryImages
    : [{ url: award.image, title: award.awardTitle, caption: award.initiative }];

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const activePhoto = galleryList[activePhotoIndex] || galleryList[0];

  const handlePrev = useCallback(() => {
    setActivePhotoIndex((prev) => (prev > 0 ? prev - 1 : galleryList.length - 1));
  }, [galleryList.length]);

  const handleNext = useCallback(() => {
    setActivePhotoIndex((prev) => (prev < galleryList.length - 1 ? prev + 1 : 0));
  }, [galleryList.length]);

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      if (e.key === "ArrowLeft") handlePrev();
      if (e.key === "ArrowRight") handleNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, handlePrev, handleNext]);

  return (
    <div className="w-full bg-[#FFF9F4] text-[#1A1412]">

      {/* ══════════════════════════════════════════════════════════════
          1. SECTION B — NATIONAL RECOGNITION (VERIFIED AWARDS)
         ══════════════════════════════════════════════════════════════ */}
      <section
        aria-label="National Recognition and Awards"
        className="w-full py-16 sm:py-20 lg:py-24 bg-[#F7EFE8] border-y border-[#1A1412]/8"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-16">

          {/* Eyebrow & Header */}
          <div className="text-center mb-10 sm:mb-14 space-y-4 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#D95D1E] text-white text-[11px] sm:text-xs font-semibold tracking-widest uppercase shadow-sm">
              <Award size={14} className="text-white" />
              <span>National Recognition</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-display text-[#1A1412] leading-[1.15] tracking-tight">
              {award.awardTitle}
            </h2>

            <p className="text-xs sm:text-sm font-body tracking-[0.18em] uppercase text-[#851A36] font-semibold">
              {award.initiative} · {award.venue}, {award.location}
            </p>

            <div className="w-14 h-0.5 bg-[#D95D1E] mx-auto mt-4" />
          </div>

          {/* Award Editorial Feature Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center max-w-6xl mx-auto">

            {/* Real Award Photograph with Verified Frame + Multi-Image Thumbnails */}
            <div className="lg:col-span-7 flex flex-col space-y-4">
              {/* Featured Large Photograph */}
              <div
                onClick={() => setLightboxOpen(true)}
                className="group relative aspect-[4/3] rounded-2xl sm:rounded-3xl overflow-hidden border-4 border-white shadow-xl bg-[#1A1412] cursor-zoom-in"
              >
                <Image
                  src={activePhoto.url}
                  alt={activePhoto.caption || "National Recognition photograph"}
                  fill
                  sizes="(max-width: 1024px) 100vw, 60vw"
                  className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                  priority={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

                {/* Top-Right Lightbox Badge */}
                <div className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/50 backdrop-blur-md text-white text-[10px] font-semibold tracking-wider uppercase border border-white/20 group-hover:bg-[#D95D1E] transition-colors">
                  <ZoomIn size={12} />
                  <span>View HD Gallery</span>
                </div>

                {/* Bottom Overlay Info */}
                <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 text-white pointer-events-none">
                  <span className="inline-block px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[10px] sm:text-xs font-semibold uppercase tracking-wider mb-1.5 border border-white/30">
                    {activePhoto.title} · {award.date}
                  </span>
                  <p className="font-display text-sm sm:text-base font-light italic text-white/95 leading-snug line-clamp-2">
                    {activePhoto.caption}
                  </p>
                </div>
              </div>

              {/* Supporting Thumbnails Row */}
              {galleryList.length > 1 && (
                <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-1">
                  {galleryList.map((photo, idx) => {
                    const isSelected = idx === activePhotoIndex;
                    return (
                      <button
                        key={photo.url}
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        className={`group relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#D95D1E] shadow-md ring-2 ring-[#D95D1E]/40"
                            : "border-white/80 hover:border-[#1A1412]/30 opacity-75 hover:opacity-100"
                        }`}
                        title={photo.title}
                        aria-label={`Select photo: ${photo.title}`}
                      >
                        <Image
                          src={photo.url}
                          alt={photo.title}
                          fill
                          sizes="(max-width: 1024px) 33vw, 20vw"
                          className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                        />
                        <div
                          className={`absolute inset-0 transition-opacity ${
                            isSelected ? "bg-black/10" : "bg-black/30 group-hover:bg-transparent"
                          }`}
                        />
                        <span className="absolute bottom-1.5 left-1.5 right-1.5 text-[9px] sm:text-[10px] text-white font-medium truncate block px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-xs text-left">
                          {photo.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Factual Narrative & Dignitaries */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-6 sm:p-8 border border-[#1A1412]/8 shadow-sm">
                <span className="font-body text-[10px] font-bold uppercase tracking-[0.2em] text-[#D95D1E] block mb-2">
                  Formal Felicitation
                </span>

                <h3 className="font-display text-xl sm:text-2xl text-[#1A1412] font-semibold mb-3 leading-snug">
                  Presented by {award.presentedBy.name}
                </h3>

                <p className="font-body text-xs sm:text-sm text-[#665D59] font-light leading-relaxed mb-6">
                  {award.description}
                </p>

                {/* Dignitaries Present */}
                <div className="pt-4 border-t border-[#1A1412]/8 space-y-3">
                  <span className="font-body text-[10px] font-bold uppercase tracking-[0.16em] text-[#851A36] block">
                    In the Distinguished Presence of:
                  </span>

                  {award.dignitaries.map((dig, idx) => (
                    <div key={idx} className="flex flex-col">
                      <span className="font-display text-sm sm:text-base text-[#1A1412] font-semibold">
                        {dig.name}
                      </span>
                      <span className="font-body text-[11px] text-[#665D59] font-light">
                        {dig.designation}
                      </span>
                    </div>
                  ))}
                </div>

              </div>
            </div>

          </div>

        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          2. SECTION A — FEATURED IN (EDITORIAL & MEDIA PUBLICATIONS)
         ══════════════════════════════════════════════════════════════ */}
      <section
        aria-label="Editorial Media Coverage and Publications"
        className="w-full py-16 sm:py-20 lg:py-24 border-b border-[#1A1412]/8"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-16">

          {/* Section Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 sm:mb-16 gap-6 max-w-5xl mx-auto">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white border border-[#D95D1E]/20 text-[#D95D1E] mb-3 shadow-sm">
                <Newspaper size={12} className="text-[#D95D1E]" />
                <span className="font-body text-[10px] sm:text-xs font-bold tracking-[0.2em] uppercase">
                  Editorial & Press
                </span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl text-[#1A1412] leading-[1.08] tracking-tight">
                Recognised <span className="text-[#851A36] italic font-light">Beyond Our Roots</span>
              </h2>
              <div className="w-12 h-[1.5px] bg-[#D95D1E] mt-3 mb-3" />

              <p className="font-body text-sm sm:text-base text-[#665D59] font-light leading-relaxed max-w-2xl">
                Stories of craftsmanship, conscious design, and Chhattisgarh&apos;s living textile heritage — shared through platforms that celebrate meaningful work.
              </p>
            </div>
          </div>

          {/* Editorial Articles Grid (Verified URLs Only) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10 max-w-5xl mx-auto">
            {articles.map((art) => (
              <article
                key={art.id}
                className="group bg-white rounded-3xl p-6 sm:p-8 border border-[#1A1412]/8 hover:border-[#D95D1E]/40 transition-all duration-300 shadow-sm hover:shadow-md flex flex-col justify-between"
              >
                <div>
                  {/* Publication Tag & Date */}
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#1A1412]/8">
                    <span className="font-body text-xs font-bold uppercase tracking-[0.16em] text-[#D95D1E]">
                      {art.publication}
                    </span>
                    {art.publicationDate && (
                      <span className="font-body text-[11px] text-[#665D59] font-light">
                        {art.publicationDate}
                      </span>
                    )}
                  </div>

                  {/* Original Article Reference */}
                  <span className="font-body text-[11px] text-[#851A36] font-medium block mb-2 italic">
                    Original Feature: &ldquo;{art.articleTitle}&rdquo;
                  </span>

                  {/* Display Card Headline */}
                  <h3 className="font-display text-2xl sm:text-3xl text-[#1A1412] font-semibold mb-3 leading-snug group-hover:text-[#D95D1E] transition-colors">
                    {art.displayTitle}
                  </h3>

                  {/* Factual Summary */}
                  <p className="font-body text-xs sm:text-sm text-[#665D59] font-light leading-relaxed mb-6">
                    {art.summary}
                  </p>
                </div>

                {/* Direct Verified CTA Link */}
                <div className="pt-4 border-t border-[#1A1412]/8">
                  <a
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 font-body text-xs font-bold uppercase tracking-[0.18em] text-[#1A1412] hover:text-[#D95D1E] transition-colors cursor-pointer group/link"
                    aria-label={`${art.ctaText} on ${art.publication} (opens in a new tab)`}
                  >
                    <span>{art.ctaText}</span>
                    <ExternalLink size={13} className="transition-transform group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>

        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          3. SECTION C — BRAND FEATURES & SOCIAL ADVOCACY
         ══════════════════════════════════════════════════════════════ */}
      <section
        aria-label="Brand Features and Social Advocacy"
        className="w-full py-16 sm:py-20 lg:py-24 bg-[#FFFDFB] border-b border-[#1A1412]/8"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-16">

          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white border border-[#D95D1E]/20 text-[#D95D1E] text-[10px] sm:text-xs font-bold tracking-[0.2em] uppercase shadow-sm mb-3">
              <Sparkles size={11} className="text-[#D95D1E]" />
              <span>Advocacy & Features</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl text-[#1A1412] tracking-tight">
              Voices Celebrating <span className="text-[#851A36] italic font-light">The Craft</span>
            </h2>
            <div className="w-12 h-[1.5px] bg-[#D95D1E] mx-auto mt-3" />
          </div>

          {/* 2-Card Editorial Feature Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 max-w-5xl mx-auto items-stretch">
            {brandFeatures.map((feat) => (
              <div
                key={feat.id}
                className="bg-white rounded-3xl p-6 sm:p-8 border border-[#1A1412]/8 shadow-sm flex flex-col justify-between"
              >
                <div>
                  {feat.image && (
                    <div className="relative aspect-[16/10] rounded-2xl overflow-hidden mb-6 border border-[#1A1412]/8 bg-[#F7EFE8]">
                      <Image
                        src={feat.image}
                        alt={feat.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 45vw"
                        className="object-cover"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-3">
                    <span className="font-body text-[10px] font-bold uppercase tracking-[0.18em] text-[#D95D1E]">
                      {feat.badge}
                    </span>
                    {feat.date && (
                      <span className="font-body text-[11px] text-[#665D59] font-light">
                        {feat.date}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-xl sm:text-2xl text-[#1A1412] font-semibold mb-2 leading-snug">
                    {feat.title}
                  </h3>

                  <p className="font-body text-xs sm:text-sm text-[#665D59] font-light leading-relaxed">
                    {feat.context}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-[#1A1412]/8 flex items-center justify-between">
                  <span className="font-body text-[11px] text-[#851A36] font-medium">
                    {feat.source}
                  </span>
                  <Link
                    href="/about"
                    className="inline-flex items-center gap-1.5 font-body text-xs font-semibold text-[#1A1412] hover:text-[#D95D1E] transition-colors"
                  >
                    <span>Our Journey</span>
                    <ArrowUpRight size={13} />
                  </Link>
                </div>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ── Lightbox Modal for National Recognition Gallery ── */}
      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/92 backdrop-blur-md p-4 sm:p-6 lg:p-10"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false);
            }}
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close HD gallery modal (Escape)"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer z-[130] focus:outline-none focus:ring-2 focus:ring-white/50"
            >
              <X size={22} />
            </button>

            {/* Left Chevron */}
            {galleryList.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrev();
                }}
                aria-label="Previous photograph"
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-all cursor-pointer z-[130] focus:outline-none focus:ring-2 focus:ring-white/50"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            {/* Right Chevron */}
            {galleryList.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNext();
                }}
                aria-label="Next photograph"
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-all cursor-pointer z-[130] focus:outline-none focus:ring-2 focus:ring-white/50"
              >
                <ChevronRight size={24} />
              </button>
            )}

            {/* Modal Body */}
            <div className="relative max-w-5xl w-full max-h-[90vh] flex flex-col items-center justify-center select-none">
              <div className="relative w-full h-[60vh] sm:h-[70vh] flex items-center justify-center">
                <Image
                  src={activePhoto.url}
                  alt={activePhoto.caption || activePhoto.title}
                  fill
                  sizes="(max-width: 1280px) 100vw, 1200px"
                  className="object-contain"
                  priority
                />
              </div>

              {/* Caption Bar */}
              <div className="mt-4 text-center text-white max-w-2xl px-4">
                <span className="font-body text-[10px] sm:text-xs uppercase tracking-[0.2em] text-[#D4A359] block mb-1">
                  Photograph {activePhotoIndex + 1} of {galleryList.length} · {award.venue}
                </span>
                <h3 className="font-display text-lg sm:text-2xl font-semibold mb-1">
                  {activePhoto.title}
                </h3>
                <p className="font-body text-xs sm:text-sm text-white/80 font-light leading-relaxed">
                  {activePhoto.caption}
                </p>
              </div>

              {/* Thumbnail Strip inside Modal */}
              {galleryList.length > 1 && (
                <div className="flex items-center justify-center gap-2 mt-4">
                  {galleryList.map((p, idx) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`relative w-12 h-9 rounded-md overflow-hidden border-2 transition-all ${
                        idx === activePhotoIndex
                          ? "border-[#D95D1E] scale-105"
                          : "border-white/40 opacity-60 hover:opacity-100"
                      }`}
                      aria-label={`Jump to image ${idx + 1}`}
                    >
                      <Image src={p.url} alt={p.title} fill sizes="48px" className="object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}